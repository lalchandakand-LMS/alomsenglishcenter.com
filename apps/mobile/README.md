# AEC Student — Android-first native app

This Expo React Native workspace is deliberately isolated from the existing web LMS. It reuses the existing Express API and LMS database; it does not create a second student, course, enrollment, or payment store.

## Current foundation

- Student, Teacher and Admin sign-in using the existing `POST /api/auth/login` endpoint; the app routes staff roles to the native Staff Studio and students to the learner dashboard.
- In-app student registration using the existing `POST /api/auth/register` endpoint.
- Six-digit email verification, resend-code flow, and automatic sign-in using the existing `POST /api/auth/verify-email` endpoint.
- Email/password is the only enabled sign-in method. An optional registration phone number is stored as contact data only; phone login stays disabled until a real phone-ownership verification route is configured and tested. Google/social sign-in is also pending owner-controlled OAuth setup.
- Bearer token stored with Expo SecureStore (not AsyncStorage or plain preferences).
- Session restoration through `GET /api/auth/me`.
- Course catalog, live-class schedule and the existing Admin-managed public homepage settings from `GET /api/bootstrap`.
- Public CMS-powered login welcome area and orange-first student dashboard with AEC logo, swipeable active hero slides, teacher profile feature, announcement, admission banner, course cards and upcoming live classes.
- Bottom navigation for Home, Courses, Live Classes and Profile; profile shows the authenticated student account details.
- Live-class and profile screens reuse the current bootstrap/authenticated user payload; no new LMS endpoints or parallel profile store were added.
- Free lesson previews remain accessible when course exam listing is unavailable because the student is not enrolled; course exam access continues to follow the server's enrollment rules.
- Assigned AEC P2P live classes open the native in-app classroom with local camera/microphone, remote video tiles, mic/camera controls and in-room chat; external meeting links continue to open through the device's supported app/browser.
- Homepage logo, slider artwork, teacher image/profile and announcement content are read from the existing website CMS settings; the app does not create a duplicate settings store.
- Course lessons from `GET /api/courses/:courseId/lessons`; the server remains the authority for preview/enrollment access.
- Lesson detail with existing video links and lecture notes; YouTube or other video URLs open through the device's supported app/browser.
- Lesson completion and course progress through `POST /api/learning/complete-lesson`.
- Lesson quizzes submitted to `POST /api/learning/quiz-score`; answers are graded by the server, and successful completion updates enrollment progress. The lesson catalog response never sends `correctIndex` or answer explanations to anonymous/enrolled learners; only Admin and the assigned Teacher retain the authoring payload.
- Course checkout reuses `POST /api/checkout/quote` and authenticated `POST /api/checkout/submit`; prices and coupon discounts are calculated by the server, enabled payment methods and instructions come from existing Admin settings, free enrollment is activated immediately, and paid enrollment remains pending Admin verification.
- Digital Student ID cards are issued from the existing approved/active enrollment records created by Admin admission approval or verified course enrollment; pending/rejected applications and pending payments do not receive a card.
- The card reuses the student UID, profile/admission photo, course, batch, branch and admission date; QR verification uses a server-signed HMAC URL and returns only minimal validity details.
- Students can view the QR card in Profile and export/share a printable PDF; the existing database remains the single source of truth.
- Native Admin now includes account role/branch assignment, student and teacher operations, payment/admission/enrollment review, course/batch workflows, attendance correction, ID-card register, coupons, Branch/Campus and Branch Manager CRUD, Guardian Reports, certificate edit/revoke/restore, Book Store inventory, and Admin activity log. Actions reuse the existing Admin PIN-protected Express endpoints and LMS data store.
- Native Admin Branch/Campus CMS also edits the homepage branch-card image URL, reusing the existing Media Library `/uploads/...` asset or an HTTPS image URL; the same CMS save validation checks these image URLs.
- Native Admin also manages Book Store inventory through the existing stock opening, stock-in and stock-out endpoints, with server-side stock validation and movement history.
- Native Admin now includes assignment submission review and grading feedback, plus exam creation, activation controls, exam settings, and question-bank add/edit/delete using the existing assignment, submission and exam endpoints; no duplicate assessment store or API is added.
- Store product editing supports opening stock for new products and low-stock alert thresholds; stock movements remain managed through the separate inventory register.
- Native Admin can also assign or clear a student's active course batch, edit batch names/date ranges, and save payment verification notes using the existing Admin APIs. The dedicated mobile Slider Builder edits existing slides, order, visibility, autoplay, transition, image fit, arrows and dots, plus visual preview, duplicate/reorder controls, transition duration/side-preview settings, per-slide overlay/text placement/image focus/colors, and layer CRUD (heading, text, image, button, shape; position, size, font, color, visibility, lock and order) without creating a second slider system.
- A dedicated **Apps Settings** section in Native Admin manages app-only configuration separately from Website CMS: app name and Bangla/English taglines, in-app brand logo, Android launcher-icon source for the next signed release, primary/accent theme colors, and splash-screen enablement/logo/text/background. Gallery uploads use the existing media upload API and all values are stored under the `appSettings` namespace in the existing site-settings record; they do not create a second settings database. The native app reads these app-specific values for its login/header branding and loading screen. The repository launcher icon, Android adaptive-icon foreground and static Expo splash image use the AEC logo supplied by the owner. Android adaptive-icon and Expo splash background configuration use the orange brand color (`#FF7900`) to match the orange-first app theme; the bundled PNG artwork still requires visual review on real Android launch screens before release. Changing the uploaded launcher-icon source in Admin is a queued asset choice for the next signed native build, not an over-the-air icon change. Website homepage content, SEO, payment gateway settings and website-only theme controls remain in Website CMS and continue to be shared where intentionally used by both platforms.
- Logout calls the existing session-revocation endpoint before clearing the local token.
- Registration and email verification reuse the existing website backend; no parallel registration or verification service is introduced.

