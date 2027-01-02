import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

test('Admin workspace keeps the viewport fixed and scrolls only the content panel', () => {
  const shell = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PortalWorkspaceShell.tsx'), 'utf8');
  assert.match(shell, /role === 'admin' \? 'h-dvh min-h-0 overflow-hidden' : 'min-h-screen'/, 'Admin shell must not grow the document beyond the viewport');
  assert.match(shell, /role === 'admin' \? 'h-full min-h-0 overflow-x-hidden overflow-y-hidden' : ''/, 'Admin content column must stay inside the viewport');
  assert.match(shell, /role === 'admin' \? 'flex-1 min-h-0 min-w-0 w-full max-w-full overflow-x-hidden overflow-y-auto overscroll-contain' : 'flex-none'/, 'only the Admin main content should scroll');
});
