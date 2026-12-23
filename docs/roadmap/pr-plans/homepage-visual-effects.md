# Homepage premium cards and visual effects

Tracking plan only; implementation is not included in this PR.

## Remaining scope
- Audit all homepage card families for consistent thin glass borders and per-card light sweep.
- Verify admission badge, Campus Notice and Batch Update effects; keep footer sweep disabled.
- Add Admin controls for section-level effect enable/disable and supported custom settings.
- Check hero slider, desktop/tablet/mobile breakpoints, reduced-motion behavior and light/dark themes.
- Preserve the existing homepage layout and content.

## Acceptance
- Effects are independently controlled per section/card and fail safely when disabled.
- No clipping, horizontal overflow or visual regression.
- Automated responsive tests plus manual device screenshots/sign-off.