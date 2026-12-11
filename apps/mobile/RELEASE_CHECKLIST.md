# AEC Mobile Release and Device QA Checklist

This checklist is the release gate for the Android-first app. Passing GitHub CI and exporting the JavaScript bundle does not mean a native APK/AAB has been installed or tested on a physical phone.

## Implemented native capabilities in the merged foundation

- Student sign-in, registration, email verification, session restore and sign-out.
- Native P2P and LiveKit classrooms disable local microphone/camera publishing whenever the app is backgrounded or the device is locked, and restore only the tracks the user had enabled when returning to the foreground. Physical-device lifecycle QA remains required.
- Student course/lesson experience, server-graded lesson quizzes, checkout quote/submission and student ID card.
- Lesson quiz API redacts answer keys and explanations from anonymous/enrolled learner responses; Admin/assigned Teacher retains authoring data. Regression test covers both learner states and staff access.
- Student ID card PDF export and signed QR verification; verification must reject suspended or otherwise ineligible enrollment.
- Native Admin Store Inventory low-stock threshold editing is Admin-PIN protected, validates the 0–100000 range, records an Admin activity-log entry, and has API integration coverage for missing PIN, negative/over-maximum/fractional values, maximum-bound acceptance, persistence and audit logging.
- Native Admin Certificate Management and Staff Studio classroom/attendance cards use the app's orange/cream palette with improved readable input, card, status and action contrast; certificate edit/revoke/restore and attendance correction continue to use existing Admin APIs.
- Native Admin assignment review now lists existing assignments and student submissions, saves marks and teacher feedback through the existing grading endpoint, and refreshes the shared portal data.
- Native Admin custom homepage sections now support move-up/move-down ordering, Media Library image assignment, background/border color validation, and glow/hover-light controls while saving to the existing `customHomepageSections` settings. Full advanced web-only page-builder/layout parity and physical-device persistence QA remain outstanding.
- Native Admin teacher profiles and testimonials can now select existing Media Library assets directly for profile photos, while retaining URL editing and saving into the same website CMS settings; no duplicate media store is created.
- Native Admin homepage CMS now lets Admin assign existing Media Library assets to the Store hero, Admission banner, Photo Story images, Branch/Campus cards and Offline Learning cards, in addition to teacher/testimonial/custom-section images. Slider image uploads are now also persisted to the shared Media Library metadata before the slide is saved; refreshes reuse the same website media records.
- Native Admin Apps Settings now also persists branding uploads into the same shared Media Library metadata and lets Admin reuse saved assets for the in-app logo, launcher icon and splash logo. The student app homepage already reads the shared website hero slider, active teacher profile and admission banner settings, so these remain controlled through the existing Homepage CMS rather than a duplicate app-only content system.
- Native Admin batch management now includes protected deletion. The server refuses to delete a batch while enrollments, lessons or scheduled live classes still reference it; the mobile Admin UI surfaces that server decision and refreshes after a successful deletion.
- Native Admin course list can restore an archived course from Trash as an unpublished Draft, preserving its course content and requiring an explicit later publish action.
- Advanced Slider Builder can now select existing shared Media Library assets for desktop slide images, mobile slide images and image layers, as well as upload new images into that same library.
- Added API integration coverage for app branding + shared media persistence, branch CMS create/update/delete synchronization, course create/update/archive/restore, batch create/update and reference-safe deletion, and certificate edit/revoke/restore. Existing suite coverage also exercises payment review, admission review, user/session controls, media safety and branch-manager CRUD.
- Native Admin exam management now creates exams with an initial question, toggles active state, edits exam settings, and adds/edits/deletes question-bank entries through the existing exam endpoints; the API prevents deleting the last remaining question.
- Admin attendance corrections are now written together with an `attendance_record_corrected` activity-log entry in one database transaction; integration coverage checks PIN enforcement, input validation, saved status and audit logging.
- Role routing for Student, Teacher and Admin accounts.
- Native Teacher/Admin Staff Studio for assigned courses, active batches, AEC live-class scheduling, title/schedule/duration editing, activation/deactivation and class start/end.
- Admin/Teacher web portal can also schedule and run AEC live classrooms.
- P2P signaling, peer join/leave notifications, class-ended notification, room chat and one-active-class-per-student server enforcement.
- MySQL and SQLite migrations for live classroom course/batch binding and signaling tables.

## Required cPanel preparation

- Use the existing AEC production domain with HTTPS enabled.
- Apply migrations `018_live_class_batch_and_mode`, `019_live_classroom_signaling`, and `020_live_classroom_student_lock` through the normal migration runner; confirm the deployment DB is backed up first.
- Confirm Node.js 20.11+ and the current production runtime dependencies are available in the cPanel Node app.
- Confirm teacher/admin accounts are assigned to the correct courses and active batches exist.
- Confirm each student has an active/completed enrollment for the exact course and batch of the class.
- Do not deploy by copying the Expo workspace into the website document root. The mobile app is built separately.

## Physical Android test gate

