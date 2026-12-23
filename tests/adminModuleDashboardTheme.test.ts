import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminModuleDashboard } from '../src/components/AdminModuleDashboard';

test('Admin module dashboard renders readable dark and light surfaces', () => {
  const base = {
    title: 'Dashboard QA',
    description: 'Theme verification',
    stats: [{ label: 'Students', value: 12, detail: 'Active learners' }],
    actions: [{ label: 'Open module', onClick: () => undefined }],
  };
  const dark = renderToStaticMarkup(createElement(AdminModuleDashboard, { ...base, isDark: true, lang: 'en' }));
  const light = renderToStaticMarkup(createElement(AdminModuleDashboard, { ...base, isDark: false, lang: 'bn' }));

  assert.match(dark, /bg-slate-950\/70/);
  assert.match(dark, /text-orange-300/);
  assert.match(dark, /AEC · Premium Admin Workspace/);
  assert.match(light, /bg-white\/90/);
  assert.match(light, /text-slate-900/);
  assert.match(light, /AEC · মডিউল ওয়ার্কস্পেস/);
  assert.match(light, /দ্রুত কাজ/);
});

test('all seven Admin module dashboards receive the selected theme and language', async () => {
  const source = (await readFile('src/components/AdminDashboardView.tsx', 'utf8')) + (await readFile('src/components/AdminOperationsPanels.tsx', 'utf8'));
  const tabs = [
    'course-dashboard',
    'payments-dashboard',
    'marketing-dashboard',
    'admissions-dashboard',
    'attendance-dashboard',
    'live-classes-dashboard',
    'employee-dashboard',
  ];
  for (const tab of tabs) {
    const start = source.indexOf("if (tab === '" + tab + "')");
    assert.ok(start >= 0, 'Missing module dashboard branch: ' + tab);
    const next = source.indexOf("if (tab === '", start + 1);
    const branch = source.slice(start, next < 0 ? undefined : next);
    assert.match(branch, /isDark=\{isDark\}/, tab + ' must receive Admin theme state');
    assert.match(branch, /lang=\{lang\}/, tab + ' must receive selected language');
  }
});
