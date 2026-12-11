# AEC Large Live Class Rollout (100 Participants)

## Product target

Support a lecture-style live class with **100 total connected participants per room, including the teacher** (one teacher + up to 99 students). This is a target capacity, not a claim about the current production service.

The first scalable release is teacher-first:
- Teacher audio/video is the primary stream.
- Students join listen-only: microphone muted and camera off.
- Teacher can grant temporary speaking permission to an individual student; the permission is revoked when they leave or the teacher removes it.
- Only the teacher and explicitly permitted speakers may publish media. Student default publish rights must be denied by the server-issued SFU token, not merely hidden in the UI.
- Students can subscribe to teacher/speaker streams, use class chat, raise hand, and view the participant list.
- Do not render 100 always-on video tiles. Show teacher video, active speaker, and a paginated/virtualized participant list.

## Architecture decision

Use an AEC-controlled **LiveKit SFU** on a separate VPS/dedicated media host. Keep the existing React/Express LMS on cPanel as the system of record for identity, enrollment, batch membership, schedules, Admin/Teacher authorization, payments, attendance, and class lifecycle.

Media path:
1. Web / Android client authenticates to the LMS.
2. LMS verifies the existing class access rules (active course, batch, enrollment, assigned teacher/Admin).
3. LMS mints a short-lived, room-scoped LiveKit token. API key and secret stay server-side.
4. Client connects to the LiveKit WSS endpoint and exchanges media through the SFU.
5. LMS continues to record attendance from authenticated server heartbeats, not from client claims alone.

Do not raise the legacy P2P six-person limit to 100. Mesh media requires each participant to upload to multiple peers and is not a scalable substitute for an SFU. Keep P2P only as a temporary, explicitly small-room legacy mode.

## Capacity and rollout policy

- Legacy P2P: hard maximum 6 connected participants.
- SFU pilot: begin with internal 10–20 participant tests.
- Controlled beta: 30 participants, then 50 participants, after each load-test gate passes.
- Production target: 100 total participants in one room only after the defined 100-client load test passes.
- The Admin must not be allowed to select a room capacity greater than the verified capacity reported by the deployed media service and approved by the platform configuration.
- Capacity is per room. Concurrent rooms must be load-tested separately; a single-room 100-person pass does not establish that multiple 100-person rooms can run simultaneously.

## Required implementation work

### 1. Server-side room lifecycle and authorization
- Integrate the supported LiveKit server SDK and pin compatible dependency versions.
- Keep token creation behind authenticated LMS class access checks.
- Token claims must be short-lived, room-scoped, identity-scoped, and role-scoped.
- Teacher/Admin token: publish, subscribe, publish data, and manage room as permitted by the LMS role.
- Student token: subscribe and publish data only; no audio/video publishing by default.
- Implement a teacher/Admin-only endpoint to grant/revoke a student's publish permission using the LiveKit room service API. Validate that the target user is currently in that exact room and enrolled in the exact class batch.
- Implement room participant removal and room termination with audit-log entries.
- Enforce 100 seats at the server/SFU boundary, handle duplicate joins and reconnects, and never count stale participants as active forever.
- If LiveKit is missing or unhealthy, fail closed with a clear unavailable message. Never silently fall back to 100-peer P2P.
- Ensure class end closes the SFU room and releases the LMS active-class student lock.

### 2. Web client
- Replace the P2P peer-connection mesh in `src/components/WebLiveClassroom.tsx` with the LiveKit browser SDK.
- Preserve teacher start/end, student leave, mute/camera state, chat, participant list, connection state, reconnect handling, and attendance heartbeat.
- Add raise-hand and teacher grant/revoke speaking controls.
- Display current participants and room capacity without exposing server secrets.

### 3. Android client
- Replace the P2P mesh in `apps/mobile/src/LiveClassroomScreen.tsx` with the supported LiveKit React Native SDK.
- Validate Expo development-build/native module compatibility before pinning package versions.
- Preserve safe defaults: microphone and camera off, and media stopped/backgrounded when appropriate.
- Test Android-to-web and Android-to-Android joins on Wi-Fi and mobile data.

### 4. Admin and Teacher controls
- Admin settings: SFU endpoint status, configured maximum capacity, current participants, room health, and operational diagnostics. Never show API secrets.
- Teacher controls: participant list, mute/remove, grant/revoke speaking, end class, and connection-quality indicators.
- Record security-sensitive actions in the existing Admin activity log.
- Do not let an ordinary Admin UI setting override an unverified infrastructure capacity.

### 5. Infrastructure and operations
- Provision a dedicated VPS/dedicated media host, DNS name such as `live.alomsenglishcenter.com`, TLS, public UDP media reachability, TCP/TLS fallback, and provider firewall rules.
- Store `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` only in private cPanel Node environment settings. Never commit or expose secrets to web/mobile bundles.
- Start with a single-node pilot only after sizing and benchmark. The previously documented 8 vCPU / 16 GB and 1 Gbps network are planning baselines, not guarantees.
- Monitor CPU, memory, network throughput, packet loss, RTT, jitter, join failures, reconnects, and active rooms. Alert before resource saturation.
- Do not enable recording by default. Define consent, retention, access control, and storage separately before any recording feature.
- Plan Redis/distributed LiveKit deployment only when multi-node scale-out is required and validated.

## Mandatory acceptance and release gates

1. Unenrolled students and users from another batch cannot obtain room tokens.
2. Students cannot publish audio/video until an authorized teacher grants permission.
3. Room A tokens cannot join Room B; expired tokens cannot join; users cannot impersonate another identity.
4. Unauthorized users cannot grant speaking rights, remove participants, or end a room.
5. Room capacity is enforced under concurrent join races; the 101st participant is rejected cleanly.
6. Reconnects do not consume duplicate seats; disconnect timeouts reclaim stale seats.
7. Class end terminates the room and releases LMS student locks.
8. Web, Android, chat, teacher moderation, attendance, and class-end flows pass real-device tests across Wi-Fi and mobile data.
9. Load test 100 total participants with the intended teacher-first media profile; publish test report including instance type, bitrate profile, CPU, memory, network, packet loss, jitter, join success, and reconnect behavior.
10. Run a separate test for the expected number of simultaneous rooms. Do not infer multi-room capacity from a single-room test.
11. Keep a rollback switch to the existing six-person P2P mode for eligible small rooms; never use P2P fallback for a large room.
12. Only after all gates pass may the Admin choose the verified 100-person SFU mode in production.

## Current verified state (11 Dec 2026)

- Existing cPanel classroom uses HTTPS-polled WebRTC P2P and has a six-participant cap.
- Existing LiveKit token endpoint foundation exists, but existing class start still sets `class_mode='p2p'`.
- Existing website and Android classroom components still use peer-to-peer connection meshes.
- The existing LiveKit credential endpoint is not proof of an operational SFU: no client migration, production LiveKit VPS, health monitoring, moderation integration, or 100-participant load test has been verified.
- Therefore large-class SFU is **not production-ready** yet. Do not advertise 100 seats or switch live classes to LiveKit until every gate above is complete.

## Work sequencing

1. Add server SDK, secure token grants, room lifecycle/seat enforcement, and API tests.
2. Migrate web classroom and add moderation/raise-hand UI.
3. Migrate Android classroom and verify native builds.
4. Add Admin/Teacher diagnostics and capacity controls.
5. Provision the media host and run staged 20 / 30 / 50 / 100 participant tests.
6. Enable production only after owner approval and documented test evidence.
