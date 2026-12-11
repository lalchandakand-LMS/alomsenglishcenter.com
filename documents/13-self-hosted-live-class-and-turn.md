# AEC Self-Hosted Live Classroom and TURN Relay

This guide configures the optional AEC-owned TURN relay used by the website and Android app. The LMS application remains the scheduler, authentication authority, signaling service, attendance recorder, and classroom controller. Media is exchanged with WebRTC; coturn relays media only when a direct peer connection cannot be established.

## Current application behavior

- The Express API issues short-lived, per-user TURN credentials from `AEC_TURN_URLS` and `AEC_TURN_SHARED_SECRET`.
- The shared secret is used only on the server. It must never be placed in browser code, the Android app, Git, or a public environment file.
- Both website and Android clients consume the `iceServers` returned by the authenticated classroom join endpoint.
- If TURN is not configured, the API currently returns a public STUN fallback. This is not a hosted classroom service, but it does use an external STUN endpoint for NAT discovery.
- The current cPanel P2P room is limited to six connected participants. This is not an SFU and does not scale like a media server; each participant sends media to peers.

## Hosting requirement

Use a separate VPS or managed server that supports UDP and TCP ports. Do not assume a shared cPanel account can host coturn: many shared hosts do not permit binding public UDP relay ports or configuring the required firewall/NAT rules. The LMS can remain on Web Host BD cPanel while coturn runs on an institution-controlled VPS.

Choose a dedicated hostname such as `turn.alomsenglishcenter.com`, point its DNS A/AAAA record to the relay server, and install a valid TLS certificate for that hostname.

## coturn configuration

Install coturn using the operating system's trusted package manager. Create a private configuration file such as `/etc/turnserver.conf` and restrict it to root-readable permissions.

Example configuration (replace the hostname, IP and certificate paths with the actual VPS values):

```ini
listening-port=3478
tls-listening-port=5349
fingerprint
use-auth-secret
static-auth-secret=REPLACE_WITH_A_LONG_RANDOM_SECRET
realm=turn.alomsenglishcenter.com
server-name=turn.alomsenglishcenter.com
no-multicast-peers
no-loopback-peers
stale-nonce=600
total-quota=200
user-quota=8
min-port=49160
max-port=49200
cert=/etc/letsencrypt/live/turn.alomsenglishcenter.com/fullchain.pem
pkey=/etc/letsencrypt/live/turn.alomsenglishcenter.com/privkey.pem
# Set the actual public/private mapping when the VPS is behind NAT:
# external-ip=PUBLIC_IP/PRIVATE_IP
```

Generate a strong secret on the VPS (do not paste it into a chat or commit it):

```bash
openssl rand -hex 32
```

Use that exact secret for coturn's `static-auth-secret` and the private Node.js environment variable `AEC_TURN_SHARED_SECRET`. Ensure the coturn service account can read the certificate and private key. Run coturn as a dedicated unprivileged service account where supported.

## Firewall

Allow inbound:
- UDP 3478 and TCP 3478 for TURN/STUN.
- TCP 5349 for TURN over TLS.
- UDP 49160-49200 for the configured relay allocation range.

Allow the corresponding return traffic. If the VPS provider has a separate cloud firewall/security group, configure the same ports there. Keep the relay range narrow but large enough for the expected concurrent allocations; revisit capacity before increasing class sizes.

## cPanel Node.js environment

Set these values in the cPanel Node.js application's environment variables (not in a committed `.env` file):

```ini
AEC_STUN_URLS=stun:turn.alomsenglishcenter.com:3478
AEC_TURN_URLS=turn:turn.alomsenglishcenter.com:3478?transport=udp,turn:turn.alomsenglishcenter.com:3478?transport=tcp,turns:turn.alomsenglishcenter.com:5349?transport=tcp
AEC_TURN_SHARED_SECRET=THE_SAME_PRIVATE_RANDOM_SECRET
```

Restart the Node.js application after changing environment variables. Do not expose `AEC_TURN_SHARED_SECRET` through `VITE_`, `EXPO_PUBLIC_`, frontend config, API responses, logs, screenshots, or support messages. The API should expose only short-lived TURN username/credential pairs to an authenticated classroom participant.

## Verification checklist

1. Confirm coturn is running and listening on the configured ports.
2. Confirm DNS resolves to the relay VPS and the TLS certificate is valid.
3. Confirm the firewall allows the configured listener and relay range.
4. Join a scheduled P2P class as an assigned teacher and as an enrolled student.
5. Inspect the authenticated join response: it should contain TURN URLs and a short-lived username/credential, but never the shared secret.
6. Use the WebRTC Trickle ICE test page from a device on mobile data and another on a separate Wi-Fi network. Verify that a `relay` candidate is gathered and that a TURN-only test can establish connectivity.
7. Test browser-to-browser, Android-to-browser and Android-to-Android calls on different networks; test mute, camera, chat, leave, end-class and attendance.
8. Check coturn logs and resource usage during a multi-participant test. Do not treat a successful STUN candidate as proof that TURN relay works.

## Important limitations and release gate

- TURN hosting, DNS, TLS, firewall rules and secret provisioning are infrastructure tasks; they cannot be completed by a source-code commit alone.
- No production TURN hostname, credentials, VPS, or firewall access is currently provisioned by this repository change.
- The current P2P classroom limit remains six connected participants. For larger classes or lecture-style one-to-many streaming, plan a self-hosted SFU/media server and load testing; coturn alone does not provide an SFU.
- Keep the classroom feature marked as not production-verified until the network/device checklist above passes.
