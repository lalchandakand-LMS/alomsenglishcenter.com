## Scope
Portal gaps from the supplied audit were checked against the current implementation. The reported missing screens and APIs are already implemented on `main`; this workstream records verification and regression coverage rather than rebuilding existing workspaces.

## Acceptance checklist
- [x] Guardian workspace consumes paginated attendance and payment history plus linked-student live classes, routines and notices through `/api/guardian/workspace`; guardian authorization scopes every requested student to linked guardian reports.
- [x] Guardian UI renders attendance history and pagination, payment receipts with print/PDF and download actions, upcoming live classes, weekly routines and branch notices.
- [x] Teacher attendance provides paginated searchable enrolled-student/course roster selection, single and bulk attendance, edit/delete, status/mode/date filters, and CSV export.
- [x] Branch Manager attendance provides paginated roster selection, single and bulk attendance, edit/delete, search/status/mode/date filters, and CSV export across all filtered pages.
- [x] Branch Manager schedule/resources include live-class schedule, weekly routines, batches and rooms; API tests enforce branch, teacher and batch ownership.
- [x] Employee workspace uses `PortalWorkspaceShell`; attendance entry uses searchable, paginated eligible student selection and course selection rather than manually typed email/course names.
- [x] Student My Learning attendance computes attendance-rate KPI (excluding excused records from the denominator), study streak, and status/mode/date filters.
- [x] Role-based portal routing and data isolation are covered by API integration tests; Guardian workspace, Guardian row-level isolation, Branch Manager branch isolation, employee roster authorization, and weekly-routine visibility have explicit regression coverage.
- [x] Status badges distinguish present (emerald), late (amber), absent (rose), and excused (sky/neutral) states in the relevant attendance workspaces.

## Evidence reviewed
- `tests/api.integration.test.ts`: Guardian workspace data, linked-student isolation, branch attendance scope, employee attendance option authorization, weekly routine visibility and notification isolation.
- `tests/attendanceCsv.test.ts`, `tests/attendanceMetrics.test.ts`, and `tests/teacherAttendanceSummary.test.ts`: CSV, attendance metrics and full-range daily teacher summaries.
- `src/components/GuardianPanelView.tsx`, `TeacherPanelView.tsx`, `BranchManagerPanelView.tsx`, `EmployeePortalView.tsx`, and `MyLearningView.tsx`: portal UI workflows and role-specific shells.

## Safety
- Do not create extra Admin accounts. Staff roles remain staff accounts with granular permissions.
- Keep the combined portal APIs and role-scoped data access; do not duplicate existing workspaces.
- No portal redesign or behavior rewrite is needed for the reported audit gaps because the audited functionality is already present on `main`.
