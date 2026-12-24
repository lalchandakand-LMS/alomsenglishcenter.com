import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getAdminEmployeeRoleCounts } from '../src/utils/adminEmployeeDashboard.js';

test('Admin employee dashboard includes every job title, not only the first four', () => {
  const roles = getAdminEmployeeRoleCounts([
    { jobTitle: 'Teacher' },
    { jobTitle: 'Teacher' },
    { jobTitle: 'Branch Manager' },
    { jobTitle: 'Accountant' },
    { jobTitle: 'Marketing Officer' },
    { jobTitle: 'Receptionist' },
    { jobTitle: '  ' },
    { jobTitle: null },
  ]);

  assert.deepEqual(roles, [
    { role: 'Other', count: 2 },
    { role: 'Teacher', count: 2 },
    { role: 'Accountant', count: 1 },
    { role: 'Branch Manager', count: 1 },
    { role: 'Marketing Officer', count: 1 },
    { role: 'Receptionist', count: 1 },
  ]);
  assert.equal(roles.reduce((total, item) => total + item.count, 0), 8);
});

test('Admin employee dashboard returns an empty role breakdown when there are no employees', () => {
  assert.deepEqual(getAdminEmployeeRoleCounts([]), []);
});

test('Employee dashboard shows unavailable branch-manager and verification KPIs instead of stale or false zero values', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(dashboard, /value: employeeSnapshot\.loading \? '…' : employeeSnapshot\.error \? '—' : employeeSnapshot\.branchManagerTotal \?\? branchManagerCount \?\? '—'/);
  assert.match(dashboard, /analyticsSummary\?\.pendingTeacherVerificationCount \?\? '—'/);
  assert.match(dashboard, /employeeSnapshot\.loading\s*\?\s*'…'\s*:\s*employeeSnapshot\.error\s*\?\s*'—'\s*:\s*employeeSnapshot\.branchManagerTotal\s*\?\?\s*branchManagerCount\s*\?\?\s*'—'/);
  assert.match(dashboard, /employeeSnapshot\.loading\s*\?\s*'…'\s*:\s*employeeSnapshot\.error\s*\?\s*'—'\s*:\s*employeeSnapshot\.activeEmployees/);
  assert.match(dashboard, /employeeSnapshot\.loading\s*\?\s*'…'\s*:\s*employeeSnapshot\.error\s*\?\s*'—'\s*:\s*employeeSnapshot\.inactiveEmployees/);
});
