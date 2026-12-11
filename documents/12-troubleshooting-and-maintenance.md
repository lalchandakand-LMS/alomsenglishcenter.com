# 12 — Troubleshooting, Verification & Maintenance

Quick diagnostic steps for local development, cPanel Passenger hosting, database switching, and automated verification.

> **বাংলা নির্দেশিকা:** সার্ভার স্টার্ট না হওয়া, MySQL কানেকশন ত্রুটি, অ্যাডমিন পিন লক বা বিল্ড সমস্যার দ্রুত সমাধান নিচে দেওয়া হলো।

---

## Common Issues & Fixes

| Symptom | Cause | Resolution |
| --- | --- | --- |
| **Installer keeps showing after refresh** | No `super_admin` row in `users` | Complete the First-Run Installer form once, or run `npm run db:seed` with `ADMIN_INITIAL_PASSWORD` & `ADMIN_INITIAL_PIN` set in `.env`. |
| **HTTP 429 on Admin PIN** | 5 consecutive incorrect PIN guesses | Wait 15 minutes for the rate-limit window to reset (`checkRateLimit`), then enter the correct 6–12 digit PIN. |
| **MySQL connection refused on cPanel** | Incorrect `.env` credentials or user lacks privileges | Verify `DB_HOST=localhost`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and grant **ALL PRIVILEGES** in cPanel → MySQL Databases. |
| **Changes not visible in production** | Stale build in `dist/` or `dist-server/` | Run `npm run build` and click **Restart** in cPanel → Setup Node.js App. |
| **Uploaded image returns 404** | Apache rewriting `/uploads` or missing `storage/uploads/` | Ensure `app.js` is the Passenger startup file and `.htaccess` does not block `/uploads/`. |
| **Update manifest rejected (`403`)** | Tampered JSON or mismatched `UPDATE_SIGNING_SECRET` | Sign the manifest on the target server via **Admin → Updates → Sign Package** or ensure `UPDATE_SIGNING_SECRET` matches `.env`. |

---

## Maintenance & Verification Commands

```bash
# TypeScript typecheck (frontend + Express backend)
npm run lint

# Run unit + API integration test suite (17 tests)
npm test

# Production build (Vite dist/ + compiled dist-server/)
npm run build

# Build clean deployment archive (aloms-english-center-lms.zip)
npm run package:zip
```

Always create a **Manual Backup** inside **Admin → Updates & Backups** (and download the JSON snapshot offsite) prior to major database migrations or server upgrades.
