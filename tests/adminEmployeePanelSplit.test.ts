import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('Admin dashboard mounts the extracted employee management panel with branch and language context', async () => {
  const dashboard = await readFile('src/components/AdminDashboardView.tsx', 'utf8');
  const operations = await readFile('src/components/AdminOperationsPanels.tsx', 'utf8');
  const panel = await readFile('src/components/AdminEmployeeManagementPanel.tsx', 'utf8');
  assert.match(operations, /import \{ AdminEmployeeManagementPanel \} from '\.\/AdminEmployeeManagementPanel';/);
  assert.match(operations, /<AdminEmployeeManagementPanel campuses=\{campuses\} lang=\{lang\} onNotify=\{onNotify\} \/>/);
  assert.match(dashboard, /<AdminOperationsPanels/);
  assert.match(panel, /apiClient\.getAdminEmployees\(\)/);
  assert.match(panel, /apiClient\.createEmployee\(form\)/);
  assert.match(panel, /apiClient\.updateEmployee\(editingUid/);
  assert.match(panel, /apiClient\.getAdminEmployeeAudit\(\)/);
  assert.match(panel, /EMPLOYEE_PERMISSION_PRESETS/);
});

test('extracted employee panel preserves create/edit permission and branch validation inputs', async () => {
  const panel = await readFile('src/components/AdminEmployeeManagementPanel.tsx', 'utf8');
  assert.match(panel, /Full name/);
  assert.match(panel, /Email/);
  assert.match(panel, /Select explicit permissions/);
  assert.match(panel, /Assigned branch/);
  assert.match(panel, /Create employee/);
  assert.match(panel, /Edit access/);
  assert.match(panel, /Employee activity audit log/);
});
