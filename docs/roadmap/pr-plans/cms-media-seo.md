# CMS, media library, page builder and SEO

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Audit existing CMS, Media Library, Slider Studio, Page Builder, navigation and footer CRUD.
- Verify homepage copy/images/sections are editable without replacing the current design.
- Verify SEO metadata for static pages, course categories and course detail routes.
- Confirm Facebook content is curated/selected rather than importing the entire gallery.
- Verify privacy and other static pages remain editable and uploads are validated.

## Acceptance
- Reuse existing settings, APIs and components; do not create parallel CMS stores.
- Admin-only writes, audit logs and upload validation are covered.
- Bilingual and mobile QA plus full CI pass.