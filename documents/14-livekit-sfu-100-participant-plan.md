# AEC Live Classroom: 100-Participant SFU Plan

## Decision

The target is **100 concurrent participants per room, including the teacher**. This is a design and load-test target, not a claim that the current cPanel deployment can already support 100 people.

Keep the LMS as the system of record for users, roles, enrollment, batches, schedules, attendance, payments and class administration. Move real-time audio/video distribution from the current browser-to-browser mesh (P2P) to an AEC-controlled Selective Forwarding Unit (SFU).

## Why the current six-person ceiling exists

The current `server/routes/liveClassroom.ts` implementation uses one peer connection per participant pair and explicitly rejects a seventh active member. With a mesh, each participant must upload media to multiple peers; CPU, uplink and connection count grow rapidly. Raising the database check from 6 to 100 would be unsafe and would not make the media topology scalable.

## Target architecture

- **LMS / cPanel:** remains authoritative for login, class access, course/batch enrollment, teacher assignment, attendance and Admin/Teacher controls.
- **AEC-owned LiveKit SFU:** handles WebRTC media forwarding. Deploy on a separate VPS or dedicated server with public UDP/TCP reachability; shared cPanel is not an SFU host.
- **Short-lived room credentials:** the authenticated LMS join API validates the existing class access rules, then mints a room-scoped LiveKit access token. The API key and secret remain server-side. Never expose them in Vite/Expo public variables, client bundles, Git, or logs.
- **Web client:** replace mesh peer creation/signaling with LiveKit's browser SDK and room participant events.
- **Android client:** replace mesh peer creation/signaling with LiveKit's React Native SDK and native audio/video track handling. Validate Expo development-build/native config compatibility before choosing the final package versions.
- **Class lifecycle:** Admin/assigned teacher can start/end; the LMS continues to own scheduling and attendance. On end, the LMS marks the class inactive and the SFU room is closed or its participants are removed.
- **Fallback:** retain the existing P2P path only as a temporary legacy mode for small rooms during migration. Do not silently route a large room into P2P.

## Classroom behavior for the 100-person target

Use a teacher-first classroom layout: teacher video is the primary stream; students join with microphones muted by default and cameras off by default; teacher can grant speaking permission to selected students. Show a participant list and active-speaker state. This is substantially more bandwidth-efficient than asking all 100 students to publish continuous video.

The initial release target is one teacher video stream plus controlled student audio / selected-speaker video. A 100-tile always-on video gallery is explicitly out of scope for the first capacity target and would need a materially larger bandwidth budget.

## Infrastructure and sizing

Provision an AEC-controlled VPS/dedicated host for LiveKit, with:
- A dedicated hostname such as `live.alomsenglishcenter.com`, DNS A/AAAA record, valid TLS, and a supported LiveKit deployment.
- Public UDP media reachability and the required TCP/TLS fallback ports, opened in both host and provider firewalls according to the selected LiveKit deployment guide.
- A stable public IP and adequate dedicated network bandwidth. Prefer a 1 Gbps network port as an initial planning baseline for teacher-first 100-person rooms; actual bandwidth must be calculated from configured bitrates and concurrent rooms.
- Start planning around 8 vCPU / 16 GB RAM for a single-node pilot, but treat this only as a starting estimate, not a capacity guarantee. Benchmark the actual instance, network and media profile. Multiple simultaneous 100-person rooms require separate capacity tests and likely horizontal scaling.
- Monitoring for CPU, memory, packet loss, RTT, jitter, outgoing/incoming bitrate, participant count and room failures. Configure alerts and log retention without recording classroom media by default.

Do not expose a production room as “100 capacity” until the load test below passes. For production beyond a single node, plan LiveKit distributed deployment with Redis and multiple media nodes; do not add Redis complexity to the first single-node pilot unless the chosen deployment requires it.

## Required private server configuration

The LMS server will need private environment variables for the LiveKit endpoint and signing credentials (for example `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`). Use the exact variable names supported by the implemented server SDK. Store them only in the cPanel Node application's private environment settings. Never commit real values. The browser/mobile clients receive only a short-lived participant token and the public WSS endpoint.

