import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminFooterSettingsPanel } from '../src/components/AdminFooterSettingsPanel';
import type { SiteSettings } from '../src/types/lms';

const sectionCopy = {
  footerTaglineBn: 'ইংরেজি শিখুন', footerTaglineEn: 'Learn English',
  footerCopyrightBn: 'সর্বস্বত্ব সংরক্ষিত', footerCopyrightEn: 'All rights reserved',
} as NonNullable<SiteSettings['sectionCopy']>;
const baseProps = {
  draft: {} as SiteSettings,
  publishedState: { sectionCopy } as SiteSettings,
  sectionCopy,
  setDraft: () => undefined,
  onSaveSettings: async () => true,
  saving: false,
  panelCls: 'panel-theme',
  subPanelCls: 'sub-panel-theme',
  inputCls: 'input-theme',
  mutedText: 'muted-theme',
};

test('Admin footer content panel renders bilingual tagline and copyright fields', () => {
  const markup = renderToStaticMarkup(createElement(AdminFooterSettingsPanel, { ...baseProps, mode: 'footer_content' }));
  assert.match(markup, /admin-footer-content-settings/);
  assert.match(markup, /Footer Tagline \(Bangla\)/);
  assert.match(markup, /Copyright Text \(English\)/);
  assert.match(markup, /Save Footer Content/);
});

test('Admin developer information panel renders opt-in and attribution fields', () => {
  const markup = renderToStaticMarkup(createElement(AdminFooterSettingsPanel, { ...baseProps, mode: 'developer_info' }));
  assert.match(markup, /admin-developer-information-settings/);
  assert.match(markup, /Show developer credit in public footer/);
  assert.match(markup, /Developer \/ Company Name/);
  assert.match(markup, /Save Developer Information/);
});

test('Admin footer contact panel renders hotline and support email fields', () => {
  const markup = renderToStaticMarkup(createElement(AdminFooterSettingsPanel, { ...baseProps, mode: 'footer_contact' }));
  assert.match(markup, /admin-footer-contact-settings/);
  assert.match(markup, /Hotline \/ Phone/);
  assert.match(markup, /Support Email/);
  assert.match(markup, /Save Contact Information/);
});

test('Admin footer social panel renders add and empty-state controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminFooterSettingsPanel, { ...baseProps, mode: 'footer_social' }));
  assert.match(markup, /admin-footer-social-settings/);
  assert.match(markup, /Add Social Link/);
  assert.match(markup, /No social profiles added/);
  assert.match(markup, /Save Social Links/);
});
