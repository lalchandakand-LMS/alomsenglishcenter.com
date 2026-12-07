#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${APP_PATH:?APP_PATH is required}"
case "$APP_PATH" in /home/*) ;; *) echo "Unsafe APP_PATH" >&2; exit 1;; esac
command -v realpath >/dev/null 2>&1 || { echo "Missing realpath" >&2; exit 1; }
APP_PATH="$(realpath -e "$APP_PATH")"
case "$APP_PATH" in /home/*) ;; *) echo "Resolved APP_PATH must remain under /home" >&2; exit 1;; esac
case "$APP_PATH" in */public_html|*/public_html/*) echo "Application must remain outside public_html" >&2; exit 1;; esac
[ -f "$APP_PATH/.env" ] || { echo "Production .env is missing" >&2; exit 1; }

# cPanel's Node.js selector exposes Node through nodevenv activation. SSH
# non-interactive shells do not reliably load that environment, so activate
# the newest app-specific virtual environment explicitly before using Node.
APP_NAME="$(basename "$APP_PATH")"
NODE_VENV_ROOT="$HOME/nodevenv/$APP_NAME"
if [ -d "$NODE_VENV_ROOT" ]; then
  # cPanel may expose activate as a symlink; do not require -type f.
  NODE_ACTIVATE="$(find "$NODE_VENV_ROOT" -mindepth 3 -maxdepth 3 -name activate -path '*/bin/activate' -print 2>/dev/null | sort -V | tail -n 1)"
  if [ -n "$NODE_ACTIVATE" ] && [ -r "$NODE_ACTIVATE" ]; then
    # cPanel's generated activation script may reference optional variables
    # that are unset in a strict non-interactive shell. Temporarily disable
    # nounset only while sourcing the vendor script, then restore strict mode.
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

for bin in node gzip sha256sum; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required command: $bin" >&2; exit 1; }
done
if command -v mysqldump >/dev/null 2>&1; then
  DUMP_BIN="$(command -v mysqldump)"
elif command -v mariadb-dump >/dev/null 2>&1; then
  DUMP_BIN="$(command -v mariadb-dump)"
else
  echo "Neither mysqldump nor mariadb-dump is installed; refusing deployment without a database backup." >&2
  exit 1
fi

PARENT_DIR="$(dirname "$APP_PATH")"
BACKUP_DIR="$PARENT_DIR/.aec-deploy-backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
APP_NAME="$(basename "$APP_PATH")"
BACKUP_FILE="$BACKUP_DIR/$APP_NAME-db-$STAMP.sql.gz"
DUMP_TMP="$BACKUP_DIR/.$APP_NAME-db-$STAMP.sql.tmp"
MYSQL_CNF="$BACKUP_DIR/.$APP_NAME-mysql-$STAMP.cnf"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# Recover space from interrupted deployments before creating a new verified DB backup.
# Keep every valid database backup; only remove temporary files and old code archives.
for stale_zip in /tmp/aec-lms-release-*.zip; do
  [ -f "$stale_zip" ] || continue
  rm -f -- "$stale_zip"
done
find /tmp -mindepth 1 -maxdepth 1 -type d -name '.aec-stage.*' -exec rm -rf -- {} +
if [ -d "$APP_PATH/node_modules" ]; then
  find /tmp -mindepth 1 -maxdepth 1 -type d -name ".${APP_NAME}.node_modules.rollback-*" -exec rm -rf -- {} +
fi
find "$BACKUP_DIR" -maxdepth 1 -type f -name ".*${APP_NAME}-mysql-*.cnf" -mmin +30 -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name ".*${APP_NAME}-db-*.sql.tmp" -mmin +30 -delete
mapfile -t OLD_APP_ARCHIVES < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name "$APP_NAME-*.tar.gz" -printf '%T@ %f\n' | sort -nr | tail -n +3 | cut -d' ' -f2-)
for archive in "${OLD_APP_ARCHIVES[@]}"; do
  [ -n "$archive" ] && rm -f -- "$BACKUP_DIR/$archive"
done
cleanup() {
  rm -f "$DUMP_TMP" "$MYSQL_CNF" "$BACKUP_FILE"
}
trap cleanup EXIT

cd "$APP_PATH"
DB_NAME="$(node --input-type=module - "$APP_PATH/.env" "$MYSQL_CNF" <<'NODE'
import fs from 'node:fs';
import dotenv from 'dotenv';

const envPath = process.argv[2];
const configPath = process.argv[3];
const env = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
const client = String(env.DB_CLIENT || 'sqlite').toLowerCase();
if (client !== 'mysql') {
  throw new Error('Automatic production deployment requires DB_CLIENT=mysql; no database changes were made.');
}
const database = String(env.DB_NAME || '').trim();
const host = String(env.DB_HOST || 'localhost').trim();
const port = String(env.DB_PORT || '3306').trim();
const user = String(env.DB_USER || '').trim();
const password = String(env.DB_PASSWORD || '');
if (!database || !/^[A-Za-z0-9_$-]+$/.test(database)) throw new Error('DB_NAME is missing or contains unsupported characters.');
if (!host || /[\r\n]/.test(host)) throw new Error('DB_HOST is invalid.');
if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('DB_PORT is invalid.');
if (!user || /[\r\n]/.test(user)) throw new Error('DB_USER is missing or invalid.');
if (!password) throw new Error('DB_PASSWORD is empty; refusing to create an unprotected database backup.');

const quote = (value) => '"' + String(value)
  .replace(/\\/g, '\\\\')
  .replace(/"/g, '\\"')
  .replace(/\r/g, '\\r')
  .replace(/\n/g, '\\n') + '"';
const content = [
  '[client]',
  'host=' + quote(host),
  'port=' + port,
  'user=' + quote(user),
  'password=' + quote(password),
  'default-character-set=utf8mb4',
  ''
].join('\n');
fs.writeFileSync(configPath, content, { mode: 0o600, flag: 'wx' });
fs.chmodSync(configPath, 0o600);
process.stdout.write(database);
NODE
)"
[ -n "$DB_NAME" ] || { echo "Could not read production database name." >&2; exit 1; }

echo "Creating a consistent MySQL dump..." >&2
"$DUMP_BIN" --defaults-extra-file="$MYSQL_CNF" --single-transaction --quick --hex-blob --default-character-set=utf8mb4 --databases "$DB_NAME" > "$DUMP_TMP"
[ -s "$DUMP_TMP" ] || { echo "Database dump is empty." >&2; exit 1; }
grep -q 'CREATE TABLE' "$DUMP_TMP" || { echo "Database dump contains no CREATE TABLE statements." >&2; exit 1; }
gzip -c "$DUMP_TMP" > "$BACKUP_FILE"
gzip -t "$BACKUP_FILE"
BACKUP_SHA256="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"
[[ "$BACKUP_SHA256" =~ ^[a-f0-9]{64}$ ]] || { echo "Database backup checksum is invalid." >&2; exit 1; }
chmod 600 "$BACKUP_FILE"
rm -f "$DUMP_TMP" "$MYSQL_CNF"
trap - EXIT

echo "Database dump created and verified." >&2
printf 'DATABASE_BACKUP_PATH=%s\n' "$BACKUP_FILE"
printf 'DATABASE_BACKUP_SHA256=%s\n' "$BACKUP_SHA256"
