# 09 — Student Classroom & Guardian Portal Guide

**Alom's English Center LMS** provides dedicated experiences for both **Students** (`MyLearningView.tsx`, `ClassroomPlayerView.tsx`) and **Guardians** (`GuardianPanelView.tsx`).

> **বাংলা নির্দেশিকা:** শিক্ষার্থীরা `My Learning` ও `Classroom Player` থেকে ভিডিও ক্লাস, মডিউল কুইজ, টাইমড পরীক্ষা, অ্যাসাইনমেন্ট ও ভেরিফায়েবল সার্টিফিকেট পাবে এবং অভিভাবকেরা `Guardian Portal` থেকে সন্তানের উপস্থিতি, পরীক্ষার গড় ও প্রগ্রেস দেখতে পারবেন।

---

## Student Learning Flow

1. **Discovery & Enrollment**:
   - Browse homepage courses, horizontal Book Store shelves, or academic timeline landings (`Class 5–12`, `SSC`, `HSC`, `English`, `Skills`, `Free Courses`).
   - Enroll in free courses immediately (`status: 'active'`) or submit manual/gateway payments (`bKash`, `Nagad`, `Rocket`, `Upay`, `SSLCommerz`, `Bank`, `Branch Cash`).
2. **Interactive Classroom (`ClassroomPlayerView.tsx`)**:
   - Watch embedded video lessons with clean notes (`NotesMarkdown`).
   - Mark lessons complete (`POST /api/learning/complete-lesson`) — reaching 100% automatically issues a unique verifiable certificate (`AEC-YYYY-XXXXXX`).
   - Take lesson quizzes, course timed exams (`ExamRunnerModal`), and submit assignments.
3. **My Learning Hub & Profile Picture (`MyLearningView.tsx`)**:
   - Resume active courses, inspect payment receipts, view live attendance history, check exam & assignment scores, download/verify certificates, and update account profile (`PATCH /api/auth/profile`).
   - Upload or **drag-and-drop a Profile Picture** (`POST /api/media/upload` with `folder="avatars"`) either from the **Profile** tab or by clicking your user avatar chip in the top-right portal header. Your profile photo updates immediately in the Navbar and across all portals.
4. **Offline PWA & Study Coach**:
   - Install as an app via **Install App** button (`PWAInstallButton.tsx`) for cached offline access.
   - Ask questions anytime via **Study Coach** widget (`/api/study-coach/ask`, grounded local bilingual FAQ + optional self-configured LLM endpoint).

---

## Portal Profile & Avatar Editing (All Roles)

- **All Authenticated Roles** (`Student`, `Teacher`, `Branch Manager`, `Guardian`, `Admin`): Click the top-right user avatar chip in `PortalWorkspaceShell` to open the **Edit Profile & Photo** modal, drag-and-drop or upload a profile photo (`avatarUrl`), update phone/name, or change your password.
- Note: Teacher display names stay locked during self-edits to keep existing course and live-class ownership intact.

---

## Guardian Portal

- Accessible to authenticated `guardian` and `admin` users (`GET /api/guardian/overview`).
- Displays child academic progress percentages, attendance rate, exam average, and mentor feedback notes.
