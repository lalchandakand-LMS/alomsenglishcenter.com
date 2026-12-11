# cPanel production database backups

The production deployment workflow creates a MySQL dump before replacing the application.

## Required GitHub Actions secret

Create a repository Actions secret named `CPANEL_BACKUP_ENCRYPTION_PASSPHRASE`:

1. Open the repository's **Settings → Secrets and variables → Actions**.
2. Select **New repository secret**.
3. Set the name to `CPANEL_BACKUP_ENCRYPTION_PASSPHRASE`.
4. Use a randomly generated passphrase with at least 32 characters.
5. Store that passphrase in a trusted password manager and keep a secure offline recovery copy. It is required to decrypt backups.

Do not put the passphrase in source code, workflow files, issues, or chat messages.

## Deployment backup sequence

Before deployment, the workflow:

1. Runs `mysqldump` (or `mariadb-dump`) on the cPanel host using the existing `.env` database settings.
2. Writes the compressed dump under the private sibling directory `.aec-deploy-backups`, with restrictive file permissions.
3. Checks the gzip stream, confirms the dump contains table definitions, and calculates SHA-256.
4. Copies the dump to the GitHub Actions runner over the verified SSH host key and compares the SHA-256.
5. Encrypts the dump with GnuPG AES-256 before uploading it as a GitHub Actions artifact.
6. Stops without deploying if any backup, checksum, encryption, or artifact-upload step fails.
7. Requires the remote deployment script to verify the same database backup path and SHA-256 before moving the live application.

The encrypted artifact is retained for 30 days. The unencrypted dump remains on the cPanel host in `$HOME/.aec-deploy-backups/` with owner-only permissions. Keep an additional copy of important backups in your own secure storage; do not rely on the 30-day artifact retention as your only long-term backup.

## Manual database recovery after a failed migration

MySQL DDL statements can implicitly commit. A failed migration may therefore leave some schema changes in place even though the previous application code remains active. The deployment does not automatically restore the database: doing so could discard legitimate writes made during or after the failed deployment. Stop further deployment attempts and review the migration error and schema state first.

The repository includes `scripts/restore-cpanel-database.sh` for an explicitly approved, manual restore. Run it from a trusted cPanel Terminal only after selecting the correct backup and confirming the production database target. It:

1. Requires `CONFIRM_DATABASE_RESTORE=YES`, an exact backup path, and its SHA-256 checksum.
2. Refuses backups outside the private `.aec-deploy-backups` directory, invalid checksums, invalid gzip streams, and non-MySQL configurations.
3. Creates and verifies a fresh backup of the database as it exists immediately before restoration. If this safety backup cannot be created, the restore stops.
4. Verifies the dump's `USE` target matches `DB_NAME`; removes only the matching `CREATE DATABASE` statement because cPanel database users may not have permission to create databases, while the configured database must already exist.
5. Restores the selected dump using the database credentials in the existing application `.env`, without printing credentials.
6. Checks that a database connection still works and reports both the restored backup and the pre-restore safety backup.

Example command (replace every placeholder with values you have independently verified; do not paste passwords or secrets):

```bash
APP_PATH="/home/CPANEL_USER/lms-app" \
BACKUP_PATH="/home/CPANEL_USER/.aec-deploy-backups/lms-app-db-TIMESTAMP.sql.gz" \
BACKUP_SHA256="64_CHARACTER_SHA256_FROM_BACKUP_RECORD" \
CONFIRM_DATABASE_RESTORE=YES \
bash "/home/CPANEL_USER/lms-source/scripts/restore-cpanel-database.sh"
```

The helper is destructive by design. Do not run it as a routine deployment step, against a guessed backup, or without an independently checked target database. A successful `SELECT 1` confirms connectivity only; complete application smoke tests are still required. The helper does not reverse application code changes or automatically rerun migrations.

## Decrypting a downloaded backup

On a trusted computer with GnuPG and gzip installed, save the passphrase in a local file whose permissions are restricted to your account (for example, `chmod 600 backup-passphrase.txt`). Then run:

```bash
gpg --batch --pinentry-mode loopback --passphrase-file backup-passphrase.txt \
  --decrypt production.sql.gz.gpg | gzip -dc > production.sql
```

Restore only after confirming the target database and taking a separate backup of its current contents. Use the database credentials and restore procedure provided by your hosting provider. Never paste database credentials or the backup passphrase into a public terminal transcript.

## Supported production database

This automated deployment gate intentionally requires `DB_CLIENT=mysql` and an available `mysqldump` or `mariadb-dump` binary on the cPanel host. If either is unavailable, the workflow stops before replacing the application. SQLite deployments require a separate, SQLite-aware online backup procedure and are not silently treated as MySQL.
