import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminHeaderPromotionSettings } from '../src/components/AdminHeaderPromotionSettings';
import type { SiteSettings } from '../src/types/lms';

const baseProps = {
  draft: {} as SiteSettings,
  setDraft: () => undefined,
  onSaveSettings: async () => true,
  saving: false,
  panelCls: 'panel-theme',
  subPanelCls: 'sub-panel-theme',
  inputCls: 'input-theme',
  mutedText: 'muted-theme',
};

test('Admin header announcement settings render bilingual text, coupon and active controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminHeaderPromotionSettings, { ...baseProps, mode: 'announcement' }));
  assert.match(markup, /data-testid="admin-header-announcement-settings"/);
  assert.match(markup, /Header Announcement Strip/);
  assert.match(markup, /Featured Promo Code/);
  assert.match(markup, /Banner Text \(BN\)/);
  assert.match(markup, /Save Header Announcement/);
});

test('Admin quick-enroll CTA settings render activation and bilingual label controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminHeaderPromotionSettings, { ...baseProps, mode: 'cta' }));
  assert.match(markup, /data-testid="admin-header-cta-settings"/);
  assert.match(markup, /Header Quick Enroll Button/);
  assert.match(markup, /Floating Button Label \(BN\)/);
  assert.match(markup, /Save Quick Enroll Button/);
});
