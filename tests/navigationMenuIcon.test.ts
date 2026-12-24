import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NAVIGATION_ICON_OPTIONS, NavigationMenuIcon } from '../src/components/NavigationMenuIcon';

test('navigation icon picker exposes a curated, unique set of Lucide icons', () => {
  const values = NAVIGATION_ICON_OPTIONS.map((option) => option.value);
  assert.ok(values.length >= 25);
  assert.equal(new Set(values).size, values.length);
  assert.ok(values.includes('graduation-cap'));
  assert.ok(values.includes('book-open'));
  assert.ok(values.includes('badge-check'));
});

test('navigation icon renderer uses the selected icon and a safe fallback', () => {
  const selected = renderToStaticMarkup(createElement(NavigationMenuIcon, { icon: 'graduation-cap' }));
  const fallback = renderToStaticMarkup(createElement(NavigationMenuIcon, { icon: 'untrusted-icon-name' }));
  assert.match(selected, /<svg/);
  assert.match(fallback, /<svg/);
  assert.match(selected, /h-4 w-4/);
});
