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

# cPanel's Node.js selector exposes Node through an app-specific nodevenv.
# SSH non-interactive shells do not reliably load it, so activate it explicitly.
APP_NAME="$(basename "$APP_PATH")"
NODE_VENV_ROOT="$HOME/nodevenv/$APP_NAME"
if [ -d "$NODE_VENV_ROOT" ]; then
  # cPanel may expose activate as a symlink; do not require -type f.
  NODE_ACTIVATE="$(find "$NODE_VENV_ROOT" -mindepth 3 -maxdepth 3 -name activate -path '*/bin/activate' -print 2>/dev/null | sort -V | tail -n 1)"
  if [ -n "$NODE_ACTIVATE" ] && [ -r "$NODE_ACTIVATE" ]; then
    # cPanel's generated activation script may reference optional variables
    # that are unset in a strict non-interactive shell.
    # shellcheck disable=SC1090
    set +u
    . "$NODE_ACTIVATE"
    set -u
  else
    echo "No readable cPanel Node activation script found under $NODE_VENV_ROOT." >&2
    find "$NODE_VENV_ROOT" -maxdepth 5 -name activate -print >&2 2>/dev/null || true
    exit 1
  fi
else
  echo "cPanel Node environment directory is missing: $NODE_VENV_ROOT" >&2
  exit 1
fi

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
# Previous failed deploys can leave their uploaded ZIPs in /tmp. Remove only
# this application's stale release ZIPs and abandoned staging directories.
for stale_zip in /tmp/aec-lms-release-*.zip; do
  [ -f "$stale_zip" ] || continue
  [ "$stale_zip" = "$ZIP_PATH" ] || rm -f -- "$stale_zip"
done
find /tmp -mindepth 1 -maxdepth 1 -type d -name '.aec-stage.*' -exec rm -rf -- {} +
STAGE_DIR="$(mktemp -d "/tmp/.aec-stage.XXXXXX")"
ROLLBACK_PATH="$PARENT_DIR/.${APP_NAME}.rollback-$STAMP"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cleanup() { rm -rf "$STAGE_DIR"; rm -f "$PARENT_DIR/.aec-health-$STAMP.json" "$ZIP_PATH"; }
trap cleanup EXIT
unzip -q "$ZIP_PATH" -d "$STAGE_DIR"
rm -f -- "$ZIP_PATH"
# The CI packageZip script places application files directly at the ZIP root.
RELEASE_DIR="$STAGE_DIR"
[ -f "$RELEASE_DIR/app.js" ] && [ -f "$RELEASE_DIR/package-lock.json" ] && [ -f "$RELEASE_DIR/server/index.ts" ] || {
  echo "Invalid release archive: expected app.js, package-lock.json and server/ at ZIP root" >&2
  exit 1
}
RELEASE_VERSION="$(node -p 'require(process.argv[1]).version' "$RELEASE_DIR/package.json")"
[ "$RELEASE_VERSION" = "3.0.0" ] || {
  echo "Expected release version 3.0.0; found $RELEASE_VERSION. Refusing deployment." >&2
  exit 1
}
# The CI artifact is a complete, prebuilt release with production-only dependencies.
# Do not run npm on cPanel: Node Selector may redirect node_modules into its shared
# virtual environment. Validate the bundled runtime and built outputs before promotion.
[ -d "$RELEASE_DIR/node_modules" ] && [ ! -L "$RELEASE_DIR/node_modules" ] || {
  echo "Release ZIP must contain a real, bundled node_modules directory; refusing promotion" >&2
  exit 1
}
[ -f "$RELEASE_DIR/dist/index.html" ] && [ -f "$RELEASE_DIR/dist-server/server/index.js" ] || {
  echo "Release ZIP is missing the prebuilt client or server output; refusing promotion" >&2
  exit 1
}
grep -q 'courseCatalogReady' "$RELEASE_DIR/dist-server/server/index.js" || {
  echo "Release server bundle does not expose the required course-catalog readiness health field; refusing promotion" >&2
  exit 1
}
for dependency in express mysql2 dotenv; do
  [ -f "$RELEASE_DIR/node_modules/$dependency/package.json" ] || {
    echo "Release ZIP is missing required runtime dependency: $dependency" >&2
    exit 1
  }
done

cp -p "$APP_PATH/.env" "$RELEASE_DIR/.env"
# Persistent storage stays in the existing Application Root and is never duplicated into staging.

# Apply database migrations explicitly from the verified staged release before
# switching the live app. If a migration fails, the old application remains in
# place and the verified database backup is available for recovery.
echo "Applying production database migrations before release promotion..."
if ! (
  cd "$RELEASE_DIR"
  node --input-type=module <<'NODE'
import { getDb, runMigrations } from './dist-server/server/db/adapter.js';

const db = getDb();
try {
  await runMigrations(db);
  console.log('Production database migrations completed.');
} finally {
  await db.close();
}
NODE
); then
  echo "MIGRATION FAILED: the previous application is still in place, but MySQL DDL may have partially committed." >&2
  echo "Do not blindly rerun deployment or assume the database was rolled back." >&2
  echo "Verified pre-deployment database backup: $DB_BACKUP_PATH" >&2
  echo "Inspect schema_migrations and the failing migration before choosing recovery." >&2
  echo "Manual restore helper: scripts/restore-cpanel-database.sh from the verified release source (requires explicit confirmation and creates a fresh pre-restore backup)." >&2
  exit 1
