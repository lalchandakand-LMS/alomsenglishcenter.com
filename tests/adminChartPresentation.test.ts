import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartPointTargets } from '../src/components/ChartPointTargets';
import { AdminSystemStatusPanel } from '../src/components/AdminSystemStatusPanel';

test('chart targets cover the plot between point midpoints and expose values', () => {
  const html = renderToStaticMarkup(createElement('svg', null, createElement(ChartPointTargets, {
    positions: [10, 30, 50], labels: ['First: 2', 'Second: 4', 'Third: 8'],
    left: 0, right: 60, top: 5, bottom: 40, onActivate: () => {},
  })));
  assert.match(html, /x="0" y="5" width="20" height="35"/);
  assert.match(html, /x="20" y="5" width="20" height="35"/);
  assert.match(html, /x="40" y="5" width="20" height="35"/);
  assert.match(html, /aria-label="Second: 4"/);
});

test('system status distinguishes an unavailable check from a successful check', () => {
  const html = renderToStaticMarkup(createElement(AdminSystemStatusPanel, {
    lang: 'en', isDark: false, panelCls: '', health: null, healthError: true,
    backup: null, backupError: false, auditCount: 2, onBackup: () => {}, onAudit: () => {},
  }));
  assert.match(html, /Unavailable/);
  assert.match(html, /Unconfirmed/);
  assert.match(html, /Audit entries/);
  assert.doesNotMatch(html, /Online/);
});
