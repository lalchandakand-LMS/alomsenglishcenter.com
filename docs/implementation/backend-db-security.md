## Scope
This draft tracks the backend/database/security items from the supplied audit. It is intentionally a workstream PR; implementation and verification will be added here task by task.

## Acceptance checklist
- [ ] Fix MySQL collation portability in course/user option APIs and add regression coverage.
- [ ] Verify attendance edit updates attendance records and attendance_dedup_keys atomically in one transaction.
- [ ] Support attendance operations beyond 300 students/enrollments with safe pagination or equivalent.
- [ ] Verify global JSON error handling for API failures and malformed requests.
- [ ] Verify Trial/Study Coach rate limits and external API timeouts with tests.
- [ ] Verify CSP headers against the app's actual asset, media, and integration needs.
- [ ] Validate production ZIP dependency checks (including tsx/Python tooling) and migration numbering.
- [ ] Add/adjust automated tests for every corrected behavior.
- [ ] Run lint, test, production build, release ZIP validation and deployment checks.

## Safety
- Preserve the current React/Vite/Express architecture; this project is not Laravel.
- No production change until CI and backup/rollback checks pass.
