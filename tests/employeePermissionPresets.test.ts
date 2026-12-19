import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPLOYEE_PERMISSION_PRESETS } from '../src/utils/employeePermissionPresets.js';

test('employee presets include the institution job titles without granting access by title', () => {
  const byKey = new Map(EMPLOYEE_PERMISSION_PRESETS.map((preset) => [preset.key, preset]));
  for (const key of ['manager', 'teacher', 'branch-manager', 'admission-officer', 'accountant', 'marketing-officer', 'hr-officer', 'support-staff']) {
    assert.ok(byKey.has(key), `missing employee preset: ${key}`);
  }
  assert.equal(byKey.get('manager')?.jobTitle, 'Manager');
  assert.equal(byKey.get('support-staff')?.jobTitle, 'Support Staff');
  assert.equal(byKey.get('hr-officer')?.jobTitle, 'HR Officer');
  assert.deepEqual(byKey.get('hr-officer')?.permissions, ['hr.directory.read']);
  assert.deepEqual(byKey.get('support-staff')?.permissions, []);
  assert.ok(byKey.get('hr-officer')?.permissions.every((permission) => permission === 'hr.directory.read'));
  assert.ok(byKey.get('manager')?.permissions.every((permission) => permission.endsWith('.read')));
  assert.ok(EMPLOYEE_PERMISSION_PRESETS.every((preset) => !preset.permissions.includes('admin')));
});