## Live Classroom direction

AEC's first classroom target is a cPanel-compatible, AEC-branded WebRTC classroom. The existing Express API and LMS database remain authoritative for accounts, course enrollment, teacher ownership, batch assignment, class scheduling and attendance.

The current PR now includes a first cPanel-compatible classroom signaling foundation and a student-side native WebRTC classroom client:
- Admin/Teacher can schedule AEC in-app classes from the native Staff Studio or existing web portal, select a course and active batch they are allowed to manage, edit the class title, future start date/time and duration, activate/deactivate the class, and start/enter the classroom without an external meeting app.
- The server exposes authenticated start, join, signal send/poll, leave and end endpoints under `/api/live-classroom/:classId`.
- Student access is checked against the existing active/completed enrollment and exact assigned course + batch. Students cannot join unassigned classes.
- Room membership and short-lived signaling envelopes are stored in the existing LMS database; no separate student store is created.
- Online attendance is recorded by the server after at least five continuous minutes of authenticated classroom heartbeats; the existing student/course/day deduplication key prevents repeated polls from creating duplicate records. The learner app cannot self-mark attendance.
- The native Teacher/Admin Staff Studio shows the latest attendance records returned by the existing role-filtered staff overview; Admin sees the overall register and Teachers see only their assigned-course records.
- The native Staff Studio also summarizes existing course exams, assignments and recent learner submissions; these are read-only overview panels and do not claim full native CRUD parity.
- Signaling payloads are capped at 16 KB, and stale participants are expired during join.
- cPanel peer-to-peer rooms are hard-limited to 6 concurrent participants. This is a conservative mesh-network safety limit, not a promise of guaranteed performance.
- The server relays WebRTC offer/answer/ICE and small chat/control messages over authenticated HTTPS polling. It does not relay media. Peer join/leave events are broadcast so connected clients can establish and close connections.
- The student app, native Teacher/Admin Staff Studio and Admin/Teacher web portal capture local audio/video, negotiate direct peer connections, render remote streams, provide camera/microphone controls and room chat. The server notifies students when a class ends. Remaining native Admin parity is limited to any web-only controls not yet represented in the mobile CMS, plus deeper page-builder/layout preview workflows. Physical-device/network testing and production capacity validation remain pending. Automatic attendance is implemented in the server and displayed in Staff Studio, but still needs physical-device validation. Do not advertise the classroom as production-ready yet.

### Hosting modes

- **Current cPanel mode:** signaling and classroom authorization are designed to run through the existing HTTPS Express API and database. Direct peer-to-peer WebRTC media may work for small classes, but connectivity depends on NAT/firewall conditions and available ICE/TURN relay infrastructure. cPanel itself must not be assumed to provide TURN or an SFU. Class size and reliability must be load-tested before launch.
- **Institution self-hosted mode (future):** Admin configuration can later point the classroom to an institution-managed media server (for example, a self-hosted SFU/TURN deployment). The app should use short-lived, server-issued room credentials and must never store media-server secrets in the mobile app or public CMS settings. This mode requires a separately provisioned server with the necessary network ports; it is not included or active in the current cPanel deployment.