fi

# Retain the two newest code-only rollback archives before creating the next one.
# Database backups and persistent storage are separate and are never pruned here.
find "$BACKUP_DIR" -maxdepth 1 -type f -name "$APP_NAME-*.tar.gz" -printf '%T@ %f\n' | sort -nr | tail -n +3 | cut -d' ' -f2- | while IFS= read -r archive; do
  [ -n "$archive" ] && rm -f -- "$BACKUP_DIR/$archive"
done

APP_ARCHIVE="$BACKUP_DIR/$APP_NAME-$STAMP.tar.gz"
tar -czf "$APP_ARCHIVE" \
  --exclude="${APP_NAME}/node_modules" \
  --exclude="${APP_NAME}/storage" \
  --exclude="${APP_NAME}/docs" \
  --exclude="${APP_NAME}/documents" \
  --exclude="${APP_NAME}/tests" \
  -C "$PARENT_DIR" "$APP_NAME"

# Keep Passenger's configured Application Root directory inode/path stable.
# Replacing the directory itself can leave cPanel Passenger serving a worker
# attached to the old directory even after a restart.txt is touched.
ROLLBACK_NODE_MODULES="/tmp/.${APP_NAME}.node_modules.rollback-$STAMP"
NODE_MODULES_MOVED=0
APP_PROMOTED=0

# cPanel Passenger can retain Node workers whose cwd points to a rollback
# directory that has since been removed. restart.txt alone did not evict those
# workers on this host. Terminate only this cPanel user's Passenger Node workers
# attached to this exact app root or this app's deleted rollback directories.
restart_passenger_workers() {
  local uid_now proc pid owner comm exe cwd attempt remaining
  local pids=()
  uid_now="$(id -u)"
  for proc in /proc/[0-9]*; do
    [ -r "$proc/comm" ] || continue
    pid="${proc##*/}"
    owner="$(stat -c %u "$proc" 2>/dev/null || true)"
    [ "$owner" = "$uid_now" ] || continue
    comm="$(cat "$proc/comm" 2>/dev/null || true)"
    case "$comm" in lsnode:*) ;; *) continue ;; esac
    exe="$(readlink "$proc/exe" 2>/dev/null || true)"
    [ "$(basename "$exe")" = node ] || continue
    cwd="$(readlink "$proc/cwd" 2>/dev/null || true)"
    case "$cwd" in
      "$APP_PATH"|"$PARENT_DIR/.$APP_NAME.rollback-"*' (deleted)')
        echo "Restarting Passenger worker pid=$pid for this app."
        pids+=("$pid")
        ;;
    esac
  done
  for pid in "${pids[@]}"; do
    kill -TERM "$pid" 2>/dev/null || true
  done
  for attempt in $(seq 1 10); do
    remaining=0
    for pid in "${pids[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then remaining=1; fi
    done
    [ "$remaining" -eq 0 ] && break
    sleep 1
  done
  for pid in "${pids[@]}"; do
    if kill -0 "$pid" 2>/dev/null; then
      echo "Passenger worker $pid did not exit; refusing to continue." >&2
      return 1
    fi
  done
  mkdir -p "$APP_PATH/tmp"
  touch "$APP_PATH/tmp/restart.txt"
  echo "Passenger restart marker refreshed; terminated ${#pids[@]} app worker(s)."
}

rollback() {
  echo "Deployment failed; restoring previous application in the existing Passenger root..." >&2
  set +e
  if [ "$APP_PROMOTED" -eq 1 ] && [ -d "$APP_PATH" ] && [ -s "$APP_ARCHIVE" ]; then
    find "$APP_PATH" -mindepth 1 -maxdepth 1 ! -name storage -exec rm -rf -- {} +
    tar -xzf "$APP_ARCHIVE" --strip-components=1 -C "$APP_PATH"
  fi
  if [ "$NODE_MODULES_MOVED" -eq 1 ] && { [ -e "$ROLLBACK_NODE_MODULES" ] || [ -L "$ROLLBACK_NODE_MODULES" ]; }; then
    rm -rf "$APP_PATH/node_modules"
    mv "$ROLLBACK_NODE_MODULES" "$APP_PATH/node_modules"
  fi
  if [ -d "$APP_PATH" ]; then
    mkdir -p "$APP_PATH/tmp"
    if command -v passenger-config >/dev/null 2>&1; then
      passenger-config restart-app "$APP_PATH" || true
    fi
    restart_passenger_workers || true
  fi
  set -e
}
trap 'rollback' ERR

