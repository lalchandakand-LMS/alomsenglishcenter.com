# Admin dashboards, KPI and employee permissions

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Audit the seven Admin work dashboards plus main dashboard and Visitors & Analytics against the current main branch.
- Verify every KPI uses real API data and truthful unavailable/error states.
- Test single-Admin invariant and granular employee permissions; job title must never grant access.
- Keep employee APIs least-privilege and branch/resource scoped; Admin-only operations remain Admin-only.
- Add bilingual, mobile and regression tests for confirmed gaps.

## Acceptance
- No duplicate dashboards, roles, settings stores or business tables.
- Permission-denial and cross-branch tests pass.
- All dashboard CRUD actions are backed by authorized APIs.
- Full CI passes before merge/deploy.