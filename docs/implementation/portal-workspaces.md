## Scope
This draft tracks portal gaps from the supplied audit. Existing portal APIs and UI will be inspected before changing anything; already-working features will not be rebuilt.

## Acceptance checklist
- [ ] Verify Guardian workspace consumes attendance, payment/receipt, live-class, routine and notice data with correct pagination and linked-student authorization.
- [ ] Complete missing guardian attendance/payment history and receipt visibility only where the UI is incomplete.
- [ ] Verify Teacher roster/course/student selection, bulk attendance, edit/delete, filters and CSV export.
- [ ] Verify Branch Manager batch/room/teacher schedule, bulk attendance, edit/delete and CSV export.
- [ ] Complete employee PortalWorkspaceShell and attendance student/course selection where still absent.
- [ ] Complete Student attendance percentage/KPI and filtering.
- [ ] Preserve role-based portal visibility for Student, Teacher, Guardian and Branch Manager.
- [ ] Add API/UI regression tests and verify authorization boundaries.

## Safety
- Do not create extra Admin accounts. Staff roles remain staff accounts with granular permissions.
- Avoid duplicating existing combined workspace APIs.
