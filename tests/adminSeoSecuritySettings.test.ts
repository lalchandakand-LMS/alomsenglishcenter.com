// Source-level checks avoid importing image assets in the Node test runner.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../src/components/AdminSeoSecuritySettings.tsx', import.meta.url), 'utf8');

test('Admin SEO and security panel retains branding, search verification and access controls', () => {
  assert.match(component, /Logos, Favicon &amp; OpenGraph SEO/);
  assert.match(component, /Google Search Console Verification/);
  assert.match(component, /sitemap\.xml/);
  assert.match(component, /Admin Access &amp; PIN Enforcement/);
  assert.match(component, /Require Admin Security PIN for Control Center/);
  assert.match(component, /securitySettings:\s*\{\s*\.\.\.sec,/);
  assert.match(component, /ImagePickerField/);
});
