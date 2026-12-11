# 01 — Platform Overview & Independent Architecture

**Alom's English Center LMS (v2.0.0)** is an independent, self-hosted Learning Management System designed and owned exclusively by Alom's English Center. It operates without third-party proprietary backends, vendor lock-in, or external SaaS databases.

> **বাংলা সারাংশ:** Alom's English Center LMS সম্পূর্ণ নিজস্ব ও স্বয়ংসম্পূর্ণ লার্নিং ম্যানেজমেন্ট প্ল্যাটফর্ম। এটি কোনো এক্সটার্নাল থার্ড-পার্টি ডাটাবেস বা ক্লাউড ভেন্ডরের ওপর নির্ভরশীল নয় এবং Web Host BD cPanel বা যেকোনো Node.js সার্ভারে স্বাধীনভাবে চলতে পারে।

---

## Technology Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| **Frontend SPA** | React 19 + TypeScript + Vite 8 | Cosmic starfield hero, light-theme Book Store & program landings, bilingual BN/EN UI, PWA offline cache |
| **Styling & Motion** | Tailwind CSS v4 + Framer Motion | Spotlight hover surfaces, animated metrics, responsive drawers |
| **Backend API** | Express + TypeScript (`server/index.ts`) | REST API, cookie/Bearer session tokens, scrypt hashing |
| **Database Layer** | Dual Adapter (`node:sqlite` / `mysql2`) | Seamless switching via `DB_CLIENT=sqlite` or `DB_CLIENT=mysql` |
| **Media & Backups** | Local Filesystem + DB Snapshots | Magic-byte verified image uploads in `storage/uploads/`, backups in `storage/backups/` |
| **Testing** | Node Built-in Test Runner + `tsx` | Pure logic unit tests & full HTTP integration tests |

---

## Directory Structure

```text
aloms-english-center-lms/
├── app.js                    # Phusion Passenger / cPanel Node.js entrypoint
├── .htaccess.example         # Apache Passenger + SSL + static cache template
├── .env.example              # Environment template (DB, secrets, PIN, Study Coach)
├── install.sh / install.bat  # CLI dependency & build bootstrap installers
├── package.json              # Scripts: dev, build, start, lint, test, package:zip
├── server/
│   ├── index.ts              # Express server & SPA fallback
│   ├── config/env.ts         # Environment resolution & cryptographic secret generation
│   ├── db/                   # Dual SQLite/MySQL adapter & catalog seeder
│   ├── middleware/auth.ts    # Scrypt password hashing, HMAC session tokens, RBAC, rate limit
│   ├── migrations/           # SQL schemas for both SQLite and MySQL
│   ├── routes/               # auth, catalog, learning, exams, admin, media, updates, installer
│   └── services/             # Server-authoritative pricing & signed update manager
├── src/
│   ├── components/           # Storefront, Program & Store Landings, Classrooms, Admin, Teacher, Branch, Guardian portals
│   ├── data/seedCatalog.ts   # Default courses, academic landings, carousel slides, notices
│   ├── i18n/translations.ts  # Complete BN/EN copy & localized numeral/currency formatters
│   ├── types/lms.ts          # Shared TypeScript interfaces
│   └── utils/lmsLogic.ts     # Pure grading, analytics, validation & URL sanitization helpers
├── documents/                # Operational & deployment manuals (01–12)
└── tests/                    # Automated unit & API integration tests
```

---

## Core User Roles & Portals

1. **Admin**: One unified administrator role with full system control via the protected Admin Console (`/admin-secret` or `Ctrl+Shift+A`) and a separate hashed Admin Security PIN.
2. **Teacher / Instructor**: Course creation, syllabus modules, video lessons, live Zoom/Meet schedules, MCQ question banks, timed exams, and assignment grading.
3. **Branch Manager**: Campus operations, offline & online attendance recording, cash admission intake, and branch notices.
4. **Guardian / Parent**: Progress, attendance percentages, quiz averages, fee status, and mentor summary notes.
5. **Student / Learner**: Course enrollment, 7 payment gateways, recorded classroom player, quizzes, timed exams, assignments, and verifiable certificates.
