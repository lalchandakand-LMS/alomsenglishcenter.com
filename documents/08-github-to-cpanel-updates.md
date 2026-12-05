# GitHub-to-cPanel Production Updates

## Deployment model
GitHub is the source of truth. Develop on a feature branch, open a PR, and require every CI check to pass before merging to `main`. LMS CI runs TypeScript lint, automated tests, the production build, and creates a clean cPanel ZIP artifact.

Production deployment is a separate manual workflow. GitHub environment protection (such as required reviewers) enforces approval only when those protection rules are configured. It deploys only a successful CI artifact from `main`; it does not rebuild untested source code on the server.

## One-time GitHub configuration
1. Open GitHub **Settings → Environments** and create an environment named `production`.
2. Add required reviewers to the environment so a production deploy requires explicit approval.
3. Add these secrets to the `production` environment:
   - `CPANEL_SSH_HOST`: Web Host BD SSH hostname.
   - `CPANEL_SSH_PORT`: SSH port supplied by the host.
   - `CPANEL_SSH_USER`: cPanel SSH username.
   - `CPANEL_SSH_PRIVATE_KEY`: private key for a dedicated deployment key; install its public key in cPanel SSH Access.
   - `CPANEL_SSH_KNOWN_HOSTS`: verified SSH host-key line for the exact host and port. Obtain and verify it with Web Host BD; host-key checking stays enabled.
   - `CPANEL_APP_PATH`: absolute Node.js application directory outside `public_html`, e.g. `/home/CPANEL_USER/aloms-lms`.
   - `CPANEL_APP_URL`: production HTTPS origin, e.g. `https://alomsenglishcenter.com`.
   - `CPANEL_BACKUP_ENCRYPTION_PASSPHRASE`: a randomly generated passphrase of at least 32 characters. It encrypts the verified production database backup before that backup is stored as a private GitHub Actions artifact. Keep it only in the `production` environment secret store; never commit or print it.
4. Confirm the existing cPanel application has a valid production `.env`, working MySQL credentials, and its domain mapped to the Node.js app.
5. Ensure SSH, Node.js 20+, npm, unzip, tar and curl are available to the cPanel account.

Never put private keys, database passwords, `.env`, or signing secrets in the repository.

## Deploying after installation
1. Develop and test changes on a feature branch.
2. Open a PR to `main`; fix every failing or skipped required check before merging.
3. Open **Actions → Deploy LMS to cPanel → Run workflow**.
4. Enter the run ID of the successful **LMS CI** run whose head branch is `main`.
5. Approve the `production` environment deployment when GitHub requests approval.

The workflow downloads that exact tested ZIP, verifies its archive, connects over pinned SSH host keys, creates and checksum-verifies a production database backup, encrypts the backup with AES-256, and stores only the encrypted backup as a private GitHub Actions artifact. It then deploys the release. The remote script refuses paths inside `public_html`, requires the existing production `.env`, preserves `.env` and `storage/` (including uploads/backups), creates a timestamped pre-deploy archive, installs locked dependencies, rebuilds, restarts Passenger, checks `/api/health`, and restores the previous application directory if build or health verification fails.

Database migrations run at application startup. New migrations must be additive and backward-compatible. Do not delete/rename production columns or data in an ordinary deploy. Take and verify a separate off-server database backup before destructive schema changes.

## First installation vs later updates
First installation remains a one-time cPanel setup using the deployment guide and installer. The GitHub workflow is for an already-installed app and deliberately refuses to overwrite a missing `.env`. No automatic deploy happens on every push: successful CI, an explicit manual deploy request, and production approval are required.
