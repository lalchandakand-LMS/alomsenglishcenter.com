# Addon Manager Architecture

## Goal

Provide one Admin-controlled, optional addon framework for capabilities that require a separate provider or infrastructure. The first integration is Live Class. The core LMS must continue to operate when an addon is disabled, unconfigured, unavailable, or removed.

## Product rules

- Exactly one LMS Admin remains authoritative. Addon installation, configuration, enablement, disablement, and removal are Admin-only operations protected by the existing Admin PIN grant.
- Addons are optional modules, not additional Admin accounts and not a second permission system.
- An addon may expose capabilities only through server-owned routes and explicit client capabilities. Student, Teacher, employee, and Android clients never receive provider API secrets.
- Addon state must not be stored in public `site_settings`. Provider credentials require authenticated encryption at rest and must never be returned by read APIs.
- Disablement must stop new sessions from using that provider while preserving LMS course, enrollment, attendance, and payment history.
- Uninstall must be a safe lifecycle operation: refuse destructive removal while active sessions or retained records depend on the addon; never delete LMS business records.
- Addon UI must distinguish installed, configured, connection-tested, enabled, degraded, and disabled states. A saved configuration is not proof of a working provider.


## Universal addon contract

The framework is provider-neutral. Live Class is the first addon, not the framework's permanent shape. Future addons (for example payment gateways, SMS/email delivery, analytics, storage, marketing integrations, identity providers, or other classroom services) use the same versioned manifest and lifecycle contract.

Every trusted addon manifest declares:
- stable namespaced addon ID, publisher, addon version, and manifest version;
- compatible LMS version range and supported server/web/Android platforms;
- required and optional addon dependencies with version ranges;
- capabilities it contributes and the LMS permission names required to invoke those capabilities;
- typed configuration fields, including which values are secrets;
- explicit permissions it requests, with no implicit Admin or employee grants.

Every provider implementation conforms to a common adapter contract: validate configuration, test connection with a bounded abortable request, optionally report health, and declare whether it can safely be disabled. Provider-specific features stay behind that adapter; core LMS routes and clients consume stable capabilities rather than provider-specific secret/configuration details.

### Universal security and lifecycle rules

- Only compiled/trusted adapters from an explicit server-side allowlist may execute. Never download and evaluate arbitrary JavaScript, plugins, or scripts from provider URLs or uploaded packages.
- Manifest validation rejects duplicate IDs/capabilities, unknown permissions, unsupported manifest versions, incompatible LMS versions, dependency cycles, and missing mandatory dependencies.
- Installation/configuration is separate from enablement. A capability is advertised only when its addon is enabled, compatible, healthy enough for that capability, and all mandatory dependencies are enabled.
- Admin remains the sole authority for installation and configuration. Employee permissions can expose allowed addon capabilities but cannot grant addon installation, secret viewing, or lifecycle administration.
- Addon APIs use a namespaced route boundary and common middleware for authentication, permission checks, Admin PIN on lifecycle mutations, validation, rate limiting, audit events, and safe error redaction.
- Addon-owned tables must be namespaced and migrations versioned. Addons may not alter or delete LMS-owned payment, enrollment, attendance, certificate, student, or course records.
- Disable/uninstall first runs dependency and active-session checks. If another enabled addon depends on it, block or require an explicit safe dependency plan. Preserve audit history and business records.
- Configuration schema is declarative only; never execute manifest-provided code. Secrets are write-only from the API and masked in all Admin list/status responses.
- Capability discovery is the shared contract for web and Android. Clients must not infer provider availability from local config or embed provider credentials.

### Universal addon acceptance tests

For each addon, require manifest/version compatibility, dependency-cycle detection, permission isolation, Admin-PIN enforcement, secret redaction, encryption/tamper rejection, timeout/abort handling, URL/DNS/IP SSRF protections where outbound requests occur, disabled/degraded behavior, audit logging, migration parity on MySQL and SQLite, and safe disable/uninstall behavior. Provider-specific integration and capacity tests are additional gates, not substitutes for the common tests.

## Initial addon catalog

| Addon | Integration mode | Initial scope |
|---|---|---|
| LiveKit SFU | Embedded media | Connect a customer-managed LiveKit VPS; server-side token issuance and room administration |
| Zoom | External meeting link initially | Store/validate meeting URL; embedded SDK is a separate future integration |
| Google Meet | External meeting link initially | Store/validate meeting URL; embedded SDK is a separate future integration |

Do not advertise Zoom or Google Meet link handling as an embedded classroom SDK. Do not claim arbitrary providers are supported until a concrete adapter is implemented and tested.

## Lifecycle and API contract

