import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8');

test('shared public footer is mounted once and participates in homepage section ordering', async () => {
  const [app, home, footer] = await Promise.all([
    read('../src/App.tsx'),
    read('../src/components/HomeShowcaseSections.tsx'),
    read('../src/components/PublicFooter.tsx'),
  ]);

  assert.match(app, /import \{ PublicFooter \} from '\.\/components\/PublicFooter';/);
  assert.match(app, /!isPortalWorkspace && activeView !== 'home' && <PublicFooter settings=\{siteSettings\} branchManagers=\{branchManagers\} lang=\{lang\} onNavigateView=\{handleNavigateView\} \/>/);
  assert.match(home, /import \{ PublicFooter \} from '\.\/PublicFooter';/);
  assert.match(home, /<PublicFooter settings=\{settings\} branchManagers=\{branchManagers\} lang=\{lang\} onNavigateView=\{onNavigateView\} \/>/);
  assert.match(footer, /sectionOrderStyle\('footer'\)/);
  assert.equal((app.match(/<PublicFooter\b/g) || []).length, 1);
  assert.equal((home.match(/<PublicFooter\b/g) || []).length, 1);
  assert.match(footer, /homeSectionVisibility\?\.footer === false/);
});

test('shared footer preserves CMS-managed legal, campus, social and contact behavior', async () => {
  const footer = await read('../src/components/PublicFooter.tsx');

  assert.match(footer, /filterActiveStorefrontBranches\(settings\.campuses \|\| \[\], branchManagers\)/);
  assert.match(footer, /page\.published && page\.showInFooter/);
  assert.match(footer, /sort\(\(a,b\) => a\.order-b\.order\)/);
  assert.match(footer, /link\.active && \/\^https\?:\\\/\\\//);
  assert.match(footer, /isVerifiedCampusPhone\(settings\.hotline\)/);
  assert.match(footer, /settings\.developerInfo\?\.enabled/);
  assert.match(footer, /onNavigateView\?\.\(v\)/);
});

test('authenticated portal workspaces are excluded from the public footer mount', async () => {
  const app = await read('../src/App.tsx');
  assert.match(app, /\{!isPortalWorkspace && activeView !== 'home' && <PublicFooter/);
  assert.match(app, /const isPortalWorkspace/);
});
