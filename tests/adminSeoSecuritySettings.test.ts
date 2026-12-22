import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminSeoSecuritySettings } from '../src/components/AdminSeoSecuritySettings';
import { SEED_SITE_SETTINGS } from '../src/data/seedCatalog';

test('Admin SEO and security settings render branding, search verification and access controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminSeoSecuritySettings, {
    mode: 'seo_security',
    draft: SEED_SITE_SETTINGS,
    seo: SEED_SITE_SETTINGS.seoMeta!,
    sec: SEED_SITE_SETTINGS.securitySettings!,
    seoPublicOrigin: 'https://alomsenglishcenter.com',
    setDraft: () => undefined,
    isDark: true,
    panelCls: 'panel-theme',
    subPanelCls: 'sub-panel-theme',
    inputCls: 'input-theme',
    mutedText: 'muted-theme',
  }));
  assert.match(markup, /Logos, Favicon &amp; OpenGraph SEO/);
  assert.match(markup, /admin-search-console-tools/);
  assert.match(markup, /Google Search Console Verification/);
  assert.match(markup, /Admin Access &amp; PIN Enforcement/);
  assert.match(markup, /Require Admin Security PIN for Control Center/);
  assert.match(markup, /sitemap\.xml/);
});
