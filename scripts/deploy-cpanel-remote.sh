#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
: "${APP_PATH:?APP_PATH is required}"
: "${ZIP_PATH:?ZIP_PATH is required}"
: "${HEALTH_URL:?HEALTH_URL is required}"
: "${DB_BACKUP_PATH:?Verified database backup path is required}"
: "${DB_BACKUP_SHA256:?Verified database backup checksum is required}"

case "$APP_PATH" in /home/*) ;; *) echo "Unsafe APP_PATH" >&2; exit 1;; esac
case "$HEALTH_URL" in https://*) ;; *) echo "HTTPS health URL required" >&2; exit 1;; esac
[[ "$DB_BACKUP_SHA256" =~ ^[a-f0-9]{64}$ ]] || { echo "Invalid database backup checksum" >&2; exit 1; }
command -v realpath >/dev/null 2>&1 || { echo "Missing realpath" >&2; exit 1; }
APP_PATH="$(realpath -e "$APP_PATH")"
case "$APP_PATH" in /home/*) ;; *) echo "Resolved APP_PATH must remain under /home" >&2; exit 1;; esac
case "$APP_PATH" in */public_html|*/public_html/*) echo "App must be outside public_html" >&2; exit 1;; esac
for bin in node npm unzip tar curl gzip sha256sum; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required command: $bin" >&2; exit 1; }
done

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if ! { [ "$NODE_MAJOR" -gt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -ge 12 ]; } || { [ "$NODE_MAJOR" -eq 20 ] && [ "$NODE_MINOR" -ge 19 ]; }; }; then
  echo "Node.js 20.19+ or 22.12+ required by Vite 8" >&2
  exit 1
fi

[ -f "$ZIP_PATH" ] && [ -f "$APP_PATH/.env" ] || { echo "Release ZIP or existing production .env missing" >&2; exit 1; }
PARENT_DIR="$(dirname "$APP_PATH")"
APP_NAME="$(basename "$APP_PATH")"
BACKUP_DIR="$PARENT_DIR/.aec-deploy-backups"
DB_BACKUP_PATH="$(realpath -e "$DB_BACKUP_PATH")"
case "$DB_BACKUP_PATH" in "$BACKUP_DIR"/*) ;; *) echo "Database backup must be inside the private deployment backup directory" >&2; exit 1;; esac
[ -s "$DB_BACKUP_PATH" ] || { echo "Database backup is missing or empty" >&2; exit 1; }
gzip -t "$DB_BACKUP_PATH"
ACTUAL_DB_BACKUP_SHA256="$(sha256sum "$DB_BACKUP_PATH" | awk '{print $1}')"
[ "$ACTUAL_DB_BACKUP_SHA256" = "$DB_BACKUP_SHA256" ] || { echo "Database backup checksum mismatch; refusing deployment" >&2; exit 1; }

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
STAGE_DIR="$(mktemp -d "$PARENT_DIR/.aec-stage.XXXXXX")"
ROLLBACK_PATH="$PARENT_DIR/.${APP_NAME}.rollback-$STAMP"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cleanup() { rm -rf "$STAGE_DIR"; rm -f "$ZIP_PATH"; }
trap cleanup EXIT
unzip -q "$ZIP_PATH" -d "$STAGE_DIR"
RELEASE_DIR="$STAGE_DIR/aloms-english-center-lms"
[ -f "$RELEASE_DIR/app.js" ] && [ -f "$RELEASE_DIR/package-lock.json" ] || { echo "Invalid release archive" >&2; exit 1; }
# Install and build in the isolated release directory BEFORE touching the live app.
# This deliberately creates a release-local node_modules directory; it never runs npm
# against cPanel's existing nodevenv symlink or shared virtual-environment packages.
cd "$RELEASE_DIR"
npm ci --no-audit --no-fund
[ -d "$RELEASE_DIR/node_modules" ] && [ ! -L "$RELEASE_DIR/node_modules" ] || {
  echo "Release dependencies must be a real, isolated directory; refusing promotion" >&2
  exit 1
}
npm run build
npm prune --omit=dev --no-audit --no-fund
[ -d "$RELEASE_DIR/node_modules" ] && [ ! -L "$RELEASE_DIR/node_modules" ] || {
  echo "Release-local runtime dependencies are invalid" >&2
  exit 1
}

cp -p "$APP_PATH/.env" "$RELEASE_DIR/.env"
if [ -d "$APP_PATH/storage" ]; then
  rm -rf "$RELEASE_DIR/storage"
  cp -a "$APP_PATH/storage" "$RELEASE_DIR/storage"
fi

tar -czf "$BACKUP_DIR/$APP_NAME-$STAMP.tar.gz" --exclude="${APP_NAME}/node_modules" -C "$PARENT_DIR" "$APP_NAME"
APP_MOVED=0
rollback() {
  echo "Deployment failed; restoring previous application..." >&2
  if [ "$APP_MOVED" -eq 1 ]; then
    rm -rf "$APP_PATH"
    if [ -d "$ROLLBACK_PATH" ]; then mv "$ROLLBACK_PATH" "$APP_PATH"; fi
  fi
  if [ -d "$APP_PATH" ]; then
    mkdir -p "$APP_PATH/tmp"
    touch "$APP_PATH/tmp/restart.txt"
  fi
}
trap 'rollback' ERR
mv "$APP_PATH" "$ROLLBACK_PATH"
APP_MOVED=1
mv "$RELEASE_DIR" "$APP_PATH"
cd "$APP_PATH"
mkdir -p tmp
touch tmp/restart.txt

HEALTH_OK=0
for attempt in $(seq 1 18); do
  if curl --connect-timeout 5 --max-time 15 -fsS "${HEALTH_URL%/}/api/health" -o "$STAGE_DIR/health.json" && grep -q '"ok"[[:space:]]*:[[:space:]]*true' "$STAGE_DIR/health.json"; then
    HEALTH_OK=1
    break
  fi
  sleep 5
done
[ "$HEALTH_OK" -eq 1 ] || { echo "Production health check failed" >&2; false; }
trap - ERR
rm -rf "$ROLLBACK_PATH"
echo "Deployment successful. Application backup: $BACKUP_DIR/$APP_NAME-$STAMP.tar.gz"
echo "Verified database backup retained at: $DB_BACKUP_PATH"
