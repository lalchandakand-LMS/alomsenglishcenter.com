import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8');


test('classroom and programme cards use an even neon-glass rim with a 3D hover finish', async () => {
  const home = await read('../src/components/HomeShowcaseSections.tsx');
  assert.match(home, /\.aec-home-effects \.aec-classroom-feature-card,\s*\.aec-home-effects \.aec-program-card\s*\{[\s\S]*?border: 1\.5px solid transparent !important/);
  assert.match(home, /\.aec-home-effects \.aec-classroom-feature-card::before,\s*\.aec-home-effects \.aec-program-card::before\s*\{[\s\S]*?padding: 1\.5px/);
  assert.match(home, /transform-style: preserve-3d/);
  assert.match(home, /\.aec-home-effects \.aec-classroom-feature-card:hover,\s*\.aec-home-effects \.aec-program-card:hover/);
  assert.match(home, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.aec-home-effects \.aec-classroom-feature-card,[\s\S]*?transition: none !important/);
});

test('homepage card light sweeps use an independent staggered phase per card', async () => {
  const home = await read('../src/components/HomeShowcaseSections.tsx');

  assert.match(home, /const staggerCardSweeps = \(\) =>/);
  assert.match(home, /root\.querySelectorAll<HTMLElement>\(selector\)\.forEach\(\(card, index\)/);
  assert.match(home, /card\.style\.setProperty\('--aec-home-card-index', phase\)/);
  assert.match(home, /observer\.observe\(root, \{ childList: true, subtree: true \}\)/);
  assert.match(home, /animation-delay: calc\(var\(--aec-home-card-index,0\) \* \.72s\)/);
  assert.match(home, /width: 46%/);
  assert.match(home, /filter: blur\(3\.2px\)/);
  assert.match(home, /rgba\(255,255,255,\.72\) 50%/);
});

test('homepage FAQ uses active bilingual CMS records and their configured order', async () => {
  const home = await read('../src/components/HomeShowcaseSections.tsx');
  const admin = await read('../src/components/AdminWebsiteCmsTab.tsx');
  const types = await read('../src/types/lms.ts');

  assert.match(home, /settings\.faqItems \|\| \[\]/);
  assert.match(home, /filter\(\(item\) => item\.active\)\.slice\(\)\.sort\(\(a, b\) => a\.order - b\.order\)/);
  assert.match(home, /homeSectionVisibility\?\.faq === false/);
  assert.match(admin, /\['faq', 'Frequently Asked Questions'\]/);
  assert.match(admin, /checked=\{faq\.active\}/);
  assert.match(admin, /value=\{faq\.order\}/);
  assert.match(types, /'faq'/);
});

test('homepage slider has an independent visibility control without changing slide activation', async () => {
  const admin = await read('../src/components/AdminWebsiteCmsTab.tsx');
  const hero = await read('../src/components/HeroSection.tsx');

  assert.match(admin, /\['hero-slider', 'Hero Promotional Slider'\]/);
  assert.match(hero, /homeSectionVisibility\?\.\['hero-slider'\] !== false && s\.active/);
});

test('custom homepage sections share the global section order manager', async () => {
  const admin = await read('../src/components/AdminWebsiteCmsTab.tsx');
  const home = await read('../src/components/HomeShowcaseSections.tsx');
  const footer = await read('../src/components/PublicFooter.tsx');

  assert.match(admin, /const customItems = \(draft\.customHomepageSections \|\| \[\]\)\.map/);
  assert.match(admin, /const allSectionItems = \[\.\.\.sectionItems, \.\.\.customItems\]/);
  assert.match(home, /sectionOrderStyle\(`custom:\$\{section\.id\}`\)/);
  assert.match(home, /homeSectionOrder\.indexOf\(`custom:\$\{a\.id\}`\)/);
  assert.match(footer, /customHomepageSections \|\| \[\]/);
});


test('homepage admission banner renders the sanitized bilingual CMS content and image', async () => {
  const home = await read('../src/components/HomeShowcaseSections.tsx');
  const admin = await read('../src/components/AdminWebsiteCmsTab.tsx');
  const seed = await read('../src/data/seedCatalog.ts');

  assert.match(home, /safeAdmissionBanner\.enabled !== false/);
  assert.match(home, /safeAdmissionBanner\.headlineBn : safeAdmissionBanner\.headlineEn/);
  assert.match(home, /safeAdmissionBanner\.subBn : safeAdmissionBanner\.subEn/);
  assert.match(home, /isSafeImageSrc\(safeAdmissionBanner\.imageUrl\)/);
  assert.match(admin, /data-testid="admin-admission-banner-crud"/);
  assert.match(admin, /Create \/ Restore Banner/);
  assert.match(admin, /Remove Banner/);
  assert.match(admin, /Save Admission Banner/);
  assert.match(admin, /ImagePickerField label="Admission banner image"/);
  assert.match(seed, /badgeBn: 'নতুন ব্যাচ ভর্তি চলছে · ২০% ডিসকাউন্ট \(ALOM20\)'/);
});

test('homepage light sweep phases target cards, not the entire custom section wrapper', async () => {
  const home = await read('../src/components/HomeShowcaseSections.tsx');
  const selectorStart = home.indexOf('const selector = [');
  const selectorEnd = home.indexOf('].join(\', \')', selectorStart);
  const selectorBlock = home.slice(selectorStart, selectorEnd);
  assert.doesNotMatch(selectorBlock, /aec-custom-home-section|aec-glass-panel|rounded-2xl|rounded-3xl/);
  assert.match(selectorBlock, /\.aec-glass-card/);
  assert.match(selectorBlock, /\.aec-magic-bento-card/);
  assert.match(selectorBlock, /\.aec-classroom-feature-card/);
  const sweepStart = home.indexOf('.aec-home-effects .aec-glass-card::after');
  const sweepEnd = home.indexOf('{', sweepStart);
  assert.doesNotMatch(home.slice(sweepStart, sweepEnd), /aec-custom-home-section/);
});
