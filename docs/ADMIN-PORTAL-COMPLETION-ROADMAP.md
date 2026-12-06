# Admin & Portal Completion Roadmap

This roadmap extends the existing combined Admin Control Center. It is deliberately an audit-and-complete plan, not a request to create duplicate dashboards or a second Super Admin role.

## Existing foundations to preserve
- One combined Admin role and workspace in `AdminDashboardView.tsx`.
- Shared portal shell in `PortalWorkspaceShell.tsx` for Admin, Teacher, Student, Guardian and Branch Manager.
- Existing course/category, lesson, live-class, exam, assignment, attendance, payment, enrollment, coupon, user, branch, certificate, CMS, media-library and update/backup areas.
- Existing admin PIN gate, role checks, audit/activity records and update/backup workflows.
- Existing homepage, slider, navigation and landing-page builders. Extend these in place; do not add multiple homepage templates.

## Priority 1 — Complete existing CRUD end-to-end
For each existing module, verify list, detail, create, edit, validation, status change, archive/restore where applicable, delete confirmation, server authorization, audit log and mobile layout:
- Users and profiles / role assignment.
- Courses, categories, lessons and course media.
- Exams, question bank, question options and results.
- Assignments, submissions, grading and feedback.
- Live classes, batches, schedules and attendance.
- Enrollments, admission records and guardian reports.
- Payments, refunds/adjustments, invoices and coupons.
- Certificates and verification/revocation.
- Branches and teacher directory/profile records.
- Website CMS content, homepage sections, menu items, sliders and landing pages.

Do not show a control as complete merely because a row can be activated/deactivated. Persist edits through the API and verify them after reload.

## Priority 2 — Admin governance and safety
- Permission matrix for the existing roles; keep one Admin role and avoid a Super Admin split.
- Secure account recovery and email OTP flow, with rate limits, expiry, resend cooldown and audit trail.
- Session/device management, login history, suspicious-login notices and optional MFA.
- Confirm destructive actions, record who changed what, and provide safe rollback for supported changes.
- Validate upload MIME/type/size, storage paths, access permissions and orphan cleanup.
- Verify backup restore with integrity checks and a documented recovery test.

## Priority 3 — Operational control center
- Actionable overview: pending admissions, payments to verify, upcoming classes, ungraded submissions, exam activity and system alerts.
- Search/filter/export for high-volume tables; server-side pagination and date ranges.
- Notification center with read/unread state and actionable deep links.
- Finance reconciliation: transaction reference, payment provider, fees, refunds, invoice and enrollment linkage.
- System health: database connectivity, storage usage, queue/cron status, backup age and application version.

## Priority 4 — Website and design controls
- Finish the existing Menu Builder, Page Builder, Slider Builder and homepage section ordering rather than adding replacements.
- Admin controls for glass transparency, blur, border glow, motion intensity and mouse-follow lighting, with safe defaults and reduced-motion support.
- Media Library: upload, search, preview, reuse by URL, replace and delete with usage checks.
- Keep homepage sections dark/glass as requested; preserve the existing slider and all approved landing-page content.

## Priority 5 — Release quality
- Add/extend API integration tests for authorization and CRUD, plus unit tests for validation and finance calculations.
- Run lint/typecheck, production frontend/server builds, migration tests and the full test suite.
- Check all workflows and PR checks; resolve failures rather than merging around them.
- Verify desktop and mobile layouts, keyboard focus, reduced motion and readable contrast.
- No cPanel/live deployment until the user explicitly authorizes it and a verified release package is ready.

## Current change in this branch
- Added a shared translucent glass workspace layer to the existing portal shell.
- Applied it to Admin, Teacher, Student, Guardian and Branch Manager workspaces without changing their routes, navigation data or business logic.
- Added saved Admin controls for portal glass transparency, blur strength, glow intensity, hover-motion intensity and desktop pointer-follow lighting; the same settings are passed into all five role workspaces.
- The visual layer respects mobile/coarse-pointer behavior and reduced-motion settings.
- This remains a visual foundation; the CRUD/security/operations work above still requires module-by-module completion and verification.
