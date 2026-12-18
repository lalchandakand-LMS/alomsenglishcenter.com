import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInitialAppRoute, resolveLegalPageDocumentTitle } from '../src/utils/lmsLogic.js';
import { injectAnalyticsTracking, injectSeoMetadata, resolveLegalPageSeoTitle } from '../server/index.js';
import { resolveCustomAdminEntryPath } from '../server/config/env.js';

test('custom Admin URL accepts safe slugs and rejects reserved or malformed paths', () => {
  assert.equal(resolveCustomAdminEntryPath('my-private-admin'), '/my-private-admin');
  assert.equal(resolveCustomAdminEntryPath('/my-private-admin'), '/my-private-admin');
  assert.equal(resolveCustomAdminEntryPath('AEC-Owner-2026'), '/aec-owner-2026');
  assert.equal(resolveCustomAdminEntryPath('admin'), null);
  assert.equal(resolveCustomAdminEntryPath('api'), null);
  assert.equal(resolveCustomAdminEntryPath('free-lessons'), null);
  assert.equal(resolveCustomAdminEntryPath('programs'), null);
  assert.equal(resolveCustomAdminEntryPath('admin-secret'), null);
  assert.equal(resolveCustomAdminEntryPath('short'), null);
  assert.equal(resolveCustomAdminEntryPath('my--admin'), null);
  assert.equal(resolveCustomAdminEntryPath('../admin'), null);
  assert.equal(resolveCustomAdminEntryPath(''), null);
});

test('private Admin entry requires the server-injected authorization flag', () => {
  assert.equal(parseInitialAppRoute('', '/', true).view, 'admin');
  assert.equal(parseInitialAppRoute('', '/', true).isSecretAdmin, true);
  assert.equal(parseInitialAppRoute('', '/admin-secret').view, 'home');
  assert.equal(parseInitialAppRoute('', '/portal-control-x').view, 'home');
  assert.equal(parseInitialAppRoute('?admin=secret', '/').view, 'home');
  assert.equal(parseInitialAppRoute('?view=admin', '/').view, 'home');
});

test('SEO category paths resolve to the category landing view', () => {
  assert.equal(parseInitialAppRoute('', '/courses').view, 'landing-category');
  assert.equal(parseInitialAppRoute('', '/courses/ielts').view, 'landing-category');
  assert.equal(parseInitialAppRoute('', '/courses/spoken-english/').view, 'landing-category');
});

test('direct login and registration routes resolve to the public app instead of legal pages', () => {
  assert.equal(parseInitialAppRoute('', '/login').view, 'home');
  assert.equal(parseInitialAppRoute('', '/login/').view, 'home');
  assert.equal(parseInitialAppRoute('', '/register').view, 'home');
  assert.equal(parseInitialAppRoute('', '/register/').view, 'home');
});

test('published legal and custom page slugs resolve without shadowing protected routes', () => {
  assert.equal(parseInitialAppRoute('', '/privacy-policy').view, 'legal-page');
  assert.equal(parseInitialAppRoute('', '/terms').view, 'legal-page');
  assert.equal(parseInitialAppRoute('', '/refund-policy').view, 'legal-page');
  assert.equal(parseInitialAppRoute('', '/cookie-policy').view, 'legal-page');
  assert.equal(parseInitialAppRoute('', '/student-handbook').view, 'legal-page');
  assert.equal(parseInitialAppRoute('', '/admin-secret').view, 'home');
  assert.equal(parseInitialAppRoute('', '/portal-control-x').view, 'home');
});

test('SEO teacher and program paths resolve to their existing landing views', () => {
  assert.equal(parseInitialAppRoute('', '/teachers').view, 'landing-teachers');
  assert.equal(parseInitialAppRoute('', '/programs/ssc').view, 'landing-ssc');
  assert.equal(parseInitialAppRoute('', '/programs/hsc').view, 'landing-hsc');
  assert.equal(parseInitialAppRoute('', '/programs/class-5-8').view, 'landing-class');
  assert.equal(parseInitialAppRoute('', '/programs/english').view, 'landing-english');
  assert.equal(parseInitialAppRoute('', '/programs/skills').view, 'landing-skills');
  assert.equal(parseInitialAppRoute('', '/free-lessons').view, 'landing-free');
  assert.equal(parseInitialAppRoute('', '/store').view, 'landing-store');
});

test('existing course URLs and legacy query routes remain supported', () => {
  assert.equal(parseInitialAppRoute('', '/course/ielts-band-8').courseId, 'ielts-band-8');
  assert.equal(parseInitialAppRoute('?view=landing-category&category=IELTS', '/').view, 'landing-category');
  assert.equal(parseInitialAppRoute('?view=landing-teachers', '/').view, 'landing-teachers');
});

test('SEO metadata injection replaces shell tags instead of creating duplicate canonical and social tags', () => {
  const shell = '<html><head><title>App</title><meta name="description" content="Shell"><meta name="robots" content="index"><link rel="canonical" href="https://example.com/"><meta property="og:title" content="Shell"><meta name="twitter:card" content="summary"><script id="aec-schema-org" type="application/ld+json">{"@type":"EducationalOrganization"}</script></head><body></body></html>';
  const html = injectSeoMetadata(shell, {
    title: 'IELTS & Spoken English',
    description: 'Learn English safely & confidently.',
    canonicalUrl: 'https://alomsenglishcenter.com/courses/ielts',
    imageUrl: 'https://alomsenglishcenter.com/pwa-512x512.png',
    schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'IELTS' },
  });
  assert.ok(html.includes('<title>IELTS &amp; Spoken English</title>'));
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.equal((html.match(/name="robots"/g) || []).length, 1);
  assert.equal((html.match(/property="og:title"/g) || []).length, 1);
  assert.equal((html.match(/name="twitter:card"/g) || []).length, 1);
  assert.match(html, /"@type":"CollectionPage"/);
  assert.ok(html.includes('id="aec-schema-org"'));
  assert.ok(html.includes('"@type":"EducationalOrganization"'));
  assert.ok(html.includes('id="aec-page-seo-schema"'));
});