The Admin Addon Manager should support:
1. List catalog entries and installed/configured state without exposing credentials.
2. Configure an addon with validated provider-specific fields.
3. Test connection without starting a real class or creating persistent production rooms.
4. Enable or disable the addon.
5. View last test result, timestamp, safe error summary, and capability/capacity status.
6. Uninstall only when safe; preserve audit history and LMS records.

All mutations require active Admin role plus the existing Admin PIN grant. Apply rate limits to connection tests. Use strict input validation, bounded network timeouts, and SSRF protections: provider URLs must be HTTPS/WSS, reject localhost/private/link-local/reserved IP destinations, and revalidate resolved addresses at connection time. Never echo submitted secrets in errors or logs.

## Credential protection

- Store encrypted provider credentials in a dedicated addon/provider configuration table, not in `site_settings`.
- Use AES-256-GCM with a unique random nonce per encryption and authenticated ciphertext/tag.
- Derive a purpose-separated encryption key from the server's stable secret using a documented key-derivation context; do not reuse raw session-signing material directly.
- Include an explicit key-rotation and backup/restore procedure before enabling production credential storage. If the encryption key is unavailable or authentication fails, fail closed and require Admin recovery; never silently overwrite ciphertext.
- Return only safe metadata such as `configured`, `secretPresent`, `enabled`, and last test status.

## Live Class adapter behavior

- Keep LMS identity, enrollment, branch authorization, seat claims, attendance, and audit records authoritative in the LMS.
- Resolve the enabled provider server-side for each new class session.
- LiveKit credentials and RoomService calls stay server-side. Issue short-lived, room-scoped media tokens only after the existing LMS membership/seat checks.
- LiveKit's 100-participant target is not production capacity proof. Keep large-room launch disabled until VPS connectivity, explicit room cap, concurrent-room behavior, and staged 20/30/50/100 participant load tests pass.
- If the configured provider is unavailable, fail clearly; do not silently downgrade a 100-seat class to six-person P2P.
- Existing P2P and external-link modes remain available as separate explicit modes.

## Web and Android

- Web Admin owns addon configuration and status.
- Android and web classroom clients consume the same LMS server capability/status responses. No provider secret or Admin configuration payload is bundled in the app.
- Hide or disable addon-specific controls when the addon is not enabled or the account is not authorized.
- Maintain API backward compatibility for current P2P, LiveKit, and external-link flows during migration.

## Delivery phases and acceptance gates

### Phase 1 — framework and secure configuration
- Add addon catalog/state model, migrations for both MySQL and SQLite, server-side lifecycle service, Admin-PIN-protected APIs, audit events, and masked configuration responses.
- Add unit/integration tests for unauthorized access, missing PIN, secret redaction, encryption/decryption, invalid ciphertext, URL validation/SSRF rejection, disabled-addon behavior, and migration parity.
- Do not enable production provider credentials until key management and restore/rotation procedures are documented and tested.

### Phase 2 — LiveKit provider adapter
- Replace environment-only lookup with a backward-compatible provider resolver.
- Add safe connection test using LiveKit RoomService read-only capability where possible, bounded timeout, and no class-room creation.
- Test token issuance, active membership enforcement, room lifecycle, explicit 100-seat cap, and no-secret leakage.

### Phase 3 — Admin Addon Manager UI
- Add an Addons area with install/configure/test/enable/disable/uninstall lifecycle.
- Show accurate provider mode and connection/capacity state.
- Require Admin PIN for every configuration mutation.

### Phase 4 — Android and provider expansion
- Integrate capability/status APIs in Android without embedding credentials.
- Add Zoom/Meet SDKs only as separate scoped work with provider-specific OAuth, security, billing, and platform review.

### Phase 5 — production validation
- Verify VPS TLS, DNS, firewall, UDP/media reachability, TURN where needed, monitoring, backup and rollback.
- Run staged 20, 30, 50, and 100 participant tests and concurrent-room tests.
- Enable 100-seat production mode only after all gates pass.

## Out of scope for this architecture change

- No VPS provisioning, DNS/firewall changes, provider account creation, or production secrets.
- No automatic external social-media publishing.
- No claim that Zoom/Meet are embedded SDK integrations.
- No change to the single-Admin model or employee permission model.

## Implementation status (2026-12-18)

- Added separate SQLite and MySQL tables for addon lifecycle state, encrypted provider configuration payloads, and addon audit events. These tables do not own or cascade-delete LMS course, payment, attendance, or enrollment records.
- Corrected legacy migration baselining so a pre-ledger installation only stamps migrations through the known 025 baseline; later migrations execute normally instead of being silently marked as already applied.
- Added a SQLite migration integration test and retained credential encryption/tamper tests.
- The credential helper is still not connected to an Admin API or UI. No provider credentials should be saved yet. DNS resolution/rebinding checks, bounded provider connection tests, API lifecycle authorization/audit integration, and the Admin UI remain required before runtime use.
