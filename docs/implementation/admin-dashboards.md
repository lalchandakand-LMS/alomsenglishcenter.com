## Scope
Admin dashboard and management requirements from the supplied audit. Existing modules have been inspected; only verified gaps are being changed.

## Verified as already implemented on main
- [x] Course dashboard: draft/trash counts, low-stock inventory, top courses and category donut chart.
- [x] Payments dashboard: server aggregates for pending amount/count, today's verified revenue, rejected count and gateway breakdown; dashboard supports approve/reject actions.
- [x] Marketing dashboard: campaign API, free-trial bookings, visitor analytics and active coupons.
- [x] Admissions dashboard: server aggregates for approved/rejected/pending applications, conversion rate and active enrollments.
- [x] Attendance dashboard: server aggregates for today's rate and Present/Late/Absent/Excused counts, plus all-time totals and attendance mode breakdown.
- [x] Live-class dashboard: pending assignment grading and today's live-class server count.
- [x] Exactly one active Admin is enforced by transactional role-change checks; staff are separate employee accounts with explicit permissions.
- [x] Employee dashboard includes staff role breakdown and branch-manager totals.

## Verified gaps being fixed
- [ ] Add a low-enrolment alert/count to Course Dashboard, using accurate server-side course enrollment counts.
- [ ] Add an accurate distinct course count to Attendance Dashboard for courses with records today.
- [ ] Show upcoming live classes (not only today's limited preview) in Live Classes Dashboard.
- [ ] Make pending teacher-verification count accurate beyond the first 100 teachers.
- [ ] Add regression coverage for new aggregates, empty datasets and role/permission boundaries.
- [ ] Remove any confirmed duplicate Visitor Analytics or sidebar badge rendering only if a true duplicate is demonstrated; current source shows one dedicated Visitor Analytics panel and one menu entry.

## Safety
- Keep exactly one Admin account. Do not grant Admin role to employees.
- Staff permissions remain granular and job-scoped.
- Keep dashboard summaries server-aggregated; do not infer global totals from bounded preview arrays.
- Preserve the existing glass/neon/orange dashboard design and avoid rebuilding completed modules.