if [ -e "$APP_PATH/node_modules" ] || [ -L "$APP_PATH/node_modules" ]; then
  mv "$APP_PATH/node_modules" "$ROLLBACK_NODE_MODULES"
  NODE_MODULES_MOVED=1
fi
APP_PROMOTED=1
find "$APP_PATH" -mindepth 1 -maxdepth 1 ! -name storage -exec rm -rf -- {} +
# Stage and Application Root share the same parent filesystem. Move entries instead
# of copying them so the cPanel quota does not need space for two release copies.
shopt -s dotglob nullglob
RELEASE_ENTRIES=("$RELEASE_DIR"/*)
(("${#RELEASE_ENTRIES[@]}" > 0)) || { echo "Staged release is empty; refusing promotion" >&2; false; }
mv -- "${RELEASE_ENTRIES[@]}" "$APP_PATH/"
cd "$APP_PATH"
mkdir -p tmp storage/uploads storage/backups
if command -v passenger-config >/dev/null 2>&1; then
  passenger-config restart-app "$APP_PATH"
fi
restart_passenger_workers

HEALTH_OK=0
HEALTH_URL_CHECK="${HEALTH_URL%/}/api/health?aec_deploy_check=$STAMP"
HEALTH_FILE="$PARENT_DIR/.aec-health-$STAMP.json"
for attempt in $(seq 1 18); do
  HTTP_STATUS="$(curl --connect-timeout 5 --max-time 15 -sS -H 'Cache-Control: no-cache, no-store' -H 'Pragma: no-cache' -o "$HEALTH_FILE" -w '%{http_code}' "$HEALTH_URL_CHECK" || true)"
  if [ "$HTTP_STATUS" = "200" ]; then
    if node -e '
      const fs = require("node:fs");
      let h;
      try { h = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); }
      catch { process.exit(2); }
      if (h.ok === true && h.buildVersion === "3.0.0" && h.dbClient === "mysql" && h.courseCatalogReady === true) process.exit(0);
      process.exit(1);
    ' "$HEALTH_FILE"; then
      HEALTH_OK=1
      rm -f "$HEALTH_FILE"
      break
    else
      echo "Health endpoint returned HTTP 200 but release validation did not pass (expected ok=true, buildVersion=3.0.0, dbClient=mysql, courseCatalogReady=true)." >&2
      node -e '
        const fs = require("node:fs");
        try {
          const h = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
          console.error("Observed health fields:", JSON.stringify({
            ok: h.ok,
            buildVersion: h.buildVersion,
            dbClient: h.dbClient,
            courseCatalogReady: h.courseCatalogReady
          }));
        } catch {
          console.error("Health endpoint body was not valid JSON.");
        }
      ' "$HEALTH_FILE" >&2 || true
    fi
  else
    echo "Health endpoint attempt $attempt returned HTTP ${HTTP_STATUS:-no-response}." >&2
  fi
  sleep 5
done
[ "$HEALTH_OK" -eq 1 ] || { echo "Production health check failed after 18 attempts: $HEALTH_URL_CHECK" >&2; false; }
if [ "$NODE_MODULES_MOVED" -eq 1 ]; then
  rm -rf "$ROLLBACK_NODE_MODULES"
  NODE_MODULES_MOVED=0
  echo "Previous runtime dependencies removed after successful health verification."
fi
trap - ERR
# Keep the ten newest verified application archives. Database backups and
# rollback directories are deliberately retained untouched by this policy.
ARCHIVE_LIST="$(mktemp "$BACKUP_DIR/.aec-retention-list.XXXXXX")"
find "$BACKUP_DIR" -maxdepth 1 -type f -name "$APP_NAME-*.tar.gz" -printf '%f\n' | sort -r > "$ARCHIVE_LIST"
KEPT_APP_ARCHIVES=0
while IFS= read -r archive; do
  [ -n "$archive" ] || continue
  archive_path="$BACKUP_DIR/$archive"
  case "$archive_path" in "$BACKUP_DIR"/"$APP_NAME"-*.tar.gz) ;; *) echo "Unexpected backup path; skipping retention cleanup." >&2; break;; esac
  if gzip -t "$archive_path" 2>/dev/null; then
    if [ "$KEPT_APP_ARCHIVES" -lt 3 ]; then
      KEPT_APP_ARCHIVES=$((KEPT_APP_ARCHIVES + 1))
    else
      rm -- "$archive_path"
      echo "Pruned older application backup: $archive"
    fi
  else
    rm -- "$archive_path"
    echo "Removed incomplete application backup: $archive"
  fi
done < "$ARCHIVE_LIST"
rm -f "$ARCHIVE_LIST"
# Keep the previous application available for manual rollback until post-deploy smoke tests are approved.
echo "Previous application files retained for rollback at: $APP_ARCHIVE"
if [ "$NODE_MODULES_MOVED" -eq 1 ]; then
  echo "Previous runtime dependencies retained for rollback at: $ROLLBACK_NODE_MODULES"
fi
echo "Deployment successful. Application backup: $APP_ARCHIVE"
echo "Verified database backup retained at: $DB_BACKUP_PATH"
