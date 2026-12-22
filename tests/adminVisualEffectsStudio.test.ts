import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminVisualEffectsStudio } from '../src/components/AdminVisualEffectsStudio';

test('Admin Visual Effects Studio renders granular homepage, Admin and CRUD controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminVisualEffectsStudio, {
    settings: {},
    onChange: () => undefined,
    lang: 'en',
    panelCls: 'panel-theme',
    subPanelCls: 'sub-panel-theme',
    inputCls: 'input-theme',
    mutedText: 'muted-theme',
  }));
  assert.match(markup, /data-testid="admin-visual-effects-studio"/);
  assert.match(markup, /Enable visual effects globally/);
  assert.match(markup, /Homepage cards/);
  assert.match(markup, /Admin dashboard cards/);
  assert.match(markup, /CRUD forms/);
  assert.match(markup, /Visual effects speed/);
  assert.match(markup, /Visual effects stagger/);
  assert.match(markup, /data-testid="visual-effects-preview"/);
});

test('Admin Visual Effects Studio reflects saved values and localizes the controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminVisualEffectsStudio, {
    settings: { enabled: false, homepageEnabled: false, sweepColor: '#123456', speedMs: 4200, direction: 'rtl' },
    onChange: () => undefined,
    lang: 'bn',
    panelCls: 'panel-theme',
    subPanelCls: 'sub-panel-theme',
    inputCls: 'input-theme',
    mutedText: 'muted-theme',
  }));
  assert.match(markup, /ভিজ্যুয়াল ইফেক্ট স্টুডিও/);
  assert.match(markup, /সব ভিজ্যুয়াল ইফেক্ট চালু করুন/);
  assert.match(markup, /value="#123456"/);
  assert.match(markup, /value="4200"/);
  assert.match(markup, /value="rtl"/);
});
