# 07 — Platform Update, Backup & Rollback System

The **Update & Backup Center** protects production sites by refusing unverified updates, creating automatic snapshots before every release, detecting runtime failures, and supporting instant rollback.

> **বাংলা নির্দেশিকা:** অ্যাডমিন প্যানেলের **Updates & Backups** ট্যাবে কোনো স্বাক্ষরবিহীন বা পরিবর্তিত (tampered) আপডেট প্যাকেজ রান হয় না। প্রতিবার আপডেটের আগে অটো-ব্যাকআপ নেওয়া হয় এবং ব্যর্থ হলে সিস্টেম স্বয়ংক্রিয়ভাবে রোলব্যাক করে।

---

## Security Workflow

1. **Manifest Verification (`verifyUpdateManifest`)**:
   - Checks semantic version (`x.y.z`), non-empty changelog, and structured payload.
   - Recomputes `SHA-256` hash of `payload` and rejects mismatches.
   - Validates `HMAC-SHA256` signature (`version|changelog|payloadSha256`) using `crypto.timingSafeEqual` against `UPDATE_SIGNING_SECRET`.
   - Unverified or tampered manifests return `HTTP 400 / 403` and **never execute**.
2. **Pre-Update Automatic Backup**:
   - Before modifying any table, `createBackupSnapshot` exports all 20 LMS tables, including user accounts and activity logs, into `system_backups` and `storage/backups/*.json` with a SHA-256 checksum.
3. **Failure Detection & Auto-Rollback**:
   - All changes execute inside a database transaction (`db.transaction(...)`).
   - If an error occurs (or **Simulated Failure Test** is enabled), the release is recorded as `failed` and the pre-update snapshot is automatically restored.
4. **1-Click Rollback & Snapshot Restore**:
   - **Release History → Rollback**: Restores the exact pre-update backup snapshot linked to that release (`POST /api/admin/updates/:releaseId/rollback`).
   - **Manual Backups**: Create named snapshots, download JSON archives (`GET /api/admin/updates/backups/:id/download`), or restore any backup (`POST /api/admin/updates/backups/:id/restore`).

---

## Signed Release Manifest Example (Admin Generator)

Admins can generate and sign test or production release manifests directly inside the **Admin → Updates & Backups** UI (`POST /api/admin/updates/sign-package`), inspect the signed JSON, verify signature status before applying, and test automatic failure rollback safely.

---

## Clean Source Code ZIP Export (GitHub & cPanel Merge)

1. Click **Download Source ZIP** in **Admin → Updates & Backups** (`GET /api/admin/updates/source-zip`) or run `npm run package:zip` from the CLI.
2. This builds `release/aloms-english-center-lms.zip` excluding `.env`, `node_modules`, `.git`, local `*.sqlite*` database files, temporary uploads/backups, and environment metadata so you can cleanly merge or upload directly into your GitHub repository or cPanel Node.js folder.
