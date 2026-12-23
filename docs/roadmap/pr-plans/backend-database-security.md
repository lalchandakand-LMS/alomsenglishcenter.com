# Backend, database and security hardening

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Audit MySQL/SQLite query compatibility and remove any remaining dialect-specific runtime errors (including the previously reported NOCASE ordering issue if still present).
- Verify migrations, foreign keys, indexes, transaction behavior and production-safe backup/restore.
- Harden least-privilege database credentials, request origin/CSRF controls and session revocation where compatible with the current auth model.
- Review dependency advisories and update safely without breaking PWA/offline builds.
- Add regression tests for each confirmed defect.

## Acceptance
- No production DB engine switch or destructive migration.
- Lint, full tests, production build and cPanel ZIP validation pass.
- Disposable database migration/backup/restore rehearsal documented.
- No deployment until checks and rollback gates pass.