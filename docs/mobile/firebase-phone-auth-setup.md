# Firebase Phone Authentication setup (Android-first)

This project currently uses the existing AEC Express authentication API and email OTP. Firebase Phone Authentication is **not enabled** and must not be presented as available until the steps below are completed and verified.

## Security and architecture decisions

- Keep AEC as the system of record for student profiles, roles, enrollments, payments and sessions.
- Use Firebase Phone Authentication only to prove control of a phone number. Do not create a second student/LMS database in Firebase.
- The mobile app obtains a Firebase Phone Auth credential and Firebase ID token. The AEC server must verify that ID token using the Firebase Admin SDK (or Google's supported Secure Token verification), check the token's Firebase project audience/issuer, and then link the verified E.164 phone number to the existing AEC user under an authenticated, rate-limited flow.
- Never accept a phone number or `phone_verified=true` value from the app as proof of verification.
- Never put Firebase service-account private keys or Admin SDK credentials in the mobile app, Git repository, Expo public environment variables, or chat.
- Keep Email OTP available as the fallback until phone verification has passed end-to-end tests.
- Admin controls may expose the provider only as unavailable/disabled until server-side configuration and a successful verification health check are present. A CMS toggle alone must never activate delivery.

## Required Firebase Console setup

1. Create or select a Firebase project owned by Alom's English Center.
2. Register the Android application with package name `com.alomsenglishcenter.student`.
3. Enable **Authentication → Sign-in method → Phone**.
4. Add the production app's SHA-1 and SHA-256 signing certificate fingerprints (both EAS development/preview and production fingerprints where applicable).
5. Configure authorized SMS regions to the minimum required regions (Bangladesh only if that is the intended launch region).
6. Configure Firebase billing before enabling production SMS. Phone verification SMS is billed by destination and is not a permanently free production channel. Use Firebase fictional/test phone numbers for development instead of repeatedly sending real SMS.
7. Keep the project ID and Android app registration details in the project setup records. Store all server credentials in the hosting provider's environment/secrets manager.

## Required implementation before enabling

- Add and configure the native Firebase Auth SDK through an Expo config plugin and rebuild the native development client; Expo Go is not a valid verification target for this native flow.
- Add a server endpoint that verifies Firebase ID tokens against the configured project, maps the verified E.164 number to an AEC account, and issues the normal AEC session cookie/token.
- Add phone-number uniqueness checks and a safe account-linking policy. Never silently merge two existing accounts based only on matching display names or unverified email.
- Add persistent rate limits for SMS start, resend, verification and account-link attempts; return generic responses that do not disclose whether a phone number has an account.
- Record provider outcome and audit events without logging OTPs, ID tokens, access tokens, or private credentials.
- Add tests for invalid/wrong-project/expired tokens, reused tokens, duplicate phone numbers, rate limits, account-link conflicts and provider-disabled behavior.
- Verify the flow on a physical Android device and on a production-signed build before enabling the Admin switch.

## Environment configuration (server-side only)

The eventual implementation will require a Firebase project identifier and a securely provisioned server verification credential. Exact variable names and secret format must be documented alongside the implementation after the chosen Firebase Admin SDK integration is added. Do not add placeholder credentials or commit a service-account JSON file.

## Current state

- AEC Email OTP: enabled by default and controlled by the existing Native Admin Apps Settings.
- SMS: hard-disabled server-side; no SMS is sent.
- Firebase Phone Auth: setup and implementation pending project registration, native SDK integration, server token verification, and device testing.
- No Firebase project credentials are currently assumed to exist.
