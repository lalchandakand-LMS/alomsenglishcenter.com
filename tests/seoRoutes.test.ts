import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInitialAppRoute } from '../src/utils/lmsLogic.js';
import { injectSeoMetadata } from '../server/index.js';
import { resolveCustomAdminEntryPath, resolvePrivateAdminEntryPath } from '../server/config/env.js';

test('private Admin route accepts only a 64-character hexadecimal secret', () => {
  const secret = 'a'.repeat(64);
  assert.equal(resolvePrivateAdminEntryPath(secret), '/' + secret);
  assert.equal(resolvePrivateAdminEntryPath(' ' + secret + ' '), '/' + secret);
  assert.equal(resolvePrivateAdminEntryPath(undefined), null);
  assert.equal(resolvePrivateAdminEntryPath('short'), null);
  assert.equal(resolvePrivateAdminEntryPath('/' + secret), null);
  assert.equal(resolvePrivateAdminEntryPath('../' + secret), null);
});

test('custom Admin URL names accept safe slugs and reject reserved or malformed paths', () => {
  assert.equal(resolveCustomAdminEntryPath('my-private-admin'), '/my-private-admin');
  assert.equal(resolveCustomAdminEntryPath('/my-private-admin'), '/my-private-admin');
  assert.equal(resolveCustomAdminEntryPath('ADMIN-PORTAL-2026'), '/admin-portal-2026');
  assert.equal(resolveCustomAdminEntryPath('admin'), null);
  assert.equal(resolveCustomAdminEntryPath('api'), null);
  assert.equal(resolveCustomAdminEntryPath('short'), null);
  assert.equal(resolveCustomAdminEntryPath('my--admin'), null);
  assert.equal(resolveCustomAdminEntryPath('../admin'), null);
  assert.equal(resolveCustomAdminEntryPath(''), null);
});

test('Admin entry requires a server-injected private-route flag', () => {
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