- Install an EAS development/preview build on at least one current Android phone and one lower/mid-range Android phone.
- Verify sign-in, app restart/session restore, sign-out and unsupported-role rejection.
- With a valid saved session, disable internet before app launch; confirm the app reports the connection issue without deleting the SecureStore token. Restore internet and relaunch; confirm the session restores. Confirm an explicit server 401/403 clears a revoked/expired token.
- Verify camera and microphone permission prompts, denial handling, camera toggle, microphone toggle and audio routing.
- Upload or select an existing Media Library image, assign it to a Branch/Campus card in native Admin CMS, save, and confirm the same homepage branch image persists after refresh on the website.
- Exit the classroom screen while the join request is still pending; confirm the server-side participant slot is released and no camera/microphone stream is left active when the request completes.
- Run a teacher + student test on the same Wi-Fi, then on different networks/mobile data.
- Verify offer/answer/ICE negotiation, remote video, room chat, peer-left and teacher-ended-class handling.
- Verify Teacher/Admin can edit a live class title, future schedule and 15–240 minute duration, and that updated values persist after refresh.
- Verify a student assigned to Batch A cannot join Batch B's live class.
- Verify a student already in one active live class receives HTTP 409 when trying to join another; after leaving, joining the other class succeeds.
- Verify a suspended enrollment cannot use its old student ID QR verification URL.
- Verify ID card PDF export/share on a physical device.
- In Native Admin, create an exam with a question, edit its settings, add/edit a question, verify the last-question deletion guard, toggle the exam active state, and confirm it appears in the website Admin after refresh.
- In Native Admin, review a student assignment submission, save marks and feedback, and confirm the graded result is visible in the website Teacher/Admin portal.
- Admin web ID-card register renders a local SVG QR for each signed verification URL; print sample cards and scan the QR from paper to confirm the verification page opens.
- Edit the existing Offline Learning homepage highlight cards (Bangla/English headings and descriptions plus image URLs) in native Admin CMS; save and verify the same cards persist on the website after refresh.
- Test app background/foreground, screen lock, incoming phone call, network loss and reconnection.

## cPanel P2P limitations

- Current cPanel mode uses HTTPS polling for signaling and direct WebRTC peer-to-peer media; the cPanel host does not relay video/audio.
- Before external-network QA, configure an institution-controlled coturn service and set private cPanel Node environment variables `AEC_TURN_URLS` and `AEC_TURN_SHARED_SECRET` (minimum 32 characters; coturn REST shared-secret mode). Optionally set `AEC_STUN_URLS`.
- The join API returns one-hour, user-scoped HMAC credentials only to authenticated classroom members; never put the TURN shared secret in the app bundle or repository.
- Verify calls over mobile data and restrictive Wi-Fi with TURN relay candidates selected, not just successful STUN/direct connections.
- Keep classes small (maximum six participants in the current UI). P2P upload bandwidth and CPU load increase on every participant.
- Some NAT/firewall combinations will fail without TURN. This is a known limitation, not a guaranteed connectivity mode.
- For reliable larger classes, deploy an institution-controlled TURN server and later an SFU/media server on a VPS or dedicated server. Keep the current AEC API/signaling contract so the app UI can remain unchanged.
- Automatic attendance is implemented server-side after five continuous minutes of authenticated heartbeats and has integration coverage for duplicate suppression and stale-heartbeat reset; physical-device validation remains outstanding. Moderation/recording, full native Admin parity for advanced web-only page-builder/layout workflows and production load testing are not release-complete.

## Automated Android build pipeline

- The repository provides a manual GitHub Actions workflow named **Android EAS Build** at `.github/workflows/android-eas-build.yml`.
- An owner must add the Expo access token as the repository Actions secret `EXPO_TOKEN`; the token must never be committed or shared in chat.
- Run the workflow with the `preview` profile to create an internal APK for physical-device QA.
- Run the workflow with the `production` profile to start a signed Android App Bundle (AAB) build for Play Console preparation.
- The workflow starts an EAS cloud build only. It does not upload or publish to Google Play.
- Confirm the EAS Android signing credentials are configured in the owner-controlled Expo project before selecting production.
- Keep the production release blocked until the resulting AAB is installed/tested and all physical-device and Play Console gates below pass.

## Google Play submission gate

- Complete physical-device QA above.
- Build a signed Android App Bundle through EAS production profile.
- Confirm application ID com.alomsenglishcenter.student, versioning, icon, splash screen, privacy policy, data safety declarations, permission disclosures and Play Store screenshots.
- Review the final AAB and test the Play internal testing track before production rollout.

## Current Android app release status

- LMS CI and Android workspace CI must both pass on the exact final source commit used for the release build.
- Android JavaScript bundle export is a CI check only; it is not a signed APK/AAB and does not replace device QA.
- The native app foundation is merged into the website repository, but the Android app itself is **not production-ready or published** until every outstanding gate above is completed.


## Authentication provider release gate

- Email/password sign-in and email OTP are the currently implemented authentication paths.
- Phone number entered during registration is profile/contact data only; it is not proof of phone ownership and must not be labelled as verified.
- Firebase Phone Authentication is not integrated yet. Before enabling it, register the AEC Android package in an owner-controlled Firebase project, configure authorized SMS regions and billing, add the native SDK, verify Firebase ID tokens on the AEC server, implement safe account linking and rate limits, and pass physical-device tests.
- Google Sign-In and other social providers are not integrated yet. Each provider requires owner-controlled OAuth client configuration, verified server-side identity tokens, account-linking rules, and device testing. Do not add client secrets or service-account credentials to the app bundle or Git.
- Until these gates pass, keep Email OTP as the working registration verification path and keep SMS/social sign-in unavailable in the UI.
- EAS build profiles are present in `apps/mobile/eas.json`, and `app.json` is linked to the existing owner project `aloms-english-center/aec-student` using its public project ID. Keep Expo account passwords, access tokens and signing secrets out of Git and chat; rotate any previously exposed token before the next authenticated build.
