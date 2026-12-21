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
  assert.match(markup, /animation-duration: 5000ms/);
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
