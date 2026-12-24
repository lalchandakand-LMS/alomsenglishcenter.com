import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisualEffectsRuntime } from '../src/components/VisualEffectsRuntime';

test('visual effects runtime applies Admin-selected colors, speed and light direction', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      sweepColor: '#123456',
      borderColor: '#abcdef',
      glowColor: '#654321',
      speedMs: 5000,
      direction: 'rtl',
    },
  }));

  assert.match(markup, /rgba\(18,52,86,/);
  assert.match(markup, /rgba\(171,205,239,/);
  assert.match(markup, /aec-ve-form-sweep 5000ms ease-in-out infinite/);
  assert.match(markup, /aec-ve-table-sweep 5000ms ease-in-out infinite/);
  assert.match(markup, /animation-direction: reverse/);
});

test('visual effects runtime rejects unsafe color strings and uses a safe fallback', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: { sweepColor: '#fff; body { display:none }' as unknown as string },
  }));

  assert.doesNotMatch(markup, /body \{ display:none \}/);
  assert.match(markup, /rgba\(255,155,69,/);
});

test('visual effects runtime includes separate switches for homepage, Admin CRUD and device classes', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, { settings: {} }));

  assert.match(markup, /data-aec-ve-home="false"/);
  assert.match(markup, /data-aec-ve-crud="true"/);
  assert.match(markup, /data-aec-ve-mobile="false"/);
  assert.match(markup, /data-aec-ve-desktop="false"/);
});

test('Admin CRUD forms and tables receive animated borders and independent light sweeps', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      enabled: true,
      adminEnabled: true,
      crudEnabled: true,
      borderGlowEnabled: true,
      lightSweepEnabled: true,
      pulseEnabled: false,
      speedMs: 7200,
      sweepColor: '#ff8800',
    },
  }));

  assert.match(markup, /aec-admin-reference-theme form/);
  assert.match(markup, /aec-admin-reference-theme table/);
  assert.match(markup, /aec-admin-reference-theme table/);
  assert.match(markup, /aec-ve-border-flow 7200ms ease-in-out infinite/);
  assert.match(markup, /aec-ve-form-sweep 7200ms ease-in-out infinite/);
  assert.match(markup, /aec-ve-table-sweep 7200ms ease-in-out infinite normal/);
  assert.match(markup, /animation-delay: calc\(var\(--aec-home-card-index, 0\) \* 720ms\)/);
});

test('Admin visual effects switches can disable border glow and CRUD table light sweep', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      enabled: true,
      adminEnabled: true,
      crudEnabled: true,
      borderGlowEnabled: false,
      lightSweepEnabled: false,
    },
  }));

  assert.match(markup, /animation: none !important/);
  assert.match(markup, /animation: none !important/);
  assert.doesNotMatch(markup, /aec-ve-form-sweep 6400ms ease-in-out infinite/);
  assert.doesNotMatch(markup, /aec-ve-table-sweep 6400ms ease-in-out infinite/);
  assert.match(markup, /background-image: none !important/);
});


test('granular visual effect scopes keep homepage card sweeps independent and expose separate Admin CRUD switches', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      enabled: true,
      homepageEnabled: true,
      adminEnabled: true,
      crudEnabled: true,
      homepageCardsEnabled: true,
      homepageSectionsEnabled: false,
      adminCardsEnabled: true,
      crudFormsEnabled: false,
      crudTablesEnabled: true,
      crudButtonsEnabled: false,
      crudFieldsEnabled: true,
      sweepStyle: 'line',
      borderStyle: 'gradient',
      staggerMs: 840,
    },
  }));
  assert.match(markup, /data-aec-ve-home-cards="true"/);
  assert.match(markup, /data-aec-ve-home-sections="false"/);
  assert.match(markup, /data-aec-ve-admin-cards="true"/);
  assert.match(markup, /data-aec-ve-crud-forms="false"/);
  assert.match(markup, /data-aec-ve-crud-tables="true"/);
  assert.match(markup, /data-aec-ve-crud-buttons="false"/);
  assert.match(markup, /data-aec-ve-crud-fields="true"/);
  assert.match(markup, /animation-delay: calc\(var\(--aec-home-card-index, 0\) \* 840ms\)/);
  assert.match(markup, /linear-gradient\(90deg, transparent 0%,/);
  assert.match(markup, /aec-ve-border-flow/);
});

test('homepage sweep runtime preserves the dedicated Theme Settings color, brightness, style and speed', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      enabled: true,
      homepageEnabled: true,
      homepageCardsEnabled: true,
      lightSweepEnabled: true,
      speedMs: 9000,
      sweepColor: '#123456',
      intensity: 25,
      staggerMs: 840,
      direction: 'rtl',
    },
  }));
  const selector = '[data-aec-ve-home="true"][data-aec-ve-home-cards="true"] .aec-home-effects .aec-classroom-feature-card::after';
  const selectorIndex = markup.indexOf(selector);
  const ruleStart = markup.indexOf('{', selectorIndex);
  const ruleEnd = markup.indexOf('}', ruleStart);
  assert.ok(selectorIndex >= 0 && ruleStart > selectorIndex && ruleEnd > ruleStart, 'homepage card runtime rule should exist');
  const rule = markup.slice(ruleStart + 1, ruleEnd);
  assert.doesNotMatch(rule, /background:/);
  assert.doesNotMatch(rule, /animation-duration:/);
  assert.doesNotMatch(rule, /filter:/);
  assert.ok(rule.includes('animation-delay: calc(var(--aec-home-card-index, 0) * 840ms)'), 'homepage cards retain per-card stagger');
  assert.ok(rule.includes('animation-direction: reverse'), 'homepage card sweep direction remains configurable');
});


test('homepage section overrides apply independent borders, colors, light sweeps and direction', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      enabled: true,
      homepageEnabled: true,
      lightSweepEnabled: true,
      borderGlowEnabled: true,
      homepageSectionOverrides: {
        branches: {
          borderEnabled: true,
          borderStyle: 'gradient',
          borderColor: '#123456',
          glowColor: '#654321',
          borderWidth: 3,
          borderTopWidth: 1,
          borderRightWidth: 2,
          borderBottomWidth: 3,
          borderLeftWidth: 4,
          lightSweepEnabled: true,
          sweepStyle: 'line',
          sweepColor: '#abcdef',
          speedMs: 4800,
          intensity: 45,
          direction: 'rtl',
        },
        faq: { enabled: false },
      },
    },
  }));
  assert.match(markup, /data-aec-home-section="branches"/);
  assert.match(markup, /border-width: 1px 2px 3px 4px !important/);
  assert.match(markup, /linear-gradient\(125deg, #123456, #ABCDEF, #654321\)/i);
  assert.match(markup, /aec-ve-section-sweep 4800ms ease-in-out infinite reverse/);
  assert.match(markup, /data-aec-home-section="faq"/);
  assert.match(markup, /content: none !important/);
  assert.match(markup, /@media \(prefers-reduced-motion: reduce\)/);
});

test('homepage section overrides reject unsafe section IDs and unsafe colors', () => {
  const markup = renderToStaticMarkup(createElement(VisualEffectsRuntime, {
    settings: {
      homepageSectionOverrides: {
        'bad"] body{display:none}': { borderColor: 'red; display:none' as unknown as string },
        branches: { borderColor: '#fff; display:none' as unknown as string },
      },
    },
  }));
  assert.doesNotMatch(markup, /bad\\"\] body\{/);
  assert.doesNotMatch(markup, /display:none/);
  assert.match(markup, /data-aec-home-section="branches"/);
  assert.match(markup, /rgba\(251,146,60,/);
});