## Migration sequence

1. Provision and secure the AEC LiveKit host; verify DNS, TLS, UDP media reachability and TCP/TLS fallback.
2. Add server-side token minting behind the existing `requireAuth` and `getClassAccess` checks. Enforce a 100-participant room limit at the server boundary and ensure tokens are room-scoped, identity-scoped, short-lived and permission-scoped.
3. Add an explicit room mode (legacy P2P / SFU) and migrate new classes to SFU only after credentials and health checks are present. Do not silently mark a room SFU-ready when the media server is unavailable.
4. Migrate the website classroom to the LiveKit browser SDK; preserve teacher controls, chat, mute/camera, leave/end and attendance.
5. Migrate the Android app to the supported LiveKit React Native SDK; verify native build configuration and physical-device behavior.
6. Add Admin diagnostics for SFU status, room participants, connection quality and configured capacity. Keep provider secrets hidden.
7. Run automated tests for authorization, token claims, expiry, room isolation and seat limits; then run browser/Android device tests on different networks.
8. Load-test 100 concurrent participants with the intended teacher-first profile. Verify CPU, bandwidth, packet loss, jitter, join success and recovery after reconnects. Test at least one real mobile-data cohort.
9. Only after passing these checks, enable the 100-person limit in production. Keep a rollback switch to the previous small-room mode.

## Acceptance criteria

- A student cannot join a room unless enrolled in its active course batch; only the assigned teacher or Admin can manage the room.
- A token cannot access another room, impersonate another user, publish unauthorized media or outlive its expiry.
- 100 total participants (teacher included) can join one room in the defined teacher-first media profile under the agreed load-test network conditions.
- Teacher mute/speaking permissions, participant removal, chat, class end and LMS attendance work in both web and Android clients.
- If SFU is unconfigured or unhealthy, the UI clearly reports that the room is unavailable; it must not claim 100-person support or fall back to a 100-peer mesh.

## Current status and external prerequisites

The current code remains P2P and caps each room at six active members. This plan does not itself provision a VPS, DNS, firewall rules, TLS certificate or private credentials. Those infrastructure resources and real-device/load testing are mandatory before production enablement.


## Implementation progress (10 Dec 2026)

The LMS backend now has the first server-side LiveKit credential endpoint:

- `POST /api/live-classroom/:classId/livekit-token` requires an authenticated LMS session and reuses the existing `getClassAccess` rules. A student must still have an active enrollment in the class's active course batch; only the assigned teacher or an Admin receives staff access.
- The endpoint issues a five-minute HS256 JWT scoped to the exact `aec-<classId>` room and the authenticated account UID. The LiveKit API secret stays on the server; responses are marked `Cache-Control: no-store`.
- Token issuance fails closed unless the class is active, explicitly marked `livekit`, and `LIVEKIT_URL`, `LIVEKIT_API_KEY` and a 32-character-or-longer `LIVEKIT_API_SECRET` are configured. The URL must use `wss://`.
- The JWT signature, identity, room grant, expiry and missing-configuration response have API integration assertions. The private settings are documented in `.env.example`.

This is only the server credential foundation. Existing Admin/Teacher class creation and start flows still select P2P; neither web nor Android clients have been migrated to LiveKit yet. Do not set classes to `livekit` or advertise the SFU until the room-mode controls, client SDK integration, VPS deployment, health checks and end-to-end/load tests are complete.


## Implementation progress (11 Dec 2026)

The backend now has additional guarded building blocks on the feature branch:

- Teacher/Admin can explicitly start a class in `p2p` or `livekit` mode. P2P remains the default for backward compatibility. A LiveKit start request fails closed with HTTP 503 unless the private WSS endpoint, API key and sufficiently long API secret are configured.
- Student LiveKit join tokens are listen-only by default (`canPublish: false`). A student cannot grant their own microphone permission.
- A new staff-only speaking-permission endpoint verifies the actor's current active database role, checks assigned-teacher/Admin access, confirms the target is an active student enrolled in the same course and batch, and uses a short-lived room-scoped server token to call LiveKit RoomService to grant or revoke publishing.
- Integration tests now cover the LiveKit start configuration gate, student listen-only token claims, student self-grant denial, staff grant/revoke requests and server-side RoomService authorization.

