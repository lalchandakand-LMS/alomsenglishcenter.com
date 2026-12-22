import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('Admin SEO and security settings retain branding, search verification and access controls', () => {
  const component = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminSeoSecuritySettings.tsx'),
    'utf8',
  );
  assert.match(component, /Logos, Favicon &amp; OpenGraph SEO/);
  assert.match(component, /admin-search-console-tools/);
  assert.match(component, /Google Search Console Verification/);
  assert.match(component, /Admin Access &amp; PIN Enforcement/);
  assert.match(component, /Require Admin Security PIN for Control Center/);
  assert.match(component, /sitemap\\.xml/);
  assert.match(component, /setDraft/);
  assert.match(component, /ImagePickerField/);
});
