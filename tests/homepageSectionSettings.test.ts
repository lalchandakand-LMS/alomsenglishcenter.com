import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8');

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
