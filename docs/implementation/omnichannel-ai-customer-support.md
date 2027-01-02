# Omnichannel AI Customer Support — Implementation Plan

## Current verified baseline

- The application has a student/admin Support Tickets panel with threaded replies, status changes, employee assignment, pagination, and branch-aware assignment options.
- The application has SMS/email communication-campaign database tables and a separate consent-management workflow.
- These existing features are not equivalent to a live omnichannel inbox.
- No verified production adapter/webhook implementation was found for Facebook Messenger, WhatsApp Business, Instagram Messaging, or Telegram.
- No verified public website-chat widget connected to a unified conversation service was found.
- No verified AI response orchestration, product/course knowledge retrieval, lead follow-up scheduler, or channel delivery receipts were found in the inspected implementation.

## Required delivery architecture

1. **Unified conversations**
   - Store canonical conversation and message records independent of provider.
   - Preserve provider, external conversation/message IDs, sender identity, timestamps, delivery state, attachment metadata, and raw-event audit metadata.
   - Make webhook ingestion idempotent and verify provider signatures before accepting events.
   - Enforce branch, employee assignment, and role scope on every read and write.

2. **Channel adapters**
   - Website chat: first-party embeddable widget and authenticated server endpoint.
   - Telegram: bot webhook adapter with secret-token validation.
   - Meta channels: separate Messenger, Instagram Messaging, and WhatsApp Business adapters using approved Meta app permissions, webhook verification, and provider tokens.
   - Do not claim a channel is connected until a real webhook handshake and send/receive round-trip have passed.
   - Never store provider access tokens in browser storage or expose them in API responses.

3. **AI response service**
   - Use only Admin-approved knowledge sources: published courses, current prices, admission rules, branch contacts, schedules, payment instructions, and approved FAQ content.
   - Escalate when confidence is insufficient, a question is sensitive, or an action needs staff authorization.
   - Do not invent prices, discounts, availability, payment status, or admission decisions.
   - Provide human takeover/assignment and pause automation while an employee owns the conversation.
   - Audit model/provider, knowledge references, decision, and response outcome.

4. **Lead capture and follow-up**
   - Capture only necessary lead details and record source channel and consent evidence.
   - Provide per-channel consent and opt-out controls; do not send promotional follow-ups without required consent.
   - Schedule follow-ups with timezone-aware due times, retry limits, quiet hours, cancellation on reply/opt-out, and a visible queue.
   - Prevent duplicate follow-ups with idempotency keys and transactional scheduling.

5. **Admin inbox**
   - Unified inbox filters: channel, branch, status, assigned employee, unread, and date.
   - Conversation timeline, internal notes, assignment, priority, tags, canned replies, AI suggestion/auto-reply mode, and human takeover.
   - Delivery/read/failed states where supported by the provider.
   - Role/permission checks and activity-log entries for configuration, assignment, and manual actions.

6. **Configuration and secrets**
   - Admin-only provider configuration with encrypted-at-rest secrets, masked display, rotation, connection test, and disconnect.
   - Separate development/test and production credentials.
   - Channel readiness: Not configured / Awaiting verification / Connected / Error.
   - Never display a mock provider as a live channel.

## Acceptance tests required before marking complete

- Website chat: anonymous and known-user inbound message, Admin reply, refresh/reconnect, duplicate-event handling, XSS-safe rendering, rate limiting, and mobile layout.
- Telegram: valid/invalid webhook secret, inbound update, outbound reply, duplicate update, and bot-disabled/error handling.
- Meta channels: webhook challenge, signature validation, inbound message, outbound message, provider error, expired token, duplicate event, and permission failure for each enabled channel.
- AI: exact current price answer, published/unpublished course distinction, missing-knowledge escalation, prompt-injection attempt, unsafe/unauthorized action refusal, human takeover, and audit trace.
- Follow-up: consented lead, no-consent lead, opt-out, inbound-reply cancellation, quiet hours, retry cap, duplicate scheduling, and timezone boundary.
- Authorization: non-admin cannot configure providers; employee access follows granular permissions and branch scope.
- Reliability: provider timeouts, webhook retries, idempotency, queue recovery, and no duplicate outbound sends.

## Credentials and external prerequisites

- Meta: Business portfolio, Meta app, required product setup/permissions, verified webhook endpoint, app review where required, and valid Page/WhatsApp assets and tokens.
- WhatsApp: WhatsApp Business Platform setup and approved message templates for applicable outbound business-initiated messages.
- Instagram: eligible professional account and approved messaging permissions.
- Messenger: Facebook Page and approved messaging permissions.
- Telegram: bot created through BotFather and bot token.
- AI: selected model/provider credentials and approved knowledge content.

## Completion policy

The four requested capabilities remain **not complete** until corresponding real channels and end-to-end acceptance tests pass in a configured environment. A UI mock, saved credential form, test stub, or successful build alone is not evidence of live integration. Record completion per channel so missing credentials do not block testing of other channels.
