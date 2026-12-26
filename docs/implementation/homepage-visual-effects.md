## Scope
Track homepage visual-effects requirements while preserving the current homepage composition, slider and approved design.

## Acceptance checklist
- [x] Preserve independent Light Sweep on each homepage card; PR #765 removes the global pseudo-element background/blur override that erased per-card gradients.
- [x] Keep Admin-controlled timing, direction and per-card stagger while retaining each card's CMS/theme sweep appearance; regression test added in PR #765.
- [ ] Verify border animation, light sweep, glow, hover and motion controls across homepage sections and CRUD-managed content.
- [ ] Verify rounded clipping, animation stacking and reduced-motion behavior.
- [ ] Verify Hero card/badge sweep and slider-adjacent section behavior.
- [ ] Verify Admin Visual Effects Studio and Website/Slider theme settings have clear, non-conflicting ownership.
- [ ] Verify seven Admin module dashboards in Light/Dark mode and Bangla translation where required.
- [ ] Replace remaining native alert/confirm flows with accessible toast/custom modal flows after locating and testing each live call site.
- [ ] Remove duplicate CSS keyframes only after confirming no live references.
- [x] Add regression coverage for the global Light Sweep override; PR #765 passed LMS CI and Native Android workspace checks and was merged.
- [x] PR #765 merge commit 1380cfc4 deployed to cPanel successfully.

## Safety
- Preserve the current homepage, slider, glass/neon styling and per-card effect identity.
- Do not replace card-level effects with one section-wide sweep.
