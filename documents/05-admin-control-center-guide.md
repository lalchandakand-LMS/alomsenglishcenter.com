# 05 — Admin Control Center Manual

The **Admin Control Center** (`AdminDashboardView.tsx`) provides centralized governance over courses, payments, enrollments, users, campuses, website content, carousel slides, theme colors, certificates, and platform updates.

> **বাংলা নির্দেশিকা:** অ্যাডমিন প্যানেলে প্রবেশ করতে `/admin-secret` লিংকে গিয়ে Super Admin ইমেইল/পাসওয়ার্ড দিয়ে লগইন করে আপনার ৬–১২ ডিজিটের **Security PIN** দিয়ে আনলক করুন।

---

## Unlocking the Admin Console

1. Sign in with an `admin` or `super_admin` account.
2. Navigate to **Admin Console** (via Portals menu, `/admin-secret`, or `Ctrl+Shift+A`).
3. Enter your **Admin Security PIN** (verified via `POST /api/admin/verify-pin`, valid for 8 hours).

---

## Module Overview

1. **Overview & Revenue Analytics**:
   - Real-time KPIs: Revenue (BDT), Active Learners, Course Completion Rate, Pending Payments, Active Campuses, Enrolled Count.
   - Category revenue breakdown progress bars and recent activity logs.
2. **Courses & Trash Recovery**:
   - Create/edit courses (EN + BN titles, track, level, BDT fee, custom thumbnail).
   - Toggle Publish/Draft, Move to Soft Trash, Restore from Trash, or Permanently Delete.
3. **Payments Verification**:
   - Inspect bKash, Nagad, Rocket, Upay, SSLCommerz, Bank, and Branch Cash transactions.
   - **Verify & Activate**: Marks transaction `verified` and unlocks the student's `enrollments.status = 'active'` inside an atomic DB transaction.
   - **Reject**: Marks transaction `rejected` and suspends linked pending enrollment.
4. **Enrollments & Manual Grants**:
   - Grant manual course access to any user (e.g., scholarship/offline cash students) or suspend/reactivate enrollments.
5. **Coupons**:
   - Create percentage discount codes (e.g., `ALOM20`, `EID25`) with expiry labels and toggle active state.
6. **Users & RBAC**:
   - Promote/demote roles (`student`, `teacher`, `branch_manager`, `guardian`, `admin`, `super_admin`) and activate/suspend user accounts.
7. **Branches & Guardian Reports**:
   - Add/deactivate campus branch manager profiles and publish student guardian progress reports.
8. **Certificates & Audit Trail**:
   - Verify or revoke issued `AEC-YYYY-XXXX` certificates and inspect chronological audit events.
9. **Website CMS (`AdminWebsiteCmsTab`)**:
   - Toggle Homepage Section Visibility (`branches`, `catalog`, `online`, `offline`, `resources`, `teachers`, `stats`, `testimonials`, `notices`, `admission`, `footer`).
   - Manage Homepage Carousel, Hero Headlines, Campuses, Notices, Course Categories, Faculty Mentors, Testimonials, FAQs, **Site Logo & Favicon/OG Share Card** (`SEO, Pixels & Security`), and Color Studio presets.
   - **Drag & Drop Reordering**: Drag cards by their grip handle (`⋮⋮`) to reorder Carousel slides, Course Categories, Faculty Mentors, and Student Testimonials, and drag-and-drop image files directly onto any uploader.
10. **Platform Updates & Backups (`AdminUpdateCenterTab`)**:
    - Create/download/restore full DB snapshots, verify HMAC release manifests, apply updates with automatic failure rollback, roll back releases, and **Download Source ZIP** (`aloms-english-center-lms.zip`) for clean GitHub/cPanel packaging.
11. **Admin Profile & Avatar**:
    - Click your profile chip in the top-right portal header anytime to drag-and-drop or upload a new profile picture (`avatarUrl`), update your display name/phone, or change your password.
