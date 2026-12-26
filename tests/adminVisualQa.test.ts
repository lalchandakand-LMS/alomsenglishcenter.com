import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const hero = readFileSync(new URL('../src/components/HeroSection.tsx', import.meta.url), 'utf8');
const portal = readFileSync(new URL('../src/components/PortalWorkspaceShell.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('hero category cards and admission badges clip their own light-sweep layers', () => {
  assert.match(hero, /aec-hero-track-card card-3d-tilt relative isolate overflow-hidden rounded-\[30px\]/);
  assert.match(hero, /aec-admission-card-badge relative isolate overflow-hidden rounded-\[18px\]/);
});

test('Admin portal footer declares an explicit theme and owns its visual stacking context', () => {
  assert.match(portal, /data-aec-portal-footer="true"/);
  assert.match(portal, /data-aec-theme=\{isDark \? 'dark' : 'light'\}/);
  assert.match(portal, /aec-portal-footer relative z-10/);
  assert.match(css, /\.aec-portal-footer\[data-aec-theme="dark"\]/);
  assert.match(css, /\.aec-portal-footer\[data-aec-theme="light"\]/);
  assert.match(css, /\.aec-portal-footer\s*\{[^}]*background-attachment:\s*scroll\s*!important/s);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.aec-portal-footer::after/);
});

test('public homepage footer has no light-sweep animation', () => {
  const publicFooter = readFileSync(new URL('../src/components/PublicFooter.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(publicFooter, /data-aec-footer-motion/);
  assert.doesNotMatch(css, /aec-public-footer\\[data-aec-footer-motion/);
  assert.doesNotMatch(css, /aec-public-footer-sweep/);
});
