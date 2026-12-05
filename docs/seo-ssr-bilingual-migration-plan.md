# Public Website SEO, SSR and Bilingual Migration Plan

## Decision and guardrails

The current production application is React 19 + Vite + Express + MySQL. The public interface is mounted as a Vite SPA and `src/App.tsx` parses selected routes into local `activeView` state. The existing Express API, authentication, role portals, database and cPanel Passenger deployment are production-critical and must remain available during the public-site migration.

Build the new public website as an SSR-rendered Next.js application while retaining the existing Express LMS API and MySQL data model. Do not replace the LMS backend or move databases as part of the public rendering migration. The public Next.js app must consume the existing API through a same-origin, server-only API client where possible. Keep authenticated learner/admin experiences functional until each is deliberately migrated; do not silently redirect or remove them.

## URL contract

Use locale-prefixed canonical paths:
- `/bn/` and `/en/` — localized homepages
- `/{locale}/courses/` — course catalogue
- `/{locale}/courses/{courseSlug}/` — course detail
- `/{locale}/book-store/` and `/{locale}/books/{bookSlug}/` — store and book detail
- `/{locale}/certificates/` and `/{locale}/certificates/{certificateId}/` — verification
- `/{locale}/blog/` and `/{locale}/blog/{articleSlug}/` — blog
- `/{locale}/teachers/` and `/{locale}/teachers/{teacherSlug}/` — teacher directory and profiles

Keep existing LMS deep links and API routes compatible during transition. Add permanent redirects only after route equivalence and canonical behavior are tested. Every indexable page needs a stable slug, locale-specific metadata, canonical URL, reciprocal hreflang, Open Graph metadata and appropriate JSON-LD. Generate XML sitemap entries only for published, indexable content. Never expose private course lessons, student records or unpublished content to crawlers.

## SSR framework integration

- Build a dedicated Next.js public frontend in an isolated workspace/package first; do not convert the current root app in-place before compatibility is proven.
- Preserve the current Express API and mount it behind the same origin. Confirm cPanel Passenger startup, Node version, memory, build output and routing constraints in a deployment spike before choosing the final process topology.
- Avoid running two independent public servers on the same port. A custom Next server may mount the Express API only after a tested compatibility spike; otherwise use a documented same-origin proxy/rewrite supported by the host.
- Reuse shared TypeScript domain types and validated API response schemas. Avoid duplicating pricing, enrollment, payment or authorization rules in the public frontend.
- Keep the current SPA available behind a rollback switch until SSR routes pass smoke tests.

## Bilingual content

- Locale is determined by URL, never only localStorage.
- All public navigation, buttons, course cards, metadata, forms, validation, empty states, FAQs and footer copy must be translated.
- Course and article content needs explicit Bengali and English fields; do not machine-fill missing translations silently.
- Language switch preserves the equivalent page/slug when available and falls back to the locale homepage when no translation exists.
- Set the document `lang` attribute and generate reciprocal hreflang links.

## Trust and content integrity

- Do not publish unverified hotline numbers, branch addresses, teacher identities, classroom images, student testimonials, scores or results.
- Keep unknown organization contact/address fields out of structured data. Add them only after the owner supplies verified details.
- Use only AEC-owned or properly licensed media and testimonials with consent.
- Admin CMS should control public content, SEO fields, locale variants, publication status and media alt text.

## SEO and performance acceptance

- Server response contains meaningful page-specific HTML before client JavaScript runs.
- Each public route returns the correct HTTP status (200, 404, 301/308) and unique title/description.
- Validate canonical/hreflang reciprocity, sitemap coverage, robots rules, JSON-LD validity and noindex behavior for private routes.
- Core Web Vitals: optimize LCP, CLS and INP; responsive images, font loading and route-level code splitting.
- Search Console verification and indexing checks after production release.

## Delivery phases

1. Audit routes, content model, API contracts, deployment topology, SEO and existing workflows.
2. Implement and test Next.js/cPanel SSR deployment spike without changing production routing.
3. Add locale-aware public shell, route map, metadata and server-side API access.
4. Migrate home, catalogue, course detail, store, certificate and blog routes.
5. Add bilingual CMS fields and admin workflows; preserve existing LMS panels.
6. Add payment/OTP/video integrations only through provider-backed sandbox testing and secure server-side callbacks.
7. Add testimonial/result gallery with consent and evidence checks; plan native mobile apps after responsive/PWA parity.
8. Run full CI, accessibility, SEO, security, regression and production smoke tests; deploy with backup and rollback.

## Explicit non-goals

- No claim of pixel-identical copying of another company's proprietary assets or content.
- No invented contact details, locations, student outcomes or reviews.
- No payment provider marked live until merchant credentials, callback verification and reconciliation tests are configured.
- No DRM guarantee: signed URLs reduce sharing but do not prevent all screen recording.
- No offline download of protected videos without a provider-supported licensing design.

## Current first-pass findings

- `package.json` confirms React 19, Vite 6, Express 4 and MySQL support; there is no Next.js dependency yet.
- `src/App.tsx` uses `parseInitialAppRoute`, `activeView` and local state for navigation.
- `src/i18n/translations.ts` contains Bengali and English UI dictionaries, but locale selection currently persists in localStorage and is not a complete URL-based content system.
- `index.html` contained a placeholder telephone and Uttara address in EducationalOrganization JSON-LD; these were removed from the migration branch rather than publishing unverified business details.
- The bilingual campus copy contained Uttara, Panthapath and Mirpur-10 claims; these were replaced with neutral copy pending verified AEC campus details.
- Existing Express routes and LMS roles are retained as the source of truth for authentication, course access and student data.
