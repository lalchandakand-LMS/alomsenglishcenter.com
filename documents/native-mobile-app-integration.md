# Native Mobile App Integration Contract

Status: discovery baseline for the Android-first Expo app. This document is deliberately additive: it does not change the live website, database, authentication, or existing student records.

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
3. On app launch, validate the saved token with `GET /api/auth/session`. If it is not authenticated, clear the token and show sign-in.
4. On sign-out, call `POST /api/auth/logout` with the Bearer token, then clear secure storage even if the request fails.
5. Existing signed tokens have a seven-day lifetime and are invalidated using the user's session version. There is no refresh-token endpoint in the inspected auth router; do not invent one or silently extend sessions.
6. Respect registration email verification. Do not treat a newly registered, unverified account as signed in.
7. Never embed server secrets, database credentials, admin PINs, or payment gateway secrets in the mobile bundle.

## Integration boundaries

- Reuse the existing users, courses, lessons, enrollments, payments, live classes and progress records through the current API.
- Do not create a parallel mobile-only user database or duplicate course catalog.
- Keep admin-only APIs out of the learner app. The initial native release is learner-focused.
- Use the existing server-calculated checkout quote and submission flow. The client must never calculate or submit authoritative prices.
- Payment gateway selection, bKash/Nagad transaction instructions, and pending verification must match the current website behavior. Do not claim automatic gateway verification unless the existing server supports it.
- Push notifications require a separately designed device-token registration endpoint and consent/privacy handling; none was confirmed in the inspected route inventory. Do not send device tokens to arbitrary existing endpoints.
- Chat, maps, and booking features are not yet confirmed as supported API capabilities. Treat them as later integrations, not fake/placeholder live features.
- Live-class meeting links must be shown only when the current API's access rules permit them.

## Android-first delivery sequence

### Phase 1 — safe foundation
- Create a separate Expo React Native app workspace; keep website build/deploy unaffected.
- Add TypeScript, Expo Router (or a single documented navigation approach), SecureStore, environment-based API base URL, and typed API client.
- Add a health/bootstrap connectivity screen and auth flow using existing endpoints.
- Add automated tests for API error handling, expired sessions, and secure logout behavior.

### Phase 2 — learning MVP
- Course discovery from `/api/bootstrap`.
- Course detail and lesson list from existing catalog endpoints.
- Student enrollment and progress using existing learning endpoints.
- Live-class list using the current bootstrap data and server access rules.
- Display payment status exactly as returned by the existing checkout API.

### Phase 3 — release readiness
- Test on physical Android devices and supported Android versions.
- Verify accessibility, offline/error states, loading states, secure token storage, deep links, and app lifecycle.
- Configure app icon, splash screen, package identifier, privacy policy, data-safety disclosures, signing and Play Console release track.
- Keep the app architecture iOS-compatible, but do not claim an iOS release until it is separately built and tested.

## Current blockers / items requiring source verification

- Inspect exact response shapes and authorization checks for course lessons, progress, live classes and portal routes before coding those screens.
- Confirm the live production API health response and API compatibility against the deployed release.
- Decide push provider and add a secure, authenticated device registration/unregistration API before enabling push.
- Confirm whether any chat, maps, appointment booking, or native payment SDK integrations are truly required for the first release.

## Safety and deployment

This discovery branch must not trigger production deployment. The mobile app should be built and tested independently. No changes to production data, schema, credentials, website routes, or cPanel deployment workflow are included in this baseline.
