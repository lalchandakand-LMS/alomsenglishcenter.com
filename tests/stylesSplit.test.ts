import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

test('homepage interactions and confirmation dialog styles load after the global stylesheet', () => {
  const entry = readFileSync('src/main.tsx', 'utf8');
  const globalImport = entry.indexOf("import './index.css';");
  const homepageImport = entry.indexOf("import './styles/homepage-interactions.css';");
  const dialogImport = entry.indexOf("import './styles/confirm-dialog.css';");
  assert.ok(globalImport >= 0 && homepageImport > globalImport && dialogImport > homepageImport);
});

test('extracted homepage interaction stylesheet retains card, badge, sweep and reduced-motion rules', () => {
  const css = readFileSync('src/styles/homepage-interactions.css', 'utf8');
  for (const selector of [
    '.aec-hero-track-card',
    '.card-inner-active',
    '.aec-hero-track-title',
    '.light-sweep-beam',
    '.aec-admission-card-badge',
    '.badge-sweep-beam',
    '.aec-admission-card-badge--no-sweep',
    '@media(prefers-reduced-motion:reduce)',
  ]) assert.ok(css.includes(selector), \`Missing extracted rule: \${selector}\`);
});

test('extracted confirmation dialog stylesheet retains accessible dialog surfaces and focus styling', () => {
  const css = readFileSync('src/styles/confirm-dialog.css', 'utf8');
  for (const selector of [
    '.aec-confirm-dialog',
    '.aec-confirm-dialog::backdrop',
    '.aec-confirm-dialog__panel',
    '.aec-confirm-dialog__button:focus-visible',
    '.aec-confirm-dialog__button--danger',
  ]) assert.ok(css.includes(selector), \`Missing extracted rule: \${selector}\`);
});
