# Student, teacher, guardian and live-class regression audit

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Regression-test Student, Teacher Studio, Branch Manager and Guardian workflows.
- Verify student payment print/download and certificate verification privacy.
- Verify camera/microphone permission UX and the selected live-class provider integration.
- Audit SCORM runtime/API, attendance XP and Admin XP rules against current implementation.
- Test guardian/student privacy, branch isolation and role boundaries.

## Acceptance
- No fake provider connection or unsupported concurrency claim.
- All cross-role and cross-branch access tests pass.
- Live-class device tests documented; CI passes.