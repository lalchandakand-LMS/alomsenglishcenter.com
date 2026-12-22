## Scope
This workstream tracks backend/database/security items from the supplied audit. Existing behavior is preserved unless a verified defect requires a focused change.

## Acceptance checklist
- [x] MySQL collation portability reviewed in the course/user option route modules; no SQLite-only `COLLATE NOCASE` clause remains in those inspected modules. Dedicated regression coverage remains part of the final test-gap review.
- [x] Attendance edits update the attendance record and `attendance_dedup_keys` atomically in a transaction (existing implementation verified). Dedicated failure/rollback regression coverage remains to be reviewed.
- [x] Attendance operations beyond 300: branch attendance options use bounded pagination and total counts; PR #764 adds full-range Teacher Overview daily aggregates while retaining the bounded recent-detail feed.
- [x] Global JSON error handling is installed in the Express app. API error-path regression coverage remains to be reviewed.
- [x] Trial/Study Coach rate limits and external API timeout handling are present. Regression coverage remains to be reviewed.
- [x] CSP security headers are configured. Asset/media/integration compatibility still needs a targeted verification pass.
- [x] Migration ledger contains 35 numbered migrations per database client; migration tests assert idempotence and the 35-migration count. Migration 021 is an explicit reserved slot.
- [x] Release packaging now preflights Python 3.8+, checks required runtime dependencies including `tsx` and platform esbuild, and validates the resulting ZIP entries. CI run #50993319932 passed the package and ZIP validation steps.
- [ ] Add/adjust automated regression tests for the remaining error, transaction rollback, rate-limit/timeout, CSP compatibility, and collation portability cases where existing coverage is insufficient.
- [ ] Complete deployment verification for the final backend audit changes, including backup/rollback checks.

## Verified implementation already on main
- PR #764 adds full-range Teacher Overview daily attendance aggregates while retaining a bounded recent detail feed. Its CI, Android workspace checks, main-branch CI, and cPanel deployment workflow passed.
- Attendance option endpoints paginate student selection rather than silently truncating the student roster.
- The global error handler, CSP, persistent rate limiting, and timeout handling predate this tracking pass; avoid unnecessary rewrites.

## Safety
- Preserve the current React/Vite/Express architecture; this project is not Laravel.
- Do not merge or deploy this audit workstream until remaining regression gaps are closed and the production backup/rollback checks pass.
