#!/usr/bin/env bash
# Restore a verified cPanel MySQL deployment backup.
# This is intentionally manual and destructive: exact confirmation is required.
set -Eeuo pipefail
umask 077

APP_PATH="$(printenv APP_PATH 2>/dev/null || true)"
BACKUP_PATH="$(printenv BACKUP_PATH 2>/dev/null || true)"
BACKUP_SHA256="$(printenv BACKUP_SHA256 2>/dev/null || true)"
CONFIRM_DATABASE_RESTORE="$(printenv CONFIRM_DATABASE_RESTORE 2>/dev/null || true)"

[ -n "$APP_PATH" ] || { echo "APP_PATH is required." >&2; exit 1; }
[ -n "$BACKUP_PATH" ] || { echo "BACKUP_PATH is required." >&2; exit 1; }
[ -n "$BACKUP_SHA256" ] || { echo "BACKUP_SHA256 is required." >&2; exit 1; }
[ "$CONFIRM_DATABASE_RESTORE" = "YES" ] || {
  echo "Refusing database restore: set CONFIRM_DATABASE_RESTORE=YES only after verifying the target." >&2
  exit 1
}
[[ "$BACKUP_SHA256" =~ ^[a-f0-9]{64}$ ]] || { echo "Invalid BACKUP_SHA256." >&2; exit 1; }
case "$APP_PATH" in /home/*) ;; *) echo "Unsafe APP_PATH." >&2; exit 1;; esac
APP_PATH="$(realpath -e "$APP_PATH")"
case "$APP_PATH" in /home/*) ;; *) echo "Resolved APP_PATH must remain under /home." >&2; exit 1;; esac
case "$APP_PATH" in */public_html|*/public_html/*) echo "Application must remain outside public_html." >&2; exit 1;; esac
[ -f "$APP_PATH/.env" ] || { echo "Production .env is missing." >&2; exit 1; }

APP_NAME="$(basename "$APP_PATH")"
PARENT_DIR="$(dirname "$APP_PATH")"
BACKUP_DIR="$PARENT_DIR/.aec-deploy-backups"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

BACKUP_PATH="$(realpath -e "$BACKUP_PATH")"
case "$BACKUP_PATH" in "$BACKUP_DIR"/*.sql.gz) ;; *) echo "Backup must be a .sql.gz file inside $BACKUP_DIR." >&2; exit 1;; esac
[ -s "$BACKUP_PATH" ] || { echo "Backup is missing or empty." >&2; exit 1; }
gzip -t "$BACKUP_PATH"
ACTUAL_SHA256="$(sha256sum "$BACKUP_PATH" | awk '{print $1}')"
[ "$ACTUAL_SHA256" = "$BACKUP_SHA256" ] || { echo "Backup checksum mismatch; refusing restore." >&2; exit 1; }

NODE_VENV_ROOT="$HOME/nodevenv/$APP_NAME"
[ -d "$NODE_VENV_ROOT" ] || { echo "cPanel Node environment is missing: $NODE_VENV_ROOT" >&2; exit 1; }
NODE_ACTIVATE="$(find "$NODE_VENV_ROOT" -mindepth 3 -maxdepth 3 -name activate -path '*/bin/activate' -print 2>/dev/null | sort -V | tail -n 1)"
[ -n "$NODE_ACTIVATE" ] && [ -r "$NODE_ACTIVATE" ] || { echo "No readable cPanel Node activation script found." >&2; exit 1; }
# shellcheck disable=SC1090
set +u
. "$NODE_ACTIVATE"
set -u

for bin in node mysql gzip sha256sum realpath; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required command: $bin" >&2; exit 1; }
done

MYSQL_CNF="$BACKUP_DIR/.$APP_NAME-restore-$$.cnf"
[ ! -e "$MYSQL_CNF" ] || { echo "Temporary MySQL config path already exists; refusing restore." >&2; exit 1; }
RESTORE_SQL_TMP="$(mktemp "$BACKUP_DIR/.$APP_NAME-restore-XXXXXX")"
cleanup() { rm -f -- "$MYSQL_CNF" "$RESTORE_SQL_TMP"; }
trap cleanup EXIT

DB_NAME="$(node --input-type=module - "$APP_PATH/.env" "$MYSQL_CNF" <<'NODE'
import fs from 'node:fs';
import dotenv from 'dotenv';

