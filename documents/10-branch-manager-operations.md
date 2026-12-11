# 10 — Branch Manager Operations Manual

The **Branch Manager Panel** (`BranchManagerPanelView.tsx`) coordinates physical campus operations across Uttara, Panthapath, Mirpur-10, Chattogram, Sylhet, and newly configured branches.

> **বাংলা নির্দেশিকা:** ব্রাঞ্চ ম্যানেজার প্যানেল থেকে অফলাইন ক্যাম্পাসের উপস্থিতি, ক্যাশ ভর্তি (Branch Cash Admission) এবং ব্রাঞ্চের নোটিশ সরাসরি পরিচালনা করা যায়।

---

## Access & Permissions

- Requires `branch_manager`, `admin`, or `super_admin` role (`GET /api/branch/overview`).
- Branch Managers are assigned to specific campuses via **Admin → Branches & Guardian Reports**.

---

## Daily Campus Workflows

1. **Overview Metrics**:
   - Track branch attendance records, cash admission receipts, active campuses, and branch notices.
2. **Offline Attendance Recording (`POST /api/branch/attendance`)**:
   - Record student name, optional email, campus, batch/course title, session date, mode (`offline` or `online`), and status (`present`, `late`, `absent`).
   - Records sync immediately to the student's **My Learning** attendance ledger and Admin overview.
3. **Offline Cash Admission (`POST /api/branch/cash-admission`)**:
   - Enroll walk-in students on the spot using a Branch Cash receipt (`BC-XXXXXX`).
   - Grants active enrollment and creates a verified payment transaction record in one atomic database transaction.
4. **Campus Notices (`POST /api/branch/notices`)**:
   - Publish bilingual branch notices that appear automatically on the storefront Notice Board (`HomeShowcaseSections.tsx`), filtered automatically if a campus is marked suspended.
