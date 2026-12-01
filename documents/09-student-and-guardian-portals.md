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
3. **My Learning Hub (`MyLearningView.tsx`)**:
   - Resume active courses, inspect payment receipts, view live attendance history, check exam & assignment scores, download/verify certificates, and update account profile (`PATCH /api/auth/profile`).
4. **Offline PWA & Study Coach**:
   - Install as an app via **Install App** button (`PWAInstallButton.tsx`) for cached offline access.
   - Ask questions anytime via **Study Coach** widget (`/api/study-coach/ask`, grounded local bilingual FAQ + optional self-configured LLM endpoint).

---

## Guardian Portal

- Accessible to authenticated `guardian`, `admin`, and `super_admin` users (`GET /api/guardian/overview`).
- Displays child academic progress percentages, attendance rate, exam average, fee status (`Paid` / `Due`), mentor feedback notes, and campus updates.
- Supports **Print Progress Report** (`window.print()`) for parent-teacher meetings.
