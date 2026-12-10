# Native Mobile App Integration Contract

Status: integration contract and implementation tracker for the Android-first Expo app in `apps/mobile/` (tracked in PR #206). This document is deliberately additive: it does not change the live website, database, authentication, or existing student records.

## Existing platform confirmed from source

The current website is an independent React 19 + TypeScript + Vite frontend with an Express/TypeScript API and SQLite/MySQL adapter. It is not a Laravel application. The mobile client must consume this existing platform rather than create a second LMS.

The Express app mounts these existing API routers:
- `/api/auth`
- `/api` (catalog)
- `/api` (learning)
- `/api` (exams)
- `/api` (student/teacher/guardian/branch portals)
- `/api/media`
- `/api/admin`
- `/api/study-coach`

Base URL for production: `https://alomsenglishcenter.com`.

## Verified mobile-relevant API surface

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Email/password login; returns `{ token, user }`; also sets the website's HTTP-only session cookie |
| POST | `/api/auth/register` | Public | Student registration; starts email verification |
| POST | `/api/auth/verify-email` | Public | Verifies the email; returns `{ verified, token, user }` |
| POST | `/api/auth/resend-verification` | Public | Resends email verification |
| GET | `/api/auth/session` | Optional | Returns authenticated state and user profile |
| GET | `/api/auth/me` | Required | Returns current user profile |
| POST | `/api/auth/logout` | Required | Revokes the user's existing sessions by incrementing session version |
| GET | `/api/bootstrap` | Optional | Existing catalog/site bootstrap: published courses, live classes, batches, lesson summaries and settings; student response is enrollment-aware |
| GET | `/api/courses/:courseId/lessons` | Route-level access checks | Course lesson data |
| POST | `/api/checkout/quote` | Public | Server-calculated checkout quote |
| POST | `/api/checkout/submit` | Required | Existing server-authoritative enrollment/payment submission |
| POST | `/api/learning/complete-lesson` | Required | Records lesson completion |
| POST | `/api/learning/quiz-score` | Required | Records quiz score |
| POST | `/api/attendance/online` | Required | **Unavailable to the learner app** — the current handler intentionally returns HTTP 403; attendance must be recorded by an authorized teacher or Admin after the session. The native client must not call this endpoint to record attendance. |
| GET | `/api/certificates/verify/:certId` | Public | Certificate verification |

The API route list above is taken from the current source tree; exact request/response fields for each learning operation must be checked against the handler before implementing each screen.

## Authentication rules for a native client

1. Send the returned session token as `Authorization: Bearer <token>`. The existing middleware explicitly accepts Bearer tokens as well as the website cookie.
2. Store the token only in platform secure storage (Expo SecureStore / Android Keystore; iOS Keychain later). Never use AsyncStorage, plain files, URL parameters, logs, or analytics for session tokens.
3. On app launch, validate the saved token with the existing authenticated user endpoint. Clear the token only when the server explicitly rejects it with HTTP 401/403 (or the user is no longer an allowed app role). A network failure, timeout, or temporary 5xx must preserve the SecureStore token and show a recoverable connection error; retry after connectivity returns.
4. On sign-out, call `POST /api/auth/logout` with the Bearer token, then clear secure storage even if the request fails.
5. Existing signed tokens have a seven-day lifetime and are invalidated using the user's session version. There is no refresh-token endpoint in the inspected auth router; do not invent one or silently extend sessions.
6. Respect registration email verification. Do not treat a newly registered, unverified account as signed in.
7. Never embed server secrets, database credentials, admin PINs, or payment gateway secrets in the mobile bundle.

## Integration boundaries

- Reuse the existing users, courses, lessons, enrollments, payments, live classes and progress records through the current API.
- Do not create a parallel mobile-only user database or duplicate course catalog.
- Keep learner and staff/admin screens separated by server role checks. Admin-only endpoints must never be called from learner flows; native staff controls must retain the existing Admin PIN and role authorization.
- Use the existing server-calculated checkout quote and submission flow. The client must never calculate or submit authoritative prices.
- Payment gateway selection, bKash/Nagad transaction instructions, and pending verification must match the current website behavior. Do not claim automatic gateway verification unless the existing server supports it.
- Push notifications require a separately designed device-token registration endpoint and consent/privacy handling; none was confirmed in the inspected route inventory. Do not send device tokens to arbitrary existing endpoints.
- Chat, maps, and booking features are not yet confirmed as supported API capabilities. Treat them as later integrations, not fake/placeholder live features.
- Live-class meeting links must be shown only when the current API's access rules permit them.

## Current implementation snapshot (source-reviewed 2026-12-08)

The Expo workspace already exists at `apps/mobile/`; Phase 1 is no longer a future setup task. Its current package uses Expo SDK 54, React Native 0.81, React 19 and TypeScript. Android package and iOS bundle identifiers are both `com.alomsenglishcenter.student`; the app scheme is `aecstudent`.

Implemented in the current mobile PR (not yet merged or released):
- Student, Teacher and Admin authentication using the existing API; role-based learner and Staff Studio navigation.
- Optional mobile number capture during registration is contact data only. Email/password and email OTP remain the enabled authentication path; phone sign-in is deliberately disabled until a real phone-ownership verification flow is configured and tested. Google/Facebook/Apple sign-in also remains pending owner-controlled OAuth configuration and server-side token verification.
- SecureStore-backed bearer-token persistence, email registration/verification, session restoration and server-side logout.
- CMS-driven login/home content, AEC logo and teacher imagery, orange-first Orange / Cream / White / Charcoal styling, course and lesson discovery, lesson notes/video handoff, lesson completion and server-graded quizzes.
- Checkout quote/submission using the existing server-calculated price and payment settings; paid enrollments remain pending verification.
- Exam listing/attempt flow with server-side grading.
- Student QR ID card display and printable/shareable PDF, plus Admin ID-card register.
- Staff Studio for existing course/batch/class workflows, with native AEC WebRTC classroom support under active validation.
- Admin PIN-gated native staff controls for overview, payment/admission/enrollment review, student and teacher management, course/batch workflows, attendance correction, ID-card register, coupon/branch/guardian/certificate management, Book Store inventory and Admin activity log.
- Native Admin CMS controls for existing slider and slide layers, homepage visibility/order/copy, landing-page copy/SEO, navigation, teacher profiles, notices, testimonials/FAQ, categories/levels, campuses, payment methods, social links, sunrise/star and loading-screen settings, Media Library Gallery uploads and safe media deletion.
- Native Admin Branch/Campus CMS now includes the homepage branch-card image URL field, reusing the website's existing Media Library `/uploads/...` assets or HTTPS images.
- A separate expandable **Apps Settings** area manages app name, Bangla/English taglines, in-app logo, primary/accent colors, loading-screen branding, and the launcher-icon source. These values live under the existing `appSettings` namespace in the existing site-settings record; Website Logo/SEO settings remain separate. `launcherIconUrl` is applied to the compiled Android asset during a later native build, not changed dynamically at runtime.

Important limits:
- The mobile PR is still open/draft. None of these features should be described as merged, production-released or physically device-tested.
- The native classroom is a peer-to-peer WebRTC implementation with signaling through the existing API; it is not an SFU/TURN-backed guarantee. Keep class size conservative and do not advertise production readiness until NAT/network, device and capacity testing passes.
- Admin functionality is broader but still not full parity with the website Admin Panel. Remaining review includes any web-only content modules or settings not yet represented in native CMS, plus complete CI/device verification.
- The attendance correction UI uses the existing Admin PIN-protected `PATCH /api/admin/attendance/:attendanceId` route. Learner self-attendance remains prohibited by `POST /api/attendance/online`.
- The PR #206 source has previously passed LMS CI and the Native Android workspace checks (TypeScript typecheck and Android JavaScript bundle export). These checks do not replace a fresh CI run after subsequent branch changes, a native APK installation, or physical-device QA. The app PR remains Draft and unmerged; do not describe the app as production-released.

## Android-first delivery sequence

### Phase 1 — safe foundation (source implemented; revalidation pending after latest branch changes)
- Maintain the existing isolated Expo React Native workspace; do not recreate it or change the website deployment pipeline.
- Continue hardening the typed API client, secure session lifecycle, API error handling and expiry/logout behavior. The current PR #206 implementation preserves a saved SecureStore token through network/timeout/5xx errors and clears it only for explicit HTTP 401/403 rejection; physical offline/reconnect testing remains pending.
- Keep the API base URL environment-configurable and avoid embedding production secrets.
- Add focused automated tests for API error handling, expired sessions and secure logout behavior.

### Phase 2 — learning and staff MVP (implemented in the open PR, pending fresh CI and device QA)
- Course discovery, lessons, quizzes, progress, exams and checkout through existing endpoints.
- Student ID card, QR verification and PDF sharing.
- Teacher/Admin Staff Studio, live classes and native Admin management/CMS functions described above.

### Phase 3 — release readiness
- Test on physical Android devices and supported Android versions.
- Verify accessibility, offline/error states, loading states, secure token storage, deep links, and app lifecycle.
- Configure app icon, splash screen, package identifier, privacy policy, data-safety disclosures, signing and Play Console release track.
- Keep the app architecture iOS-compatible, but do not claim an iOS release until it is separately built and tested.

## Current blockers / items requiring source verification

- Re-verify API response shapes and authorization checks against the live deployed release before each new feature; source compatibility alone is not a production integration test.
- Re-run the mobile CI workflow against the latest PR #206 head after the recent authentication and Admin-control updates.
- Complete physical Android testing for sign-in, SecureStore restoration, checkout, QR/PDF sharing, WebRTC permissions, reconnects and classroom lifecycle.
- Confirm the live production API health response and API compatibility against the deployed release.
- Decide push provider and add a secure, authenticated device registration/unregistration API before enabling push.
- Confirm whether any chat, maps, appointment booking, or native payment SDK integrations are truly required for the first release.

## Safety and deployment

This discovery branch must not trigger production deployment. The mobile app should be built and tested independently. No changes to production data, schema, credentials, website routes, or cPanel deployment workflow are included in this baseline.
