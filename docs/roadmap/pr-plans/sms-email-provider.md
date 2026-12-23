# SMS and email campaign provider integration

Tracking plan only; campaign draft UI already exists in the merged release.

## Remaining scope
- Select and authorize a Bangladesh SMS gateway and configure approved Sender ID ALOMS ENGLISH.
- Implement server-only SMS provider adapter and secret handling/rotation.
- Complete recipient resolution, consent/opt-out, rate limits, queueing, retries and delivery callbacks.
- Complete email provider delivery integration, test-send, scheduling and delivery/failure reporting.

## Acceptance
- Draft creation remains separate from sending.
- No real campaign transmission until provider credentials, Sender ID approval and consent rules are verified.
- Secrets are redacted; opt-out is enforced; audit and delivery tests pass.