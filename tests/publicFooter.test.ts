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
  assert.match(app, /!isPortalWorkspace && <PublicFooter settings=\{siteSettings\} branchManagers=\{branchManagers\} lang=\{lang\} onNavigateView=\{handleNavigateView\} \/>/);
  assert.doesNotMatch(home, /import \{ PublicFooter \} from '\.\/PublicFooter';/);
  assert.doesNotMatch(home, /<PublicFooter\b/);
  assert.match(footer, /sectionOrderStyle\('footer'\)/);
  assert.equal((app.match(/<PublicFooter\b/g) || []).length, 1);
  assert.equal((home.match(/<PublicFooter\b/g) || []).length, 0);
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
  assert.match(app, /\{!isPortalWorkspace && <PublicFooter/);
  assert.match(app, /const isPortalWorkspace/);
});


test('homepage hero titles stay inside their glass card and badge sweep is clipped to the badge silhouette', async () => {
  const [hero, css, homepageCss] = await Promise.all([
    read('../src/components/HeroSection.tsx'),
    read('../src/index.css'),
    read('../src/styles/homepage-interactions.css'),
  ]);
  assert.match(hero, /className=\{\`relative flex w-full flex-col items-center px-\[11px\] pt-\[12px\] pb-\[20px\].*card-inner-active.*card-inner-muted/);
  assert.match(hero, /aec-hero-track-title relative z-10/);
  assert.match(hero, /<g clipPath=\{\`url\(#aec-badge-clip-\$\{track\.id\}\)\`\}>/);
  assert.match(hero, /className="badge-sweep-beam"/);
  assert.match(homepageCss, /\.aec-hero-track-card \.aec-hero-track-title\s*\{/);
  assert.match(homepageCss, /\.aec-hero-track-card--no-sweep \.light-sweep-beam/);
  assert.match(homepageCss, /\.aec-admission-card-badge--no-sweep \.badge-sweep-beam/);
});

test('public footer sweep follows the motion setting and is disabled for reduced-motion users', async () => {
  const [footer, css] = await Promise.all([
    read('../src/components/PublicFooter.tsx'),
    read('../src/index.css'),
  ]);
  assert.match(footer, /data-aec-footer-motion=\{theme\.animationsEnabled !== false && !prefersReducedMotion \? 'true' : 'false'\}/);
  assert.match(css, /\.aec-public-footer\[data-aec-footer-motion="true"\]::before/);
  assert.match(css, /@keyframes aec-public-footer-sweep/);
  assert.match(css, /\.aec-public-footer::before\{ animation: none !important; opacity: 0 !important; \}/);
});
