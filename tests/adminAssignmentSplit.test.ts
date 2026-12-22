import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('Admin assignment CRUD router is mounted behind the Admin role gate', async () => {
  const [admin, assignments] = await Promise.all([
    readFile('server/routes/admin.ts', 'utf8'),
    readFile('server/routes/adminAssignments.ts', 'utf8'),
  ]);
  assert.match(admin, /adminRouter\.use\(requireRole\('admin'\)\);[\s\S]*adminRouter\.use\(adminAssignmentsRouter\);/);
  for (const route of [
    "post('/assignments'",
    "put('/assignments/:assignmentId'",
    "patch('/assignments/:assignmentId'",
    "delete('/assignments/:assignmentId'",
  ]) assert.ok(assignments.includes(route), 'Missing extracted assignment route: ' + route);
  assert.match(assignments, /requireAdminPin/);
});

test('assignment history protection and course/lesson ownership checks remain in the extracted router', async () => {
  const assignments = await readFile('server/routes/adminAssignments.ts', 'utf8');
  assert.match(assignments, /SELECT id FROM courses WHERE id = \? AND trashed = 0/);
  assert.match(assignments, /SELECT id FROM lessons WHERE id = \? AND course_id = \?/);
  assert.match(assignments, /SELECT COUNT\(\*\) AS count FROM assignment_submissions WHERE assignment_id = \?/);
  assert.match(assignments, /submissions\.length|Number\(submissions\?\.count \|\| 0\) > 0/);
  assert.match(assignments, /res\.status\(409\)/);
});
