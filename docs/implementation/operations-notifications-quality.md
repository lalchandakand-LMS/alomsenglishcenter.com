## Scope
This draft tracks remaining operational, notification, code-quality and release tasks from the supplied audit.

## Acceptance checklist
- [ ] Verify trial_bookings schema, migrations, indexes and API integration.
- [ ] Complete Live Class reminders/auto-notifications with duplicate prevention and timezone-safe scheduling.
- [ ] Verify student payment receipts can be printed/downloaded by Admin and viewed by the Student.
- [ ] Split oversized Admin, backend and CSS modules incrementally without behavior changes.
- [ ] Verify production release ZIP checks, migration ordering, backup encryption/retention and rollback.
- [ ] Run full CI (lint, tests, build, package checks and Android workspace checks where applicable).
- [ ] Verify production health endpoint and deployment result after each merged implementation PR.

## Safety
- No secrets or database dumps in Git.
- Do not deploy until the exact CI-verified commit has a verified backup and successful release checks.
