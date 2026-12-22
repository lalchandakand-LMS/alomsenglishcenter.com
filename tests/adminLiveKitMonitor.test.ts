import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminLiveKitMonitor } from '../src/components/AdminLiveKitMonitor';

test('Admin LiveKit monitor renders its health summary and refresh control', () => {
  const markup = renderToStaticMarkup(createElement(AdminLiveKitMonitor));
  assert.match(markup, /AEC LiveKit Server Health/);
  assert.match(markup, /Checking…/);
  assert.match(markup, /Private SFU status/);
  assert.match(markup, /refreshes every 30 seconds/);
  assert.match(markup, /Refresh/);
});
