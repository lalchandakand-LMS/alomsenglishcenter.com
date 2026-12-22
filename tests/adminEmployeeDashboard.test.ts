import test from 'node:test';
import assert from 'node:assert/strict';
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
    { role: 'Teacher', count: 2 },
    { role: 'Accountant', count: 1 },
    { role: 'Branch Manager', count: 1 },
    { role: 'Marketing Officer', count: 1 },
    { role: 'Other', count: 2 },
    { role: 'Receptionist', count: 1 },
  ]);
  assert.equal(roles.reduce((total, item) => total + item.count, 0), 8);
});

test('Admin employee dashboard returns an empty role breakdown when there are no employees', () => {
  assert.deepEqual(getAdminEmployeeRoleCounts([]), []);
});
