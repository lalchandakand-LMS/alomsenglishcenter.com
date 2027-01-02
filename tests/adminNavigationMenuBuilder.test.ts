import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { getExternalNavigationLinkProps } from '../src/components/Navbar';

test('Admin navigation menu builder exposes grouped desktop/mobile preview and custom submenu icon controls', () => {
  const builder = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminNavigationMenuBuilder.tsx'), 'utf8');
  const navbar = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
  const types = fs.readFileSync(path.resolve(process.cwd(), 'src/types/lms.ts'), 'utf8');

  assert.match(builder, /Live Header Preview/);
  assert.match(builder, /Navigation Structure/);
  assert.match(builder, /Class 5–12 Dropdown/);
  assert.match(builder, /English Dropdown/);
  assert.match(builder, /Add Menu Item/);
  assert.match(builder, /Save Navigation Menu/);
  assert.match(builder, /Upload Custom Submenu Icon/);
  assert.match(builder, /selected\.group === 'primary'/);
  assert.match(builder, /iconUrl\?: string/);
  assert.match(navbar, /const content = <span>\{item\.label\}<\/span>;/);
  assert.match(navbar, /lp\.iconUrl \? <img/);
  assert.match(types, /iconUrl\?: string/);
});

test('mobile navigation external links preserve safe URL and new-tab security attributes', () => {
  assert.deepEqual(getExternalNavigationLinkProps('https://example.com/help', true), {
    href: 'https://example.com/help',
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  assert.deepEqual(getExternalNavigationLinkProps('https://example.com/help', false), {
    href: 'https://example.com/help',
    target: undefined,
    rel: undefined,
  });
  assert.equal(getExternalNavigationLinkProps('javascript:alert(1)', true), null);
  assert.equal(getExternalNavigationLinkProps('', false), null);
});
