# Admin Functional Audit — 16 December 2026

## Scope and safety

Reviewed the existing combined Admin Control Center, Admin API routes, media endpoints, payment receipt views, and the repository's integration/unit test inventory. This is a source-and-test audit against the current `main` branch; it is not a claim that every workflow has been exercised in a live cPanel/MySQL session. No production database, real payment, user account, or backup was modified.

Preserve the single Admin role, existing Admin PIN gate, existing portal shell, and current homepage/CMS builders. Do not create a second Super Admin dashboard or duplicate CMS systems.

## Confirmed implementation present in source

| Area | Evidence reviewed | Audit status |
|---|---|---|
| Admin access | `adminRouter.use(requireRole('admin'))`; PIN verification and `requireAdminPin` protect Admin endpoints | Source verified; integration coverage exists |
| Admin overview | Database-backed overview, 7d/30d/3m/12m trends, verified-only revenue, visitor analytics and activity records | Source verified; range/revenue regression coverage added; needs live-data comparison |
| Courses and categories | Course CRUD/archive, category editing through persisted site settings, course builder | Source verified; course CRUD regression test exists |
| Lessons, exams, assignments | Admin lesson, exam/question and assignment APIs and dashboard actions | Source verified; exam/question integration coverage exists |
| Live classes and batches | Live-class controls, batch create/update/delete and classroom monitor | Source verified; batch CRUD integration test exists |
| Attendance | Admin attendance API and dashboard actions | Source verified; role and duplicate-protection tests exist |
| Payments and finance | Payment verification/rejection, enrollment synchronization, CSV export, receipt print/download | Source verified; payment verification/reversal tests exist |
| Student receipts | Student Panel contains receipt Print and Download actions | Source verified; must still verify on mobile browsers |
| Users and sessions | User create/role/status changes, session listing and revocation | Source verified; session revocation tests exist |
| Branches and guardians | Branch CMS persistence, branch-manager records, guardian reports | Source verified; branch/guardian integration tests exist |
| Certificates | Edit, revoke and restore endpoints | Source verified; certificate regression test exists |
| CMS and slider | Shared homepage/page builder settings, slider configuration and SEO settings | Source verified; shared CMS integration test exists |
| Media Library | Upload, MIME/signature validation, metadata edit, replace, usage guard and delete | Source verified; media safety tests exist |
| App/settings | App access, maintenance mode, branding, custom Admin entry and security settings | Source verified; settings persistence tests exist |
| Backup/update center | Backup, restore, package verification/apply and rollback API surface | Source verified; full production restore not exercised |
| Responsive UI | Shared portal shell and mobile-specific styles exist | Code reviewed only; device/browser testing remains |

## Defects fixed in this audit branch

1. **Receipt amount wording:** pending and rejected transactions were labelled “Amount paid”. Receipts now say “Amount submitted” until the payment is verified; verified transactions retain “Amount paid”.
2. **Receipt download reliability:** object URLs were revoked immediately after triggering a download. Revocation is now delayed briefly so mobile browsers can consume the download.
3. Added a unit regression test for receipt status wording and HTML escaping of untrusted transaction/student fields.

## Existing automated test coverage found

The integration suite contains focused cases for Admin PIN/single-Admin enforcement, payment verification and reversal, course CRUD/archive, batch CRUD, branch CMS synchronization, certificate edit/revoke, media upload and reference-safe deletion, admission review, guardian/branch-manager isolation, session revocation, analytics summary counts, and shared CMS settings. This audit branch additionally tests every Admin analytics trend range, empty buckets, Admin PIN enforcement, and exclusion of pending/rejected payments from verified revenue.

The repository CI workflow runs TypeScript checks, the Node test suite, production builds, and release ZIP validation. The audit branch must pass that workflow before merge.


## Existing open analytics change

The current `main` branch already contains the database-backed Admin analytics trend panel and verified-payment revenue series. The older PR #342 is still open against an earlier base and has a merge-blocker note about stale overlapping files and chart scale semantics. Do not merge that branch as-is; the current implementation was clarified to state that each line is independently normalized, and the new API regression test covers all four ranges and verified-only totals.

## Known functional gaps identified in source review

These are not represented as completed features in the current Admin UI/API and need separate implementation decisions:

- **Finance refunds/adjustments:** the current payment workflow supports verify/reject, verification notes, reporting and receipts; no refund or adjustment endpoint/action was found.
- **Granular permissions:** the Users tab supports role assignment and account status/branch updates, but no per-module permission matrix was found. Keep the single Admin role as requested.
- **Admin MFA:** the Admin PIN gate exists, while email OTP/recovery is present in account flows; a separate Admin MFA enrollment/challenge flow was not found.
- **Large-table pagination:** Admin search/filter controls exist, but a consistent server-side pagination contract for high-volume Admin tables was not found.
- **Operational health depth:** the dashboard reports application/database health and latest backup status; storage capacity and queue/cron health metrics were not found.
- **Notification actions:** read/unread handling is present; actionable notification deep-link coverage was not established in this audit.

## Remaining validation gates

These checks require a running authenticated browser session or a controlled staging environment and must not be simulated by writing to production:

- Exercise every Admin navigation item at desktop and mobile widths; test keyboard focus, forms, empty states, filters, pagination/search and error/retry states.
- Verify every create/edit/status/archive/restore/delete action persists after reload and records the correct actor in the activity log.
- Compare Admin overview counts and payment totals with database rows; verify pending, verified and rejected transaction reconciliation.
- Test payment receipt print and file download on Android Chrome and desktop browsers for pending, verified and rejected transactions.
- Perform a backup restore drill against a disposable copy of the database and uploads; never test restore against the live site.
- Verify upload limits, file-type validation, missing-file handling and used-media deletion protection on the deployed storage path.
- Confirm maintenance mode behavior for public visitors and Admin access, plus custom Admin URL changes after reload.
- Test actual configured payment/email providers and external LiveKit connectivity; source code alone cannot prove third-party credentials or service availability.
- Confirm the latest release package and cPanel health check before any production deployment.

## Release decision

**Not certified for production release by this source audit alone.** Merge only after CI passes and the remaining staging/browser checks are completed. Do not run a production deployment or destructive database operation as part of this audit.
