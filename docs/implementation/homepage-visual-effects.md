## Scope
This draft tracks homepage and visual-effects requirements. Existing homepage composition, slider and approved design work must remain intact.

## Acceptance checklist
- [ ] Preserve independent Light Sweep on each homepage card; never replace per-card sweeps with one full-section sweep.
- [ ] Admin can enable/disable and customize effect settings without global CSS overriding per-card settings.
- [ ] Verify border animation, light sweep, glow, hover and motion controls across homepage sections and CRUD-managed content.
- [ ] Verify rounded clipping, animation stacking and reduced-motion behavior.
- [ ] Verify Hero card/badge sweep and slider-adjacent section behavior.
- [ ] Verify Admin Visual Effects Studio and Website/Slider theme settings have clear, non-conflicting ownership.
- [ ] Verify seven Admin module dashboards in Light/Dark mode and Bangla translation where required.
- [ ] Replace remaining window.alert/window.confirm with accessible toast/custom modal flows.
- [ ] Remove duplicate CSS keyframes only after confirming no live references.
- [ ] Add regression tests and visual QA without changing the approved design language.

## Safety
- Preserve the current homepage, slider, glass/neon styling and per-card effect identity.
