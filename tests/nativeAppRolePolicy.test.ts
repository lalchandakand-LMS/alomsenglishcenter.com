import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedNativeAppRole } from '../server/routes/auth.js';

test('Native app accepts Student and Teacher roles only', () => {
  assert.equal(isAllowedNativeAppRole('student'), true);
  assert.equal(isAllowedNativeAppRole('teacher'), true);
  assert.equal(isAllowedNativeAppRole(' Student '), true);
  assert.equal(isAllowedNativeAppRole('ADMIN'), false);
  assert.equal(isAllowedNativeAppRole('guardian'), false);
  assert.equal(isAllowedNativeAppRole('branch_manager'), false);
  assert.equal(isAllowedNativeAppRole(null), false);
  assert.equal(isAllowedNativeAppRole(undefined), false);
});
