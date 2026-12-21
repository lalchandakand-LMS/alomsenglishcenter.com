import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parseInitialAppRoute, resolveLegalPageDocumentTitle } from '../src/utils/lmsLogic.js';
import { buildRobotsTxt, injectAnalyticsTracking, injectSeoMetadata, resolveCategorySeo } from '../server/index.js';
import { resolveCustomAdminEntryPath } from '../server/config/env.js';

test('robots.txt excludes private portal routes without blocking the public teachers landing page', () => {
  const robots = buildRobotsTxt('https://alomsenglishcenter.com');
  for (const route of ['/admin', '/admin-secret', '/guardian', '/branch-manager', '/employee', '/student', '/teacher$', '/teacher/', '/teacher-studio', '/my-learning', '/classroom', '/live-classes', '/verify-cert', '/api/']) {
    assert.ok(robots.includes('Disallow: ' + route), `robots.txt should disallow ${route}`);
  }
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://alomsenglishcenter.com/sitemap.xml'));
  assert.ok(!robots.split(String.fromCharCode(10)).includes('Disallow: /teacher'), 'do not block the public /teachers page');
});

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

test('category SEO settings override automatic metadata and preserve safe defaults', () => {
  const automatic = resolveCategorySeo({
    nameBn: 'আইইএলটিএস',
    nameEn: 'IELTS',
  }, 3, "Alom's English Center", '/pwa-512x512.png');
  assert.equal(automatic.title, "আইইএলটিএস (IELTS) Courses | Alom's English Center");
  assert.match(automatic.description, /Compare 3 published courses/);
  assert.equal(automatic.imageCandidate, '/pwa-512x512.png');
  assert.equal(automatic.robots, undefined);

  const configured = resolveCategorySeo({
    nameBn: 'আইইএলটিএস',
    nameEn: 'IELTS',
    descriptionEn: 'Category overview for learners.',
    seoTitle: 'IELTS Preparation in Bangladesh',
    seoDescription: 'Join structured IELTS preparation with expert teachers.',
    seoImageUrl: '/uploads/ielts-category.jpg',
    seoRobots: 'noindex, nofollow',
  }, 3, "Alom's English Center", '/pwa-512x512.png');
  assert.equal(configured.title, "IELTS Preparation in Bangladesh | Alom's English Center");
  assert.equal(configured.description, 'Join structured IELTS preparation with expert teachers.');
  assert.equal(configured.imageCandidate, '/uploads/ielts-category.jpg');
  assert.equal(configured.robots, 'noindex, nofollow');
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
  assert.match(html, /<meta property="og:title" content="IELTS &amp; Spoken English">/);
  assert.match(html, /<meta name="twitter:title" content="IELTS &amp; Spoken English">/);
  assert.equal((html.match(/name="twitter:card"/g) || []).length, 1);
  assert.match(html, /"@type":"CollectionPage"/);
  assert.ok(html.includes('id="aec-schema-org"'));
  assert.ok(html.includes('"@type":"EducationalOrganization"'));
  assert.ok(html.includes('id="aec-page-seo-schema"'));
});

test('homepage social preview title stays short without changing the Admin-configured document title', () => {
  const html = injectSeoMetadata('<html><head><title>Admin Site Title</title></head><body></body></html>', {
    title: 'Admin Site Title',
    socialTitle: 'Aloms English Center',
    description: 'Homepage description.',
    canonicalUrl: 'https://alomsenglishcenter.com/',
    imageUrl: 'https://alomsenglishcenter.com/pwa-512x512.png',
    schema: { '@context': 'https://schema.org', '@type': 'EducationalOrganization' },
  });
  assert.match(html, /<title>Admin Site Title<\/title>/);
  assert.match(html, /<meta property="og:title" content="Aloms English Center">/);
  assert.match(html, /<meta name="twitter:title" content="Aloms English Center">/);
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


test('server-rendered legal-page metadata uses the configured full meta title exactly once', () => {
  const title = resolveLegalPageDocumentTitle(
    'Privacy Policy | Alom’s English Center',
    'Privacy Policy',
    'Alom’s English Center',
  );
  const html = injectSeoMetadata('<html><head><title>Old title</title></head><body></body></html>', {
    title,
    description: 'Privacy policy description.',
    canonicalUrl: 'https://alomsenglishcenter.com/privacy-policy',
    imageUrl: 'https://alomsenglishcenter.com/pwa-512x512.png',
    schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: title },
  });
  assert.match(html, /<title>Privacy Policy \| Alom’s English Center<\/title>/);
  assert.doesNotMatch(html, /Alom’s English Center \| Alom’s English Center/);
  assert.match(html, /<meta name="description" content="Privacy policy description\."/);
  assert.match(html, /<meta name="robots" content="index, follow, max-image-preview:large">/);
  assert.ok(html.includes('<meta property="og:description" content="Privacy policy description.">'));
  assert.ok(html.includes('<meta name="twitter:description" content="Privacy policy description.">'));
  assert.ok(html.includes('<link rel="canonical" href="https://alomsenglishcenter.com/privacy-policy">'));
});


test('legal policy pages are not shadowed by static public HTML files', () => {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const slug of ['privacy-policy', 'terms', 'refund-policy']) {
    assert.equal(
      fs.existsSync(path.join(projectRoot, 'public', slug, 'index.html')),
      false,
      `/${slug} must be served by the Admin-managed legal-page route, not a stale static HTML override`,
    );
  }
});
