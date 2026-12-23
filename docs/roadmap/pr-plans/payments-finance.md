# Payment gateway and finance production acceptance

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Audit the existing Payment Management workflow and avoid a duplicate payment settings panel.
- Verify bKash, Nagad and SSLCommerz provider requirements and server-side transaction verification.
- Verify payment success/failure callbacks, idempotency, refund and commission reversal behavior.
- Review finance reports and HR/payroll/leave workflows for genuine missing functionality.

## Acceptance
- No payment marked paid from a client-only callback.
- Provider credentials remain server-side and are never committed.
- Sandbox tests, webhook signature tests and reconciliation tests pass.
- Production enablement requires merchant credentials and verified provider onboarding.