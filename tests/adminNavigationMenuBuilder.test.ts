import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminNavigationMenuBuilder } from '../src/components/AdminNavigationMenuBuilder';
import { getExternalNavigationLinkProps } from '../src/components/Navbar';
import type { SiteSettings } from '../src/types/lms';

test('Admin navigation menu builder renders desktop/mobile preview and grouped menu controls', () => {
  const markup = renderToStaticMarkup(createElement(AdminNavigationMenuBuilder, {
    draft: {} as SiteSettings,
    setDraft: () => undefined,
    onSaveSettings: async () => true,
    saving: false,
    panelCls: 'panel-theme',
    inputCls: 'input-theme',
    mutedText: 'muted-theme',
  }));
  assert.match(markup, /data-testid="admin-navigation-menu-builder"/);
  assert.match(markup, /Live Header Preview/);
  assert.match(markup, /Navigation Structure/);
  assert.match(markup, /Class 5–12 Dropdown/);
  assert.match(markup, /English Dropdown/);
  assert.match(markup, /Add Menu Item/);
  assert.match(markup, /Save Navigation Menu/);
  assert.match(markup, /data-navigation-icon=/);
  assert.match(markup, /data-navigation-icon="shopping-bag"/);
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