**Remaining release blockers:** the website and Android classroom screens still use the legacy P2P media implementation; neither client has yet been migrated to the LiveKit SDK. The mobile staff UI does not yet expose the SFU mode or participant speaking controls. The 100-person VPS, DNS/TLS, firewall, private credentials, health monitoring, physical-device testing and 100-participant load test are not provisioned or verified. The current P2P capacity remains six participants. Do not enable or advertise 100-person rooms until all blockers and acceptance criteria above pass.


## Implementation progress (11 Dec 2026 — SFU room lifecycle)

- LiveKit room creation is now part of the explicit SFU start flow. The server creates the class room with an exact 100-participant cap and re-reads RoomService state before marking the LMS class live.
- Ending a LiveKit class now first commits the terminal LMS event and deactivates the class, which immediately blocks new participant-token issuance. The backend then calls LiveKit RoomService `DeleteRoom` to remove connected participants and close the SFU room.
- If the SFU cleanup request fails or credentials are unavailable, the LMS class still ends safely and the API returns `mediaRoomClosed: false` so the failure can be surfaced for operational follow-up. An already-absent SFU room is treated as an idempotent cleanup success.
- Integration coverage verifies the end-class request calls `DeleteRoom` for the exact class room and reports successful cleanup.

**Still not complete:** Web and Android are still on P2P clients; there is no LiveKit SDK connection in either classroom yet. The 100-seat room setting is server-side enforcement, not proof of actual capacity. VPS deployment, client migration, attendance integration, Admin participant controls, physical-device testing and 100-participant load testing remain required.


## Implementation progress (11 Dec 2026 — staff participant controls API)

- Added a staff-only LiveKit participant roster endpoint. It revalidates the actor's active database role and assigned-teacher/Admin access before calling RoomService `ListParticipants`.
- The roster exposes only participant identity/display name, join time and publish/subscribe permission state; it is marked `Cache-Control: no-store`. Students are explicitly denied access.
- Added typed Website and Android API-client methods for fetching the SFU roster and granting/revoking student speaking permission. The start/end response types now include LiveKit room mode/capacity and media-room cleanup state.
- Integration tests cover roster authorization and the returned listen-only participant permission state.

**UI and media transport remain incomplete:** neither client currently consumes these new roster methods in a LiveKit classroom screen, and the existing web/Android screens still use P2P. This API foundation is not a claim that the client migration is finished.


## Implementation progress (11 Dec 2026 — Android LiveKit client foundation)

- Added the official LiveKit React Native SDK, matching WebRTC native fork and Expo config plugin versions. The existing P2P WebRTC package is retained during the transition; the LiveKit fork version is pinned to the matching SDK release.
- Registered the LiveKit Expo plugin and `registerGlobals()`. The project already uses `expo-dev-client`; a native development build (not Expo Go) is required to run the SDK.
- The Android app now routes classes marked `livekit` into a separate native LiveKit classroom screen. It obtains the authenticated LMS room token, joins the LMS membership/attendance lease, connects to the SFU, and polls LMS signals for class-end and chat events.
- Teacher/Admin controls include mic/camera toggles, a staff-only participant roster and per-student speaking-permission grant/revoke. Students poll their own server-verified publish permission and only see the microphone toggle after staff approval.
- The LMS join path now distinguishes P2P (six seats) from LiveKit (100 seats), does not create a P2P peer mesh for SFU participants, and keeps the existing attendance heartbeat flow. A rejoining member is checked against the room cap again, preventing a stale membership row from bypassing the 100-seat ceiling.
- The end-class route attempts to delete the SFU room, and typed Website/Android API clients expose the roster, self-permission and speaking-permission endpoints.

**Not yet production-ready:** the website classroom is still P2P; the Android screen has not yet been built into an installable native APK/AAB or tested on a physical device; the LiveKit VPS, DNS/TLS, firewall and private credentials are not provisioned; and 100-participant load testing has not happened. CI and native build validation must pass on the final branch head before this work is considered verified. Do not advertise or enable 100-person production classes until those external checks pass.


