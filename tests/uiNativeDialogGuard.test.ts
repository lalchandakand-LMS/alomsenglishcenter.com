import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(path);
    return /\\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('Admin feedback uses an accessible dismissible toast and confirmation uses a custom modal', () => {
  const admin = readFileSync(resolve('src/components/AdminDashboardView.tsx'), 'utf8');
  assert.match(admin, /data-testid="admin-feedback-toast"/);
  assert.match(admin, /role="status"/);
  assert.match(admin, /aria-live="polite"/);
  assert.match(admin, /aria-atomic="true"/);
  assert.match(admin, /aria-label=\\{lang === 'bn' \\? 'বার্তা বন্ধ করুন' : 'Dismiss message'\\}/);
  assert.match(admin, /role="alertdialog"/);
  assert.match(admin, /aria-modal="true"/);
  assert.match(admin, /No, Go Back/);
  assert.match(admin, /Yes, Confirm/);
  assert.match(admin, /disabled=\\{saveActionBusy\\}/);
});

test('application components do not call blocking native alert or confirm dialogs', () => {
  const files = listTypeScriptFiles(resolve('src/components')).concat(resolve('src/App.tsx'));
  const offenders: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    if (/\\bwindow\\s*\\.\\s*(?:alert|confirm)\\s*\\(/.test(source) || /(?<![\\w$.])(?:alert|confirm)\\s*\\(/.test(source)) {
      offenders.push(file);
    }
  }
  assert.deepEqual(offenders, [], 'replace blocking browser dialogs with the app toast or confirmation modal');
});

test('global stylesheet defines each keyframe only once', () => {
  const css = readFileSync(resolve('src/index.css'), 'utf8');
  const names = [...css.matchAll(/@keyframes\\s+([\\w-]+)/g)].map((match) => match[1]);
  const duplicates = [...new Set(names)].filter((name) => names.filter((candidate) => candidate === name).length > 1);
  assert.deepEqual(duplicates, [], 'duplicate keyframe names can override unrelated component animations');
});
