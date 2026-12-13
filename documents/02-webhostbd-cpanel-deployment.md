# 02 — Web Host BD cPanel Deployment Guide

This guide deploys Alom's English Center LMS as a self-hosted Node.js application using cPanel Setup Node.js App (Phusion Passenger) and MySQL/MariaDB.

> বাংলা: cPanel-এ Node.js App তৈরি করে MySQL database সংযুক্ত করুন। পুরোনো কোনো ফাইল বা database মুছে ফেলার আগে আলাদা backup রাখুন। এই guide নিজে থেকে cPanel-এর কোনো resource delete করে না।

## 1. Create a dedicated MySQL database

1. Open cPanel → MySQL Databases.
2. Create a new database and a new database user.
3. Assign the user ALL PRIVILEGES to this database.
4. Record the exact cPanel-prefixed database name, username, password, and host (usually localhost).

## 2. Obtain the release package and upload it outside the public document root

1. Open this repository's GitHub Actions page and download the artifact named `aloms-english-center-lms-cpanel` from the latest successful LMS CI run. The workflow runs lint, tests, the production build, and ZIP packaging before uploading it.
2. Extract the downloaded GitHub artifact wrapper on your computer. It contains the actual deployment file named `aloms-english-center-lms.zip`. Upload this inner deployment ZIP to cPanel; do not upload the wrapper ZIP.
3. In File Manager, create an application folder such as `/home/CPANEL_USER/aloms-lms` (outside `public_html`), then extract the inner deployment ZIP directly into that folder.
4. Confirm that `app.js`, `install.sh`, `package.json`, `server/`, and `src/` are directly inside the application folder. There must not be an extra `aloms-english-center-lms/` subfolder between the Application Root and these files.
5. Keep `.env`, `storage/`, source files, and `node_modules/` outside `public_html`.
6. Copy `.env.example` to `.env` and edit it. Set `DB_CLIENT=mysql`, the exact database credentials, the production URL, two different randomly generated 64-character hexadecimal signing secrets, and a third independent 64-character hexadecimal value for `ADMIN_ROUTE_SECRET`.
7. Do not put database passwords or signing secrets in GitHub or in a public web directory.

Example secret generation (run three times; use a different result each time):

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

## 3. Install and build

In cPanel Terminal or SSH, change to the application folder and run:

    chmod +x install.sh
    ./install.sh

If the script creates .env and stops, edit .env as described above and run it again. The script uses the lockfile (npm ci) and builds the frontend and Express server. It does not create demo accounts or default admin credentials. Database migrations run on application startup.

`ADMIN_ROUTE_SECRET` is used only by the server to create the private Admin entry path. Keep the value only in the server-side `.env` / cPanel environment variables. Do not put the resulting URL in GitHub, `robots.txt`, menus, or public pages. If it is missing or invalid, the private Admin entry is disabled.

## 4. Configure Setup Node.js App

In cPanel → Setup Node.js App → Create Application:

- Node.js: 20.11+ (use the newest supported LTS version available from your host)
- Application mode: Production
- Application root: /home/CPANEL_USER/aloms-lms
- Application URL: your domain, e.g. alomsenglishcenter.com
- Startup file: app.js

Save the application, ensure its environment variables match .env, then restart it. The startup file loads dist-server/server/index.js; Express serves the built dist/ frontend and API.

## 5. HTTPS and Apache

Enable SSL for the domain in cPanel first. cPanel/Passenger may generate its own .htaccess; do not overwrite Passenger directives. Review .htaccess.example and merge only the HTTPS, no-index, and sensitive-file protection rules that are compatible with the generated configuration.

Keep the application root outside public_html. Do not expose .env, SQLite files, backups, source maps, or private storage through Apache.

## 6. Complete first-run installation

Open the HTTPS domain. The one-time installer should appear after the MySQL connection and migrations succeed.

- Set the real Admin email.
- Use a unique password of at least 14 characters.
- Set a 6–12 digit Admin Security PIN that is not reused elsewhere.
- Choose whether to load starter catalog content.
- Complete installation and verify the Admin can sign in.

The installer locks after the first Admin is created. Do not manually rerun seed scripts on production.

## 7. Post-install checks

- Open /api/health and confirm ok: true and dbClient: "mysql".
- Sign in, sign out, and sign in again.
- Verify the public homepage, course detail, uploaded media, and admin portal.
- Confirm the domain redirects to HTTPS and .env is not publicly accessible.
- Configure off-server database and uploads backups before adding real student data.

Important: This guide does not certify payment-gateway verification, email/OTP delivery, or every role/branch permission as production-ready. Those integrations require provider credentials and separate acceptance tests.
