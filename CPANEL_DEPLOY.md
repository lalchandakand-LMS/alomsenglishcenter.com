# cPanel Deployment Guide - Alom English Center LMS v3

## Requirements
- cPanel Setup Node.js App / Phusion Passenger.
- Node.js 20.19+ or 22.12+ (required by Vite 8).
- MySQL 8 / MariaDB 10.6+ for production.
- Application root outside public_html.

## New installation only
1. Create a MySQL database and database user; grant all privileges on that database.
2. Extract this package into a private application directory such as /home/CPANEL_USER/aloms-lms.
3. Copy .env.example to .env. Configure NODE_ENV=production, APP_URL, DB_CLIENT=mysql, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, SESSION_SECRET, and UPDATE_SIGNING_SECRET. Use two different random 64-character hexadecimal secrets.
4. Run chmod +x install.sh && ./install.sh. If it creates .env and exits, edit the file and run it again.
5. In cPanel Setup Node.js App choose Node.js 20.19+ or 22.12+, Production mode, the private application root, your domain, and startup file app.js.
6. Restart the app, open the domain, complete the first-run Admin installer, and check /api/health returns ok: true and dbClient: mysql.

## Updating an existing live site
- Do not rerun the first-run installer or seed scripts.
- Do not replace .env, storage/, uploads, or the production database.
- Take and verify an off-server database backup before deployment.
- Use the approval-gated GitHub Actions workflow named Deploy LMS to cPanel. It deploys the exact successful CI artifact, preserves .env and storage/, creates a timestamped backup, and rolls back the app directory if build or health checks fail.
- Do not use ad-hoc file replacement for production updates.