test('SEO metadata injection supports noindex for unavailable course/category pages', () => {
  const html = injectSeoMetadata('<html><head><title>App</title></head><body></body></html>', {
    title: 'Course Not Found',
    description: 'This course is unavailable.',
    canonicalUrl: 'https://alomsenglishcenter.com/course/missing-course',
    imageUrl: 'https://alomsenglishcenter.com/pwa-512x512.png',
    robots: 'noindex, nofollow',
    schema: { '@context': 'https://schema.org', '@type': 'WebPage' },
  });
  assert.match(html, /name="robots" content="noindex, nofollow, max-image-preview:large"/);
});

test('SEO metadata injection escapes schema script terminators and HTML attributes', () => {
  const html = injectSeoMetadata('<html><head></head></html>', {
    title: 'Course <script>alert(1)</script>',
    description: 'A "safe" & useful course',
    canonicalUrl: 'https://alomsenglishcenter.com/course/demo',
    imageUrl: 'https://alomsenglishcenter.com/image.png',
    schema: { '@context': 'https://schema.org', name: '</script><script>alert(1)</script>' },
  });
  assert.ok(html.includes('Course &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('\\u003c/script>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
});

test('Google Analytics 4 measurement ID is injected for public pages when Tag Manager is not configured', () => {
  const html = injectAnalyticsTracking('<html><head></head><body></body></html>', {
    gaMeasurementId: 'G-ABC123XYZ',
  });
  assert.match(html, /googletagmanager\.com\/gtag\/js\?id=G-ABC123XYZ/);
  assert.match(html, /gtag\("config","G-ABC123XYZ"\)/);
});

test('Google Tag Manager takes precedence over direct GA4 to prevent duplicate tracking', () => {
  const html = injectAnalyticsTracking('<html><head></head><body></body></html>', {
    gaMeasurementId: 'G-ABC123XYZ',
    gtmContainerId: 'GTM-ABC1234',
  });
  assert.match(html, /googletagmanager\.com\/gtm\.js/);
  assert.match(html, /GTM-ABC1234/);
  assert.doesNotMatch(html, /gtag\/js\?id=/);
});

test('invalid analytics IDs are ignored and no tracking script is injected', () => {
  const shell = '<html><head></head><body></body></html>';
  const html = injectAnalyticsTracking(shell, {
    gaMeasurementId: 'G-ABC123XYZ"><script>alert(1)</script>',
    gtmContainerId: 'not-a-container',
  });
  assert.equal(html, shell);
});


test('legal-page SEO title uses the configured meta title without appending the brand twice', () => {
  assert.equal(
    resolveLegalPageDocumentTitle('Privacy Policy | Alom’s English Center', 'Privacy Policy', 'Alom’s English Center'),
    'Privacy Policy | Alom’s English Center',
  );
  assert.equal(
    resolveLegalPageDocumentTitle('  ', 'গোপনীয়তা নীতি', 'Alom’s English Center'),
    'গোপনীয়তা নীতি | Alom’s English Center',
  );
  assert.equal(
    resolveLegalPageDocumentTitle(undefined, 'Terms & Conditions', 'Alom’s English Center'),
    'Terms & Conditions | Alom’s English Center',
  );
});


test('server legal-page SEO titles honor the configured meta title without duplicate branding', () => {
  assert.equal(
    resolveLegalPageSeoTitle('Privacy Policy | Alom\'s English Center', 'Privacy Policy', 'Alom\'s English Center'),
    'Privacy Policy | Alom\'s English Center',
  );
  assert.equal(
    resolveLegalPageSeoTitle('  ', 'গোপনীয়তা নীতি', 'Alom\'s English Center'),
    'গোপনীয়তা নীতি | Alom\'s English Center',
  );
  assert.equal(
    resolveLegalPageSeoTitle(undefined, 'Terms & Conditions', 'Alom\'s English Center'),
    'Terms & Conditions | Alom\'s English Center',
  );
});

test('server legal SEO shell includes crawler-readable description, robots and social metadata', () => {
  const html = injectSeoMetadata('<html><head><title>App</title></head><body></body></html>', {
    title: 'Privacy Policy | Alom\'s English Center',
    description: 'Learn how Alom\'s English Center handles account and payment information.',
    canonicalUrl: 'https://alomsenglishcenter.com/privacy-policy',
    imageUrl: 'https://alomsenglishcenter.com/pwa-512x512.png',
    schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Privacy Policy' },
  });
  assert.ok(html.includes('<meta name="description" content="Learn how Alom&#39;s English Center handles account and payment information.">'));
  assert.match(html, /<meta name="robots" content="index, follow, max-image-preview:large"/);
  assert.ok(html.includes('<meta property="og:description" content="Learn how Alom&#39;s English Center handles account and payment information.">'));
  assert.ok(html.includes('<meta name="twitter:description" content="Learn how Alom&#39;s English Center handles account and payment information.">'));
  assert.match(html, /<link rel="canonical" href="https:\/\/alomsenglishcenter\.com\/privacy-policy"/);
});