const env = dotenv.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (String(env.DB_CLIENT || 'sqlite').toLowerCase() !== 'mysql') {
  throw new Error('Restore helper supports DB_CLIENT=mysql only.');
}
const database = String(env.DB_NAME || '').trim();
const host = String(env.DB_HOST || 'localhost').trim();
const port = String(env.DB_PORT || '3306').trim();
const user = String(env.DB_USER || '').trim();
const password = String(env.DB_PASSWORD || '');
if (!database || !/^[A-Za-z0-9_$-]+$/.test(database)) throw new Error('DB_NAME is missing or invalid.');
if (!host || /[\r\n]/.test(host)) throw new Error('DB_HOST is invalid.');
if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('DB_PORT is invalid.');
if (!user || /[\r\n]/.test(user)) throw new Error('DB_USER is missing or invalid.');
if (!password) throw new Error('DB_PASSWORD is empty; refusing restore.');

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
fs.writeFileSync(process.argv[3], content, { mode: 0o600, flag: 'wx' });
fs.chmodSync(process.argv[3], 0o600);
process.stdout.write(database);
NODE
)"
[ -n "$DB_NAME" ] || { echo "Could not read production database name." >&2; exit 1; }

echo "Creating a fresh pre-restore database backup..."
PRE_RESTORE_OUTPUT="$(APP_PATH="$APP_PATH" bash "$(dirname "$0")/backup-cpanel-database.sh")"
PRE_RESTORE_PATH="$(printf '%s\n' "$PRE_RESTORE_OUTPUT" | sed -n 's/^DATABASE_BACKUP_PATH=//p' | tail -n 1)"
PRE_RESTORE_SHA="$(printf '%s\n' "$PRE_RESTORE_OUTPUT" | sed -n 's/^DATABASE_BACKUP_SHA256=//p' | tail -n 1)"
[[ "$PRE_RESTORE_PATH" == "$BACKUP_DIR"/*.sql.gz ]] || { echo "Fresh pre-restore backup was not created; refusing restore." >&2; exit 1; }
[[ "$PRE_RESTORE_SHA" =~ ^[a-f0-9]{64}$ ]] || { echo "Fresh pre-restore backup checksum is invalid; refusing restore." >&2; exit 1; }
[ -s "$PRE_RESTORE_PATH" ] && gzip -t "$PRE_RESTORE_PATH" || { echo "Fresh pre-restore backup failed integrity validation; refusing restore." >&2; exit 1; }
[ "$(sha256sum "$PRE_RESTORE_PATH" | awk '{print $1}')" = "$PRE_RESTORE_SHA" ] || { echo "Fresh pre-restore backup checksum verification failed; refusing restore." >&2; exit 1; }
echo "Pre-restore backup retained at: $PRE_RESTORE_PATH"
echo "Pre-restore backup SHA-256: $PRE_RESTORE_SHA"

echo "Preparing and validating the selected SQL backup..."
gzip -dc "$BACKUP_PATH" > "$RESTORE_SQL_TMP"
[ -s "$RESTORE_SQL_TMP" ] && grep -q 'CREATE TABLE' "$RESTORE_SQL_TMP" || {
  echo "Selected backup has no table definitions; refusing restore." >&2
  exit 1
}
DB_USE_LINE="USE \`$DB_NAME\`;"
grep -Fq "$DB_USE_LINE" "$RESTORE_SQL_TMP" || {
  echo "Selected backup does not contain a USE statement for configured database $DB_NAME; refusing restore." >&2
  exit 1
}

# cPanel database users commonly have privileges on the assigned database
# but not CREATE DATABASE. A --databases dump includes a CREATE DATABASE
# statement even though the target database already exists. Verify that any
# such statement names the configured database, then omit it from the import.
if grep -q '^CREATE DATABASE ' "$RESTORE_SQL_TMP"; then
  grep '^CREATE DATABASE ' "$RESTORE_SQL_TMP" | grep -Fq "\`$DB_NAME\`" || {
    echo "Backup CREATE DATABASE target does not match configured DB_NAME; refusing restore." >&2
    exit 1
  }
  sed -i '/^CREATE DATABASE /d' "$RESTORE_SQL_TMP"
fi

echo "Restoring database $DB_NAME. Do not interrupt this command..."
mysql --defaults-extra-file="$MYSQL_CNF" --default-character-set=utf8mb4 "$DB_NAME" < "$RESTORE_SQL_TMP"
[ "$(mysql --defaults-extra-file="$MYSQL_CNF" --default-character-set=utf8mb4 --batch --skip-column-names "$DB_NAME" -e 'SELECT 1')" = "1" ] || {
  echo "Post-restore database connectivity check failed. Keep both backups and inspect the database before retrying." >&2
  exit 1
}

echo "Database restore completed and connection check passed."
echo "Restored backup: $BACKUP_PATH"
echo "Restored backup SHA-256: $BACKUP_SHA256"
echo "Pre-restore backup retained at: $PRE_RESTORE_PATH"
