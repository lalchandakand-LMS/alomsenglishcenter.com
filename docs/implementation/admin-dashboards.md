## Scope
Admin dashboard and management requirements from the supplied audit. The current modules were inspected and verified gaps have been fixed in this branch.

## Acceptance checklist
- [x] Course dashboard: draft/trash counts, low-stock inventory, top courses and category donut chart.
- [x] Course dashboard now also reports low-enrolment published courses using server-side active-enrollment counts; drafts, trashed courses and store products are excluded. The threshold is five active enrollments.
- [x] Payments dashboard: server aggregates for pending amount/count, today's verified revenue, rejected count and gateway breakdown; dashboard supports approve/reject actions.
- [x] Marketing dashboard: campaign API, free-trial bookings, visitor analytics and active coupons; load failures now show an error with retry.
- [x] Admissions dashboard: server aggregates for approved/rejected/pending applications, conversion rate and active enrollments.
- [x] Attendance dashboard: server aggregates for today's rate and Present/Late/Absent/Excused counts, distinct courses represented in today's attendance plus active catalogue count, all-time totals and attendance mode breakdown.
- [x] Live-class dashboard: upcoming schedule (including paused future classes), today's active-class count and pending assignment grading; the Admin overview returns a larger upcoming schedule preview.
- [x] Employee dashboard: pending teacher verification is counted server-side across all submitted documents, not just the first 100 teachers; staff role breakdown and branch-manager totals remain.
- [x] Exactly one active Admin is enforced by transactional role-change checks; staff are separate employee accounts with explicit permissions.
- [x] Visitor Analytics was verified to have one dedicated menu entry and one rendered panel; no duplicate panel existed to remove. Sidebar badges use server summary totals or dedicated total-count endpoints, not bounded preview arrays.
- [x] Regression coverage: course low-enrolment inclusion/exclusion and counts, >100 pending teacher verification count, distinct attendance course count, and upcoming live-class ordering/empty filtering.
- [x] Empty/loading/error states: course low-enrolment empty state, pending payments/admissions/attendance/live-class empty states, employee loading/error/retry, and marketing loading/error/retry are present.

## Implementation notes
- Low-enrolment alert threshold: 5 active enrollments per published, non-trashed, non-store course.
- Attendance course count uses distinct `course_id`, with `course_title` fallback for legacy attendance rows.
- Pending teacher verification includes only teachers with status `pending` and a non-empty submitted document URL, matching the Admin review eligibility rule.
- Upcoming live-class list is sorted chronologically, includes paused future sessions, excludes past/invalid schedule rows, and is limited to five display items from the server preview.

## Safety
- Keep exactly one Admin account. Do not grant Admin role to employees.
- Staff permissions remain granular and job-scoped.
- Keep dashboard summaries server-aggregated; do not infer global totals from bounded preview arrays.
- Preserve the existing glass/neon/orange dashboard design and avoid rebuilding completed modules.
