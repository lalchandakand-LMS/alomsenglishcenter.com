# Final production QA, deployment gates and Android app readiness

Tracking/acceptance plan only; no implementation in this PR.

## Scope
- Complete cross-browser and physical mobile visual QA for the website.
- Verify Admin PIN/2FA, session controls, security headers and privacy/legal pages.
- Verify exact-main CI, production backup, release artifact, rollback and live health check.
- After website acceptance, audit Android branding, splash, authentication, live class and Admin-controlled maintenance settings.
- Prepare Play Store release and iOS project structure only after website acceptance.

## Acceptance
- No incomplete work is deployed.
- Production deployment is tied to the exact reviewed merge commit and successful backup/health gates.
- Android build/typecheck/device tests pass before store submission.