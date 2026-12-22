## Scope
Track operational, notification, payment receipt, code-quality and release tasks from the supplied audit.

## Verified on the current main branch
- [x] trial_bookings schema and numbered MySQL/SQLite migrations are present; API integration, persistent rate limiting and related tests are covered.
- [x] Live Class reminders run from the production server scheduler once per minute; reminders use ISO timestamps, render the schedule in Asia/Dhaka, and cover 30-minute / 10-minute windows.
- [x] Reminder delivery has database-backed deduplication, retry limits and leases; cancelled/rescheduled sessions are rechecked before email send.
- [x] In-app reminders target enrolled students, linked guardians and assigned teachers; tests cover duplicates, retry behavior, cancelled sessions and standalone booked classes.
- [x] Admin payment register exposes Print / Save PDF and HTML download for each transaction.
- [x] Student My Learning > Payments exposes the same receipt actions for the signed-in student's own payment transactions.
- [x] Receipt rendering distinguishes verified receipts from pending/rejected submission records and escapes user-controlled values; regression coverage merged in PR #766.
- [x] Per-card Light Sweep regression fix merged in PR #765; global runtime no longer overrides individual homepage card gradients/blur.
- [x] PR #766 receipt safety tests passed LMS CI and Native Android workspace checks.
- [x] PR #765 passed LMS CI and Native Android workspace checks; merge commit 1380cfc4 deployed to cPanel successfully.
- [x] Release workflow validates the self-contained cPanel ZIP, migration ordering and backup/rollback steps.

## Remaining work
- [ ] Split oversized Admin, backend and CSS modules incrementally without behavior changes; handle one isolated module per PR with regression tests.
- [ ] Run full CI (lint, tests, build, package checks and Android workspace checks) on each final implementation head.
- [ ] Verify production health and deployment result after each merged implementation PR.

## Safety
- No secrets or database dumps in Git.
- Do not deploy until the exact CI-verified commit has a verified backup and successful release checks.
