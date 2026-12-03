# 03 — Database Architecture & Migrations

The LMS ships with a migration ledger (`schema_migrations`) that records successfully applied SQL migration filenames. Complete legacy schemas are baselined without replaying old data-changing migrations; incomplete legacy schemas fail closed and require backup-backed review. Fresh databases apply each migration once. The LMS also ships with a dual relational database adapter (`server/db/adapter.ts`) supporting both **MySQL 8 / MariaDB 10.6+** (for cPanel & production hosting) and **SQLite (`node:sqlite`)** (for zero-config local execution and testing).

> **বাংলা সারাংশ:** সিস্টেমটি `.env` ফাইলের `DB_CLIENT` সেটিং অনুযায়ী **MySQL** (cPanel প্রোডাকশনের জন্য) এবং **SQLite** (লোকাল টেস্ট বা সিঙ্গেল সার্ভারের জন্য)—দুই ধরনের ডাটাবেসেই স্বয়ংক্রিয়ভাবে মাইগ্রেশন চালাতে পারে।

---

## Database Configuration

| Environment Variable | SQLite Mode | MySQL Mode |
| --- | --- | --- |
| `DB_CLIENT` | `sqlite` | `mysql` |
| `SQLITE_PATH` | `./storage/aloms-lms.sqlite` | *(unused)* |
| `DB_HOST` | *(unused)* | `localhost` |
| `DB_PORT` | *(unused)* | `3306` |
| `DB_NAME` | *(unused)* | `aloms_lms_db` |
| `DB_USER` / `DB_PASSWORD` | *(unused)* | cPanel MySQL credentials |

---

## Core Relational Tables

Migrations are maintained under:
- `server/migrations/mysql/001_initial_schema.sql`
- `server/migrations/sqlite/001_initial_schema.sql`

### Key Schema Groups

1. **Identity & Access Control**:
   - `users` (`uid`, `email`, `password_hash`, `display_name`, `phone`, `avatar_url`, `role`, `branch_id`, `active`) — includes additive `ALTER TABLE` migration for `avatar_url` on existing databases.
   - `system_secrets` (stores `admin_pin` scrypt hash — never plain text)
   - `activity_logs` (immutable audit trail for logins, payments, updates, rollbacks)
2. **Academic Catalog & Content**:
   - `branches`, `categories`, `courses`, `lessons`, `live_classes`
   - Supports soft-delete (`trashed = 1`) and syllabus metadata (`syllabus_json`)
3. **Commerce & Enrollments**:
   - `coupons` (server-validated discount percentages and expiration)
   - `payment_transactions` (bKash, Nagad, Rocket, Upay, SSLCommerz, Bank, Branch Cash)
   - `enrollments` (tracks completed lesson IDs, quiz scores, and `pending`/`active`/`completed`/`suspended` status)
4. **Assessments & Outcomes**:
   - `exams`, `exam_questions` (`correct_index` filtered out for student requests), `exam_attempts`
   - `assignments`, `assignment_submissions`
   - `attendance_records`, `certificates`, `guardian_reports`
5. **CMS, Carousel & Update Center**:
   - `site_settings` (`main` JSON configuration + `platform_version`)
   - `system_backups` (full JSON table snapshots + SHA-256 verification checksum)
   - `platform_releases` (version changelog, verification status, pre-update backup reference, rollback timestamp)

---

## CLI Migration & Seed Commands

```bash
# Apply SQL schema migrations to the configured database
npm run migrate

# Optional: Seed sample courses, branches, and demo accounts in a fresh, non-production setup only.
# Never run this on an established production database.
npm run seed
```

When using the browser **First-Run Installer Wizard** on a genuinely empty database, schema migration and initial setup run automatically. On an established production database, do not rerun the installer or seed command.
