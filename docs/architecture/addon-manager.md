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



## Enterprise-level platform capabilities

The intended target is an enterprise-grade addon platform, delivered in controlled phases. The contracts below define the target architecture; a contract or design document is not evidence that its runtime service has already been implemented.

### Registry, package trust, and release channels

- Support official, private/institution-only, and approved third-party registry channels. Every registry entry has a stable addon ID, publisher identity, release channel, compatibility range, and immutable version.
- Packages require a SHA-256 digest and publisher signature verified against a trusted key registry before installation. Key rotation and revocation must be supported. A failed or unknown signature blocks installation.
- Only explicitly trusted, compiled server adapters may execute in the initial architecture. A signed package is not automatically trusted to run arbitrary code. Remote JavaScript evaluation and uploaded executable scripts remain prohibited.
- Separate stable, beta, and private release channels. Admin can pin a known-good version and defer updates.

### Dependency and compatibility engine

- Resolve semantic version constraints, mandatory/optional dependencies, platform support, and LMS version compatibility before installation or update.
- Detect dependency cycles, conflicting capability providers, duplicate IDs, and missing dependencies. Produce a human-readable plan before mutating state.
- Install/update in a staged transaction: validate manifest and signature, calculate plan, take required backup, apply addon-owned migrations, health-check, then activate. If a step fails, restore the prior addon version/state where safe.
- Never cascade an addon uninstall into LMS-owned business records. Block removal when required dependencies, active sessions, or retained records would be orphaned.

### Event, webhook, and background-job engine

- Use versioned event envelopes with event ID, schema version, timestamp, correlation ID, and typed payload.
- Deliver events through a durable queue/outbox pattern; use idempotency keys, bounded retries with exponential backoff, dead-letter handling, per-addon concurrency limits, and delivery audit.
- Webhook signing, timestamp/replay protection, endpoint allowlists, payload size limits, and secret rotation are mandatory. Never include credentials or unnecessary student/payment personal data in event payloads.
- Addons subscribe only to explicitly approved event names and data scopes. Events are not a bypass around LMS authorization or branch/student privacy.

### Runtime isolation and outbound network controls

- The first release uses a trusted adapter allowlist with strict timeouts, response-size limits, concurrency limits, and explicit outbound origin scopes.
- Before any outbound connection, resolve DNS and reject loopback, private, link-local, multicast, reserved, and metadata-service addresses for every resolved IPv4/IPv6 address; pin/validate the destination for the request and re-check redirects. Reject DNS rebinding and unsafe redirects.
- Enforce outbound network policy at connection time, not only by parsing the URL. Validate TLS certificates and hostname. Never allow arbitrary user-supplied callback URLs without the same policy.
- If untrusted third-party code execution is ever introduced, it requires a separate isolated worker/container architecture with OS-level sandboxing, resource quotas, restricted filesystem, denied-by-default egress, and independent security review. It must not run inside the LMS web process.

### Operations, observability, and recovery

- Maintain per-addon health state, last successful check, latency, consecutive failures, sanitized metrics, and actionable alerts.
- Provide correlation IDs across Admin actions, API requests, jobs, events, and provider calls. Redact credentials, tokens, personal data, and payment secrets from logs.
- Add circuit breakers and bounded retries for transient provider failures. A degraded addon must not block unrelated LMS modules.
- Record immutable lifecycle audit events for install, configure, test, enable, disable, update, rollback, and uninstall.
- Support backup/restore drills, encryption-key recovery, signing-key revocation, and addon version rollback. Rollback must not reverse or erase completed LMS payments, attendance, certificates, or enrollment history.

### Admin operations center

The future Admin Addon Dashboard should include catalog/search, installed addons, update plans, dependency graph, permissions requested, configuration wizard, connection tests, health/latency, event delivery/dead-letter status, audit history, version pinning, maintenance-window controls, rollback, and safe uninstall. Employee roles may consume approved capabilities only; the single Admin remains the only addon lifecycle authority.

### Delivery gates

1. Universal contracts, registry, manifest validator, dependency resolver, and MySQL/SQLite migrations.
2. Secure Admin lifecycle APIs, credential vault/key-rotation plan, SSRF-safe outbound client, audit and integration tests.
3. Event/outbox and webhook engine with idempotency, retry, dead-letter, and replay tests.
4. Admin operations center and health/observability.
5. Live Class as the first production adapter; then payment and communication integrations.
6. Signed private/official registry distribution and developer SDK only after the trusted-adapter model and update/rollback process are proven.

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
- Added AES-256-GCM credential encryption with random IVs, authenticated metadata, ciphertext integrity checks, and a purpose-separated key derived from the stable production session secret. Session-secret rotation requires a decrypt/re-encrypt migration before rollout.
- Added DNS resolution checks for all A/AAAA answers, blocking private, reserved, link-local, loopback, and metadata-service address ranges. LiveKit RoomService requests pin the socket to a validated address, use bounded timeouts and response sizes, and do not follow redirects.
- Registered `aec.live-class` as the first optional addon. Admin-PIN-protected APIs can save LiveKit endpoint/API credentials, run a read-only RoomService connection test, view redacted addon metadata and audit history, and change lifecycle state.
- Lifecycle transitions to `tested` or `enabled` are rejected unless a successful provider test and saved provider configuration exist. Connection-test attempts are rate-limited.
- LiveKit classroom token issuance, room creation/deletion, participant roster, and microphone-permission operations now resolve encrypted database credentials only when the addon is enabled. Existing environment-based LiveKit deployments remain backward-compatible only when no database provider configuration has been saved.
- The bilingual Admin Addon Manager UI, including provider configuration and audit-history controls, is included in the consolidated architecture PR #516. It is not yet part of the default branch.
- Zoom/Google Meet connectors, package installation/update/uninstall, signed registry distribution, durable event queues, and production-scale load validation are not implemented by this phase.

## Runtime implementation status

The Admin API exposes a PIN-protected, redacted registry view at
`GET /api/admin/addons`, safe audit history at
`GET /api/admin/addons/:addonId/audit`, an encrypted write-only provider
configuration endpoint at `PUT /api/admin/addons/:addonId/provider-config`,
a bounded connection test at `POST /api/admin/addons/:addonId/test-connection`,
and audited lifecycle transitions at
`PATCH /api/admin/addons/:addonId/lifecycle`. Lifecycle state changes and
their audit events are transactional. The registry and audit responses expose
only safe metadata and never return encrypted credentials or provider secrets.
The first trusted provider implementation is LiveKit for the `aec.live-class`
addon. Its runtime uses the stored credentials only after the addon has passed
a connection test and has been enabled by Admin. Package install/update/uninstall,
a signed remote addon registry, and Zoom/Google Meet adapters remain future work.
