import type { VisualEffectsSettings } from '../types/lms';

const defaults: VisualEffectsSettings = {
  enabled: true, homepageEnabled: true, adminEnabled: true, crudEnabled: true,
  lightSweepEnabled: true, borderGlowEnabled: true, hoverGlowEnabled: true,
  pulseEnabled: false, desktopEnabled: true, mobileEnabled: true,
  homepageCardsEnabled: true, homepageSectionsEnabled: true, adminCardsEnabled: true,
  crudFormsEnabled: true, crudTablesEnabled: true, crudButtonsEnabled: true, crudFieldsEnabled: true,
  sweepStyle: 'beam', borderStyle: 'glow',
  sweepColor: '#ff9b45', borderColor: '#fb923c', glowColor: '#f97316',
  intensity: 65, speedMs: 6400, staggerMs: 720, borderWidth: 1.5, direction: 'ltr',
};

function safeHex(value: string | undefined, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function rgba(hex: string, alpha: number): string {
  const value = safeHex(hex, '#ff9b45').slice(1);
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function VisualEffectsRuntime({ settings }: { settings?: Partial<VisualEffectsSettings> }) {
  const value = { ...defaults, ...(settings || {}) };
  const intensity = Math.max(0, Math.min(100, Number(value.intensity) || 0));
  const alpha = intensity / 100;
  const sweep = safeHex(value.sweepColor, defaults.sweepColor);
  const border = safeHex(value.borderColor, defaults.borderColor);
  const glow = safeHex(value.glowColor, defaults.glowColor);
  const speed = Math.max(1800, Math.min(12000, Number(value.speedMs) || defaults.speedMs));
  const stagger = Math.max(150, Math.min(2400, Number(value.staggerMs) || defaults.staggerMs));
  const width = Math.max(1, Math.min(4, Number(value.borderWidth) || defaults.borderWidth));
  const direction = value.direction === 'rtl' ? 'reverse' : 'normal';
  const sweepBackground = value.sweepStyle === 'line'
    ? `linear-gradient(90deg, transparent 0%, ${rgba(sweep, alpha * .08)} 46%, ${rgba(sweep, alpha * .9)} 50%, ${rgba(sweep, alpha * .08)} 54%, transparent 100%)`
    : value.sweepStyle === 'soft'
      ? `linear-gradient(90deg, transparent 0%, ${rgba(sweep, alpha * .05)} 18%, ${rgba(sweep, alpha * .35)} 50%, ${rgba(sweep, alpha * .05)} 82%, transparent 100%)`
      : `linear-gradient(90deg, transparent 0%, ${rgba(sweep, alpha * .12)} 18%, ${rgba(sweep, alpha * .72)} 50%, ${rgba(sweep, alpha * .12)} 82%, transparent 100%)`;
  const borderAnimation = value.borderStyle === 'solid' ? 'none'
    : value.borderStyle === 'gradient' || !value.pulseEnabled ? `aec-ve-border-flow ${Math.max(2800, speed)}ms ease-in-out infinite`
      : `aec-ve-border-glow ${Math.max(2600, speed)}ms ease-in-out infinite`;

  const sectionOverridesCss = Object.entries(value.homepageSectionOverrides || {}).map(([sectionId, rawOverride]) => {
    if (!/^[a-zA-Z0-9:_-]{1,120}$/.test(sectionId)) return '';
    const override = rawOverride || {};
    const selector = `[data-aec-ve-home="true"] [data-aec-home-section="${sectionId}"]`;
    if (override.enabled === false) {
      return `
        ${selector} { border-color: transparent !important; box-shadow: none !important; animation: none !important; }
        ${selector}::after { content: none !important; animation: none !important; }
      `;
    }
    const localIntensity = Math.max(0, Math.min(100, Number(override.intensity ?? value.intensity) || 0));
    const localAlpha = localIntensity / 100;
    const localBorder = safeHex(override.borderColor, border);
    const localGlow = safeHex(override.glowColor, glow);
    const localSweep = safeHex(override.sweepColor, sweep);
    const baseWidth = Math.max(0, Math.min(8, Number(override.borderWidth ?? value.borderWidth) || 0));
    const sideWidth = (side: 'Top' | 'Right' | 'Bottom' | 'Left') => {
      const raw = override[`border${side}Width` as keyof typeof override];
      const parsed = Number(raw ?? baseWidth);
      return Math.max(0, Math.min(8, Number.isFinite(parsed) ? parsed : baseWidth));
    };
    const topWidth = sideWidth('Top');
    const rightWidth = sideWidth('Right');
    const bottomWidth = sideWidth('Bottom');
    const leftWidth = sideWidth('Left');
    const localSpeed = Math.max(1800, Math.min(12000, Number(override.speedMs ?? value.speedMs) || speed));
    const localDirection = (override.direction ?? value.direction) === 'rtl' ? 'reverse' : 'normal';
    const borderEnabled = override.borderEnabled !== false;
    const sweepEnabled = override.lightSweepEnabled !== false && value.lightSweepEnabled;
    const hoverEnabled = override.hoverGlowEnabled !== false && value.hoverGlowEnabled;
    const localBorderStyle = override.borderStyle ?? value.borderStyle;
    const localSweepStyle = override.sweepStyle ?? value.sweepStyle;
    const borderMotion = localBorderStyle === 'solid' ? 'none'
      : override.pulseEnabled ?? value.pulseEnabled
        ? `aec-ve-border-glow ${localSpeed}ms ease-in-out infinite`
        : `aec-ve-border-flow ${localSpeed}ms ease-in-out infinite`;
    const sweepGradient = localSweepStyle === 'line'
      ? `linear-gradient(90deg, transparent, ${rgba(localSweep, localAlpha * .85)}, transparent)`
      : localSweepStyle === 'soft'
        ? `linear-gradient(90deg, transparent, ${rgba(localSweep, localAlpha * .28)}, transparent)`
        : `linear-gradient(90deg, transparent, ${rgba(localSweep, localAlpha * .62)}, transparent)`;
    return `
      ${selector} {
        position: relative;
        isolation: isolate;
        border-style: solid !important;\n        border-width: ${borderEnabled ? `${topWidth}px ${rightWidth}px ${bottomWidth}px ${leftWidth}px` : '0'} !important;\n        border-color: ${borderEnabled ? rgba(localBorder, localAlpha * .72) : 'transparent'} !important;
        ${borderEnabled && localBorderStyle === 'gradient' ? `border-image: linear-gradient(125deg, ${localBorder}, ${localSweep}, ${localGlow}) 1 !important;` : ''}
        animation: ${borderEnabled && value.borderGlowEnabled ? borderMotion : 'none'} !important;
        box-shadow: ${borderEnabled ? `0 0 0 1px ${rgba(localBorder, localAlpha * .12)}, 0 0 ${Math.round(8 + localAlpha * 22)}px ${rgba(localGlow, localAlpha * .18)}` : 'none'} !important;
        --aec-ve-section-sweep-gradient: ${sweepGradient};
      }
      ${selector}::after {
        content: ${sweepEnabled ? '""' : 'none'} !important;
        position: absolute !important;
        z-index: 4 !important;
        top: 0 !important;
        bottom: 0 !important;
        left: -38% !important;
        width: ${localSweepStyle === 'line' ? '16%' : localSweepStyle === 'soft' ? '42%' : '28%'} !important;
        pointer-events: none !important;
        background: var(--aec-ve-section-sweep-gradient) !important;
        filter: blur(${localSweepStyle === 'line' ? 1 : localSweepStyle === 'soft' ? 8 : 4}px) !important;
        opacity: ${(localAlpha * (localSweepStyle === 'soft' ? .55 : .78)).toFixed(2)} !important;
        transform: skewX(-18deg) !important;
        animation: ${sweepEnabled ? `aec-ve-section-sweep ${localSpeed}ms ease-in-out infinite ${localDirection}` : 'none'} !important;
      }
      ${hoverEnabled ? `${selector}:hover { box-shadow: 0 0 0 1px ${rgba(localBorder, localAlpha * .5)}, 0 0 ${Math.round(12 + localAlpha * 28)}px ${rgba(localGlow, localAlpha * .28)} !important; }` : ''}
      @media (max-width: 767px) {
        [data-aec-ve-mobile="false"] ${selector}::after { animation: none !important; opacity: 0 !important; }
      }
      @media (min-width: 768px) {
        [data-aec-ve-desktop="false"] ${selector}::after { animation: none !important; opacity: 0 !important; }
      }
    `;
  }).join('\n');

  const css = `
    @keyframes aec-ve-section-sweep {
      0%, 12% { transform: translate3d(-150%,0,0) skewX(-18deg); opacity: 0; }
      24% { opacity: .9; }
      68%, 100% { transform: translate3d(520%,0,0) skewX(-18deg); opacity: 0; }
    }
    @keyframes aec-ve-border-glow {
      0%,100% { box-shadow: inset 0 0 0 1px ${rgba(border, alpha * .42)}, 0 0 ${Math.round(10 + alpha * 18)}px ${rgba(glow, alpha * .16)}; }
      50% { box-shadow: inset 0 0 0 1px ${rgba(border, alpha)}, 0 0 ${Math.round(18 + alpha * 30)}px ${rgba(glow, alpha * .34)}; }
    }
    @keyframes aec-ve-border-flow {
      0%,100% { filter: brightness(.92); }
      50% { filter: brightness(${(1 + alpha * .55).toFixed(2)}); }
    }
    @keyframes aec-ve-form-sweep {
      0%,15% { transform: translate3d(-125%,0,0) skewX(-18deg); opacity:0; }
      25% { opacity:${(alpha * .32).toFixed(2)}; }
      60%,100% { transform: translate3d(125%,0,0) skewX(-18deg); opacity:0; }
    }
    @keyframes aec-ve-table-sweep {
      0%,15% { background-position: -140% 0; }
      60%,100% { background-position: 140% 0; }
    }
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-glass-card::after,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-program-card::after,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-course-card::after,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-notice-update-card::after,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-magic-bento-card::after,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-classroom-feature-card::after {
      /* Homepage sweep appearance is owned by Website & Slider > Colors & Spotlight.
         Keep only the global direction and per-card stagger overrides here. */
      animation-delay: calc(var(--aec-home-card-index, 0) * ${stagger}ms) !important;
      animation-direction: ${direction} !important;
    }
    [data-aec-ve-home="false"] .aec-home-effects .aec-glass-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-glass-card::after,
    [data-aec-ve-home="false"] .aec-home-effects .aec-program-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-program-card::after,
    [data-aec-ve-home="false"] .aec-home-effects .aec-course-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-course-card::after,
    [data-aec-ve-home="false"] .aec-home-effects .aec-notice-update-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-notice-update-card::after,
    [data-aec-ve-home="false"] .aec-home-effects .aec-magic-bento-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-magic-bento-card::after,
    [data-aec-ve-home="false"] .aec-home-effects .aec-classroom-feature-card::after,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-classroom-feature-card::after {
      animation: none !important; opacity: 0 !important;
    }
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-glass-card::after,
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-program-card::after,
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-course-card::after,
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-notice-update-card::after,
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-magic-bento-card::after,
    [data-aec-ve-sweep="false"] .aec-home-effects .aec-classroom-feature-card::after {
      animation: none !important; opacity: 0 !important;
    }
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-glass-card,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-program-card,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-course-card,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-notice-update-card,
    [data-aec-ve-home="true"][data-aec-ve-home-sections="true"][data-aec-ve-border="true"] .aec-home-effects [data-aec-home-section] {
      border-color: ${rgba(border, alpha * .42)} !important;
      border-width: ${width}px !important;
      animation: ${value.borderGlowEnabled ? borderAnimation : "none"} !important;
      box-shadow: 0 0 0 1px ${rgba(border, alpha * .10)}, 0 0 ${Math.round(8 + alpha * 14)}px ${rgba(glow, alpha * .10)} !important;
    }
    [data-aec-ve-home="true"][data-aec-ve-home-sections="true"][data-aec-ve-border="true"] .aec-home-effects .aec-custom-home-section {
      border-width: ${width}px !important;
      border-color: ${rgba(border, alpha * .7)} !important;
      animation: ${value.borderGlowEnabled ? borderAnimation : 'none'} !important;
    }
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-glass-card::before,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-program-card::before,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-course-card::before,
    [data-aec-ve-home="true"][data-aec-ve-home-cards="true"][data-aec-ve-border="true"] .aec-home-effects .aec-notice-update-card::before,
    [data-aec-ve-home="true"][data-aec-ve-home-sections="true"][data-aec-ve-border="true"] .aec-home-effects .aec-custom-home-section::before {
      padding: ${width}px !important;
      background: linear-gradient(145deg, ${rgba(border, alpha)}, ${rgba(sweep, alpha * .8)} 48%, ${rgba(glow, alpha)}) !important;
      animation: ${borderAnimation};
    }
    [data-aec-ve-home="true"][data-aec-ve-border="false"] .aec-home-effects .aec-glass-card::before,
    [data-aec-ve-home="true"][data-aec-ve-border="false"] .aec-home-effects .aec-program-card::before,
    [data-aec-ve-home="true"][data-aec-ve-border="false"] .aec-home-effects .aec-course-card::before,
    [data-aec-ve-home="true"][data-aec-ve-border="false"] .aec-home-effects .aec-notice-update-card::before,
    [data-aec-ve-home="true"][data-aec-ve-home-sections="false"] .aec-home-effects .aec-custom-home-section,
    [data-aec-ve-home="true"][data-aec-ve-home-sections="false"] .aec-home-effects .aec-custom-home-section::before,
    [data-aec-ve-home="true"][data-aec-ve-border="false"] .aec-home-effects .aec-custom-home-section::before {
      animation: none !important;
    }
    [data-aec-ve-admin="true"][data-aec-ve-admin-cards="true"][data-aec-ve-border="true"] .aec-admin-reference-theme section[class*="rounded"][class*="border"],
    [data-aec-ve-admin="true"][data-aec-ve-admin-cards="true"][data-aec-ve-border="true"] .aec-admin-reference-theme article[class*="rounded"][class*="border"] {
      border-color: ${rgba(border, alpha * .48)} !important;
      ${value.borderGlowEnabled ? `animation: ${borderAnimation};` : ''}
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-forms="true"][data-aec-ve-border="true"] .aec-admin-reference-theme form,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-border="true"] .aec-admin-reference-theme table,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-border="true"] .aec-admin-reference-theme [role="table"],
    [data-aec-ve-crud="true"][data-aec-ve-admin-cards="true"][data-aec-ve-border="true"] .aec-admin-reference-theme [data-aec-crud-card] {
      border-color: ${rgba(border, alpha * .65)} !important;
      box-shadow: 0 0 0 ${Math.max(1, width)}px ${rgba(border, alpha * .12)}, 0 0 ${Math.round(10 + alpha * 22)}px ${rgba(glow, alpha * .14)} !important;
      transition: border-color .25s ease, box-shadow .25s ease, filter .25s ease;
      position: relative;
      isolation: isolate;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-sweep="true"] .aec-admin-reference-theme table,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-sweep="true"] .aec-admin-reference-theme [role="table"] {
      background-image: linear-gradient(105deg, transparent 0%, ${rgba(sweep, alpha * .06)} 42%, ${rgba(sweep, alpha * .18)} 50%, transparent 58%, transparent 100%);
      background-size: 240% 100%;
      background-repeat: no-repeat;
      animation: ${value.lightSweepEnabled ? `aec-ve-table-sweep ${speed}ms ease-in-out infinite ${direction}` : 'none'};
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="false"] .aec-admin-reference-theme table,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="false"] .aec-admin-reference-theme [role="table"],
    [data-aec-ve-crud="true"][data-aec-ve-sweep="false"] .aec-admin-reference-theme table,
    [data-aec-ve-crud="true"][data-aec-ve-sweep="false"] .aec-admin-reference-theme [role="table"] {
      background-image: none !important;
      animation: none !important;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-forms="true"][data-aec-ve-sweep="true"] .aec-admin-reference-theme form::after,
    [data-aec-ve-crud="true"][data-aec-ve-admin-cards="true"][data-aec-ve-sweep="true"] .aec-admin-reference-theme [data-aec-crud-card]::after {
      content: "";
      position: absolute;
      z-index: 0;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
      background: ${sweepBackground};
      transform: translate3d(-125%,0,0) skewX(-18deg);
      animation: ${value.lightSweepEnabled ? `aec-ve-form-sweep ${speed}ms ease-in-out infinite` : 'none'};
      opacity: ${value.lightSweepEnabled ? 1 : 0};
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-forms="false"] .aec-admin-reference-theme form::after,
    [data-aec-ve-crud="true"][data-aec-ve-sweep="false"] .aec-admin-reference-theme form::after,
    [data-aec-ve-crud="true"][data-aec-ve-admin-cards="false"] .aec-admin-reference-theme [data-aec-crud-card]::after,
    [data-aec-ve-crud="true"][data-aec-ve-sweep="false"] .aec-admin-reference-theme [data-aec-crud-card]::after {
      animation: none !important; opacity: 0 !important;
    }
    [data-aec-ve-crud="true"] .aec-admin-reference-theme form > *,
    [data-aec-ve-crud="true"] .aec-admin-reference-theme [data-aec-crud-card] > * { position: relative; z-index: 1; }
    [data-aec-ve-home="true"][data-aec-ve-hover="true"] .aec-home-effects .aec-glass-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="true"] .aec-home-effects .aec-program-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="true"] .aec-home-effects .aec-course-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="true"] .aec-home-effects .aec-notice-update-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="true"] .aec-home-effects .aec-custom-home-section:hover {
      box-shadow: inset 0 1px 0 rgba(255,255,255,.34), inset 0 0 26px ${rgba(sweep, alpha * .07)}, 0 24px 42px rgba(0,0,0,.52), 0 0 26px ${rgba(glow, alpha * .28)} !important;
      filter: brightness(1.025);
    }
    [data-aec-ve-home="true"][data-aec-ve-hover="false"] .aec-home-effects .aec-glass-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="false"] .aec-home-effects .aec-program-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="false"] .aec-home-effects .aec-course-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="false"] .aec-home-effects .aec-notice-update-card:hover,
    [data-aec-ve-home="true"][data-aec-ve-hover="false"] .aec-home-effects .aec-custom-home-section:hover {
      filter: none;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 24px 42px rgba(0,0,0,.52) !important;
    }
    [data-aec-ve-admin="true"][data-aec-ve-crud-buttons="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme button:not(:disabled):hover {
      filter: brightness(1.08);
      box-shadow: 0 0 0 1px ${rgba(border, alpha * .7)}, 0 0 ${Math.round(8 + alpha * 18)}px ${rgba(glow, alpha * .32)} !important;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme table tbody tr:hover,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme [role="table"] [role="row"]:hover {
      filter: drop-shadow(0 0 8px ${rgba(glow, alpha * .24)});
    }
    [data-aec-ve-admin="true"][data-aec-ve-crud-fields="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme input:focus,
    [data-aec-ve-admin="true"][data-aec-ve-crud-fields="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme select:focus,
    [data-aec-ve-admin="true"][data-aec-ve-crud-fields="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme textarea:focus {
      outline: none;
      border-color: ${border} !important;
      box-shadow: 0 0 0 2px ${rgba(border, alpha * .2)}, 0 0 ${Math.round(8 + alpha * 16)}px ${rgba(glow, alpha * .24)} !important;
    }
    [data-aec-ve-admin="true"][data-aec-ve-border="false"] .aec-admin-reference-theme section[class*="rounded"][class*="border"],
    [data-aec-ve-admin="true"][data-aec-ve-border="false"] .aec-admin-reference-theme article[class*="rounded"][class*="border"] {
      animation: none !important;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-buttons="true"][data-aec-ve-hover="true"] .aec-admin-reference-theme button:not(:disabled):hover {
      border-color: ${border} !important;
      box-shadow: 0 0 0 1px ${rgba(border, alpha * .45)}, 0 0 ${Math.round(8 + alpha * 18)}px ${rgba(glow, alpha * .28)} !important;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-buttons="false"] .aec-admin-reference-theme button:not(:disabled):hover {
      filter: none !important; box-shadow: none !important;
    }
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-border="true"] .aec-admin-reference-theme table,
    [data-aec-ve-crud="true"][data-aec-ve-crud-tables="true"][data-aec-ve-border="true"] .aec-admin-reference-theme [role="table"] {
      border-color: ${rgba(border, alpha * .65)} !important;
      box-shadow: 0 0 0 ${Math.max(1, width)}px ${rgba(border, alpha * .12)}, 0 0 ${Math.round(8 + alpha * 18)}px ${rgba(glow, alpha * .12)} !important;
    }
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-glass-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-program-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-course-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-notice-update-card { animation: none !important; }
    [data-aec-ve-home-sections="false"] .aec-home-effects .aec-custom-home-section { border-color: transparent !important; box-shadow: none !important; }
    [data-aec-ve-admin-cards="false"] .aec-admin-reference-theme section[class*="rounded"][class*="border"],
    [data-aec-ve-admin-cards="false"] .aec-admin-reference-theme article[class*="rounded"][class*="border"] { animation: none !important; box-shadow: none !important; }
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-glass-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-program-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-course-card,
    [data-aec-ve-home-cards="false"] .aec-home-effects .aec-notice-update-card {
      border-color: inherit !important; box-shadow: none !important;
    }
    [data-aec-ve-home-sections="false"] .aec-home-effects [data-aec-home-section] {
      border-color: transparent !important; box-shadow: none !important; animation: none !important;
    }
    @media (max-width: 767px) {
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-glass-card::after,
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-program-card::after,
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-course-card::after,
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-notice-update-card::after,
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-magic-bento-card::after,
      [data-aec-ve-mobile="false"] .aec-home-effects .aec-classroom-feature-card::after,
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme form::after,
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme [data-aec-crud-card]::after,
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme table,
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme [role="table"],
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme section[class*="rounded"][class*="border"],
      [data-aec-ve-mobile="false"] .aec-admin-reference-theme article[class*="rounded"][class*="border"] { animation: none !important; }
    }
    @media (min-width: 768px) {
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-glass-card::after,
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-program-card::after,
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-course-card::after,
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-notice-update-card::after,
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-magic-bento-card::after,
      [data-aec-ve-desktop="false"] .aec-home-effects .aec-classroom-feature-card::after,
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme form::after,
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme [data-aec-crud-card]::after,
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme table,
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme [role="table"],
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme section[class*="rounded"][class*="border"],
      [data-aec-ve-desktop="false"] .aec-admin-reference-theme article[class*="rounded"][class*="border"] { animation: none !important; }
    }
    @media (prefers-reduced-motion: reduce) {
      [data-aec-ve-home="true"] .aec-home-effects *,
      [data-aec-ve-admin="true"] .aec-admin-reference-theme * { animation: none !important; transition: none !important; }
    }
    ${sectionOverridesCss}
  `;

  return <style id="aec-visual-effects-runtime">{css}</style>;
}
