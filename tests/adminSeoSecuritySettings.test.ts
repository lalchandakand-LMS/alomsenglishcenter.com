import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminSeoSecuritySettings } from '../src/components/AdminSeoSecuritySettings';
import type { SiteSettings } from '../src/types/lms';

const seo = {
  logoUrl: '/aec-logo.png', siteTitle: "Alom's English Center", ogImageUrl: '/aec-share.png', faviconUrl: '/aec-share.png',
  cdnBaseUrl: '', metaDescription: 'English learning and IELTS preparation', metaKeywords: '', gaMeasurementId: '', fbPixelId: '',
  canonicalUrl: 'https://alomsenglishcenter.com', gtmContainerId: '', hotjarSiteId: '', cloudflareBeaconToken: '',
  googleConversionId: '', googleConversionLabel: '', mixpanelToken: '', schemaOrgPhone: '', schemaOrgAddress: '',
  googleSearchConsoleVerification: '', googleBusinessProfileUrl: '', googleMapsUrl: '', schemaOrgAddressLocality: '',
  schemaOrgAddressRegion: '', schemaOrgPostalCode: '', schemaOrgAddressCountry: 'BD',
} as NonNullable<SiteSettings['seoMeta']>;
const sec = { requirePinAndOtp: true, hideAdminNavLink: true } as NonNullable<SiteSettings['securitySettings']>;
const draft = { seoMeta: seo, securitySettings: sec, mobileAppIconUrl: '' } as SiteSettings;

test('Admin SEO and security settings render branding, search verification and access controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminSeoSecuritySettings, {
    draft,
    seo,
    sec,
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
