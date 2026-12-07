# AEC Student — Android-first native app

This Expo React Native workspace is deliberately isolated from the existing web LMS. It reuses the existing Express API and LMS database; it does not create a second student, course, enrollment, or payment store.

## Current foundation

- Student-only sign-in using the existing `POST /api/auth/login` endpoint.
- In-app student registration using the existing `POST /api/auth/register` endpoint.
- Six-digit email verification, resend-code flow, and automatic sign-in using the existing `POST /api/auth/verify-email` endpoint.
- Bearer token stored with Expo SecureStore (not AsyncStorage or plain preferences).
- Session restoration through `GET /api/auth/me`.
- Course catalog, live-class schedule and the existing Admin-managed public homepage settings from `GET /api/bootstrap`.
- Public CMS-powered login welcome area and orange + navy student dashboard with AEC logo, swipeable active hero slides, teacher profile feature, announcement, admission banner, course cards and upcoming live classes.
- Bottom navigation for Home, Courses, Live Classes and Profile; profile shows the authenticated student account details.
- Live-class and profile screens reuse the current bootstrap/authenticated user payload; no new LMS endpoints or parallel profile store were added.
- Free lesson previews remain accessible when course exam listing is unavailable because the student is not enrolled; course exam access continues to follow the server's enrollment rules.
- Live-class cards use the meeting link supplied by the existing LMS API and open it through the device's supported app/browser.
- Homepage logo, slider artwork, teacher image/profile and announcement content are read from the existing website CMS settings; the app does not create a duplicate settings store.
- Course lessons from `GET /api/courses/:courseId/lessons`; the server remains the authority for preview/enrollment access.
- Lesson detail with existing video links and lecture notes; YouTube or other video URLs open through the device's supported app/browser.
- Lesson completion and course progress through `POST /api/learning/complete-lesson`.
- Lesson quizzes submitted to `POST /api/learning/quiz-score`; answers are graded by the server, and successful completion updates enrollment progress.
- Course checkout reuses `POST /api/checkout/quote` and authenticated `POST /api/checkout/submit`; prices and coupon discounts are calculated by the server, enabled payment methods and instructions come from existing Admin settings, free enrollment is activated immediately, and paid enrollment remains pending Admin verification.
- Logout calls the existing session-revocation endpoint before clearing the local token.
- Video playback is handed off to the installed video app/browser in this increment; an embedded native player is a separate follow-up.
- Registration and email verification reuse the existing website backend; no parallel registration or verification service is introduced.

## Requirements

- Node.js 20.11+
- Android Studio / Android SDK for a local emulator, or Expo Go for early UI checks.
- An Expo account and EAS CLI for signed preview/production builds.

## Run

```bash
cd apps/mobile
npm install
npm run typecheck
npm start
```

Set `EXPO_PUBLIC_API_BASE_URL` before starting if testing against a non-production API. Default API origin is `https://alomsenglishcenter.com`.

## Build

```bash
npx eas-cli build --platform android --profile preview
```

A production build and Play Store submission are intentionally not configured as completed. Before release, verify the production API domain, app icon/splash assets, privacy policy, Android target API, signing credentials, device QA, and Play Console declarations.

## Security notes

- Never commit production API keys, passwords, signing credentials, or service-account files.
- SecureStore is used for the bearer token.
- API calls omit browser cookies and send the bearer token explicitly.
- The API server must remain responsible for role, enrollment, and lesson-preview authorization.
- The mobile client must not call `POST /api/attendance/online`; the current server handler intentionally rejects learner attendance writes.
