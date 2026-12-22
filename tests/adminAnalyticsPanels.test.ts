import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminAnalyticsOverviewPanel, AdminVisitorAnalyticsSummary } from '../src/components/AdminAnalyticsPanels';

test('Admin analytics overview renders its accessible range controls and loading state', () => {
  const markup = renderToStaticMarkup(createElement(AdminAnalyticsOverviewPanel, {
    lang: 'en',
    panelCls: 'panel-theme',
    mutedText: 'muted-theme',
  }));
  assert.match(markup, /data-testid="admin-analytics-overview"/);
  assert.match(markup, /Analytics Overview/);
  assert.match(markup, /aria-label="Analytics date range"/);
  assert.match(markup, /30D/);
  assert.match(markup, /Loading analytics data/);
});

test('Admin visitor summary renders localized heading and details action', () => {
  const markup = renderToStaticMarkup(createElement(AdminVisitorAnalyticsSummary, {
    lang: 'bn',
    panelCls: 'panel-theme',
    mutedText: 'muted-theme',
    onDetails: () => undefined,
  }));
  assert.match(markup, /ভিজিটর অ্যানালিটিক্স সারাংশ/);
  assert.match(markup, /বিস্তারিত দেখুন/);
  assert.match(markup, /ভিজিটর ডেটা লোড হচ্ছে/);
});