No Zoom, Google Meet, Jitsi app, or hosted video SaaS is required by the intended AEC classroom design. WebRTC is the underlying open standard and the React Native package is a native client library, not a meeting provider.

## Requirements

- Node.js 20.19+ for the Expo SDK 54 toolchain.
- Android Studio / Android SDK for a local emulator, or an EAS development build for native WebRTC testing.
- An Expo account and EAS CLI for signed preview/production builds.

## Run

```bash
cd apps/mobile
npm install
npm run typecheck
npm start
```

Set `EXPO_PUBLIC_API_BASE_URL` before starting if testing against a non-production API. Default API origin is `https://alomsenglishcenter.com`.

## Native development build

React Native WebRTC includes native code and is not available in Expo Go. After installing dependencies, create a custom development build:

```bash
npx expo prebuild
npx eas-cli build --platform android --profile development
```

Use the resulting development client for camera/microphone and classroom testing. Rebuild the native app whenever native dependencies or Expo plugins change.

## Build

```bash
npx eas-cli build --platform android --profile preview
```

### GitHub Actions Android cloud build

The repository includes a manual **Android EAS Build** workflow at `.github/workflows/android-eas-build.yml`. It supports:
- `preview`: internal-distribution APK for device QA.
- `production`: signed Android App Bundle (AAB) build profile for Google Play preparation. This workflow starts the EAS cloud build only; it does not submit to Play Console or publish the app.

To enable it, an owner must add an Expo access token as the GitHub Actions environment secret `EXPO_TOKEN` under Settings → Environments → `production` → Environment secrets, then open Actions → Android EAS Build → Run workflow and choose a profile. Never paste the token into chat or commit it. The workflow checks the configured Android application ID and EAS project ID before starting the cloud build.

### Expo Workflows — Android and iOS production builds

The Expo-native workflow is stored at `apps/mobile/.eas/workflows/create-production-builds.yml`. It defines independent Android and iOS production build jobs, which Expo can run in parallel. From the Expo project directory (`apps/mobile`), run:

```bash
npx eas-cli@latest workflow:run .eas/workflows/create-production-builds.yml
```

Both jobs use the `production` profile in `eas.json`. Android produces a Play Console-ready AAB when Android signing credentials are configured. The iOS job requires an Apple Developer account and valid iOS distribution credentials/provisioning; adding the workflow does not create an Apple Developer account or submit the app to App Store Connect. This workflow only builds binaries; it does not publish either app.

A production build and store submission are not considered release-complete until the signed binaries have been built, installed/tested, and reviewed against the release checklist. Before release, verify the production API domain, app icon/splash assets, privacy policy, platform signing credentials, physical-device QA, and store declarations.

## Security notes

- Never commit production API keys, passwords, signing credentials, or service-account files.
- SecureStore is used for the bearer token.
- API calls omit browser cookies and send the bearer token explicitly.
- The API server must remain responsible for role, enrollment, batch, room and teacher-ownership authorization.
- Room credentials must be short-lived and issued only after server-side authorization.
- Do not expose TURN credentials, SFU API secrets, or institution server credentials in the mobile app or public CMS settings.
- The mobile client must not call `POST /api/attendance/online`; the current server handler intentionally rejects learner attendance writes.


Staff Studio scheduling: staff can choose a future local start date/time and a class duration between 15 and 240 minutes when creating an AEC P2P classroom. Existing scheduled classes can also be edited, including title, future start date/time and duration, and can be activated or deactivated.


Classroom permissions: The AEC classroom attempts camera and microphone access; if permissions are denied or media devices are unavailable, attendees can still join in listen-only mode and receive remote media.


## TURN relay configuration

- The cPanel-compatible classroom continues to use HTTPS polling for signaling and the public STUN fallback when no relay is configured.
- For mobile networks/NATs that block direct peer-to-peer media, configure `AEC_TURN_URLS` as a comma-separated list of `turn:`/`turns:` URLs and set `AEC_TURN_SHARED_SECRET` to the same strong (at least 32-character) secret configured for coturn's REST API.
- Optional `AEC_STUN_URLS` overrides the default STUN URL list. These server variables belong in the private cPanel Node app environment, never in the mobile app's `.env` or source control.
- The join endpoint issues user-scoped, one-hour coturn REST credentials using HMAC-SHA1 and returns them only to an authenticated, authorized classroom participant. The shared secret is never sent to the app. If TURN is not configured, the app keeps its STUN-only fallback; this does not guarantee connectivity through restrictive NAT/firewalls.