## Implementation progress (11 Dec 2026 — teacher large-class launch)

- The Android Staff Dashboard now offers two launch paths for a scheduled internal class: legacy P2P (six total participants) or LiveKit SFU (100 total participants, teacher included).
- The SFU start path updates the LMS booking capacity to 99 learner seats, preserving the teacher as the 100th room participant. The server still independently enforces the exact 100-participant LiveKit room cap.
- An already-active P2P class is not silently converted to SFU from the join button; end/deactivate and relaunch using the large-class option to avoid splitting an existing room across two media transports.
- The Android staff classroom routes into the LiveKit screen when the class is started in SFU mode. Production enablement still depends on the AEC LiveKit VPS and real-device/load-test gates.


## Implementation progress (11 Dec 2026 — website LiveKit client integration)

- Added the pinned `livekit-client@2.25.0` browser SDK to the website production dependencies and lockfile.
- Added a dedicated Web LiveKit classroom. The website first joins the LMS membership/attendance lease, fetches the authenticated five-minute room token, then connects directly to the configured AEC SFU. The API key/secret never reach the browser.
- The website room uses adaptive stream and dynacast, teacher microphone/camera controls, student listen-only mode with server-verified microphone permission, participant roster, staff speaking-permission grant/revoke, class chat, class-ended polling, and explicit leave/end handling.
- Teacher Studio can schedule internal LiveKit classes without external meeting URLs, assigns them to an active course batch, and reserves 99 learner booking seats for 100 total participants including the teacher. Admin-assigned teachers remain validated by the server.
- Student Live Classes now offers an AEC join action for an active LiveKit class after a seat is reserved; the LMS enrollment and batch access check remains authoritative at join time.
- P2P remains a separate legacy six-person option. The new Web LiveKit path is not production-ready until the npm lockfile passes clean install/CI, the configured SFU is reachable, and browser/device tests pass against the real deployment.

## Future self-hosting on the owner's PC (VPS-free option)

The AEC LiveKit SFU may be self-hosted on an owner-managed PC instead of a rented VPS. Keep the LMS API and database on the existing cPanel host; only the real-time audio/video SFU runs on the PC. Website and Android clients continue to use the same authenticated LMS token flow and connect to the configured public WSS endpoint, so the media host can be changed later without redesigning the clients.

This is a future deployment option, not an active server. Before connecting a PC, verify all of the following:

- A dedicated Linux installation (Ubuntu Server is a suitable starting point), supported LiveKit version, adequate CPU/RAM, SSD and cooling.
- A stable public IP or a properly secured reachable ingress path. Confirm the ISP does not place the connection behind CGNAT; if it does, obtain a public IP or choose a supported tunnel/relay design that can carry the required WebRTC media traffic.
- Router port forwarding plus both router and host firewall rules for the exact TCP/UDP ports required by the selected LiveKit configuration. HTTPS/WSS signaling alone is not enough; WebRTC media UDP reachability must also be tested.
- A DNS name such as `live.alomsenglishcenter.com` pointing to the reachable host and a valid TLS certificate. Do not expose the LiveKit API secret or administer the PC through public unauthenticated services.
- Reliable always-on power, internet upload bandwidth, monitoring, backups of configuration, OS security updates and a recovery plan. A home/office PC or broadband link may have less uptime and upload capacity than a datacenter host.
- Measure real CPU, memory, packet loss, RTT, jitter and bitrate under phased tests (20 → 30 → 50 → 100). The room's configured 100-participant limit is not evidence that the PC or internet link can carry 100 people.

Until these checks and the load test pass, keep production LiveKit settings blank and keep the existing safe classroom mode. Never expose the classroom as 100-person-ready based only on PC specifications. Do not use a public STUN-only fallback as a substitute for a properly reachable SFU deployment.

## Connect-later operations guide

For the exact future VPS/DNS/TLS/firewall setup, cPanel environment-variable steps, verification sequence and go-live checklist, see [15-livekit-connect-later-runbook.md](./15-livekit-connect-later-runbook.md). Keep production LiveKit credentials blank until the external media server is ready.
