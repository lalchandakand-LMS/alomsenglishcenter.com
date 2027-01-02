import assert from 'node:assert/strict';
import test from 'node:test';
import { getPendingAttendanceStudents, isAttendanceDate, markAttendancePagePresent, removeSavedAttendanceStatuses } from '../src/utils/attendanceDraft';

const first = { uid: '1', email: 'one@example.test', displayName: 'One', branchName: 'Dhaka' };
const second = { uid: '2', email: 'two@example.test', displayName: 'Two', branchName: 'Dhaka' };

test('attendance drafts retain selections across pages and remove only successful saves', () => {
  const firstPage = markAttendancePagePresent({}, [first]);
  const bothPages = markAttendancePagePresent(firstPage, [second]);
  assert.deepEqual(bothPages, { '1': 'present', '2': 'present' });
  assert.deepEqual(getPendingAttendanceStudents(bothPages, { '1': first, '2': second }), [first, second]);
  assert.deepEqual(removeSavedAttendanceStatuses(bothPages, ['1']), { '2': 'present' });
  assert.deepEqual(bothPages, { '1': 'present', '2': 'present' });
});

test('attendance dates must be real calendar dates', () => {
  assert.equal(isAttendanceDate('2028-02-29'), true);
  assert.equal(isAttendanceDate('2027-02-29'), false);
  assert.equal(isAttendanceDate('2027-02-31'), false);
  assert.equal(isAttendanceDate(''), false);
});
