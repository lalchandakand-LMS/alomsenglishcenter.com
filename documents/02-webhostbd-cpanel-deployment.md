# 02 — Web Host BD cPanel Deployment Guide

This guide walks through deploying **Alom's English Center LMS** on **Web Host BD cPanel Hosting** using **Setup Node.js App (Phusion Passenger)** and **MySQL**.

> **বাংলা নির্দেশিকা:** Web Host BD-র cPanel-এ **Setup Node.js App** এবং **MySQL Databases** ব্যবহার করে খুব সহজেই এই LMS লাইভ করা যায়।

---

## Step 1: Prepare MySQL Database in cPanel

1. Log in to your **Web Host BD cPanel** dashboard.
2. Open **MySQL® Databases**:
   - Create a database (e.g., `cpaneluser_aloms_lms`).
   - Create a database user with a strong password.
   - Assign **ALL PRIVILEGES** for that user to the database.
3. Note down `DB_HOST` (usually `localhost`), `DB_NAME`, `DB_USER`, and `DB_PASSWORD`.

---

## Step 2: Upload & Extract Project Package

1. Open **cPanel → File Manager** and create a folder outside `public_html` or inside your app directory (e.g., `/home/username/aloms-lms`).
2. Upload `aloms-english-center-lms.zip` and click **Extract**.
3. Copy `.env.example` to `.env` inside `/home/username/aloms-lms/.env`:

```env
NODE_ENV=production
PORT=3000
APP_URL=https://alomsenglishcenter.com

DB_CLIENT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_NAME=cpaneluser_aloms_lms
DB_USER=cpaneluser_lms_user
DB_PASSWORD=your_strong_mysql_password

# Generate 64-char random hex secrets:
SESSION_SECRET=replace_with_random_64_hex
UPDATE_SIGNING_SECRET=replace_with_random_64_hex
```

---

## Step 3: Build Frontend & Server Bundle

Run via **cPanel Terminal** or SSH inside your app folder:

```bash
npm install
npm run build
```

*(Or run `./install.sh` directly — it installs packages, compiles `dist/` + `dist-server/`, and runs migrations if `.env` exists.)*

Verify both build folders exist:
- `dist/` (Vite production SPA + PWA assets)
- `dist-server/` (Compiled Express backend)

---

## Step 4: Configure Setup Node.js App (Phusion Passenger)

1. In cPanel, open **Setup Node.js App** → **Create Application**:
   - **Node.js version**: **Node 20.x or 22.x** (Node 22 recommended so `node:sqlite` fallback also works cleanly)
   - **Application mode**: **Production**
   - **Application root**: `/home/username/aloms-lms`
   - **Application URL**: `alomsenglishcenter.com` (or subdomain)
   - **Application startup file**: **`app.js`**
2. Click **Create**, then click **Restart** after adding `.env`.

### How `app.js` Works

`app.js` bridges Phusion Passenger / IISNode / cPanel environments cleanly:
- Loads compiled `dist-server/server/index.js`
- Binds cleanly whether Passenger intercepts `http.Server.listen` or sets `process.env.PORT`
- Keeps static media (`/uploads`) and PWA manifest accessible under Apache

---

## Step 5: Configure Apache `.htaccess` (If Needed)

Copy `.htaccess.example` to your domain document root `.htaccess` to enforce HTTPS redirection, disable directory listing, and block direct access to `.env`, `storage/*.sqlite`, or hidden files.

---

## Step 6: Complete First-Run Web Installer

Visit `https://your-domain.com/` in your browser:
1. The **First-Run Installer Wizard** appears automatically because no `super_admin` exists yet.
2. Enter your brand name, Super Admin email, strong password (8+ chars), and a **6–12 digit Admin Security PIN**.
3. Choose whether to load starter sample courses/carousel/branches, then click **Install Platform**.
4. Once complete, the installer locks permanently (`HTTP 409`).
