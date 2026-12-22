import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminModuleDashboard } from '../src/components/AdminModuleDashboard';

test('premium module dashboard renders localized heading, KPI values and accessible actions', () => {
  const markup = renderToStaticMarkup(createElement(AdminModuleDashboard, {
    title: 'Course Module Dashboard',
    description: 'Monitor learning programmes.',
    lang: 'en',
    isDark: true,
    stats: [
      { label: 'Published courses', value: 24, detail: 'Available to students' },
      { label: 'Draft courses', value: 6, detail: 'Awaiting review' },
    ],
    actions: [{ label: 'Manage courses', onClick: () => undefined }],
  }));

  assert.match(markup, /data-testid="admin-module-dashboard"/);
  assert.match(markup, /Course Module Dashboard/);
  assert.match(markup, /Published courses/);
  assert.match(markup, />24</);
  assert.match(markup, /Available to students/);
  assert.match(markup, /Quick actions/);
  assert.match(markup, /Manage courses/);
  assert.match(markup, /focus-visible:ring-2/);
  assert.match(markup, /prefers-reduced-motion: reduce/);
});

test('premium module dashboard formats KPI numbers for Bengali and supports light theme', () => {
  const markup = renderToStaticMarkup(createElement(AdminModuleDashboard, {
    title: 'কোর্স ড্যাশবোর্ড',
    description: 'কোর্স পর্যবেক্ষণ করুন।',
    lang: 'bn',
    isDark: false,
    stats: [{ label: 'শিক্ষার্থী', value: 1234, detail: 'নিবন্ধিত' }],
    actions: [{ label: 'কোর্স পরিচালনা', onClick: () => undefined }],
  }));

  assert.match(markup, /কোর্স ড্যাশবোর্ড/);
  assert.match(markup, /মডিউল ওয়ার্কস্পেস/);
  assert.match(markup, /১,২৩৪/);
  assert.match(markup, /দ্রুত কাজ/);
  assert.match(markup, /bg-white\/90/);
});
