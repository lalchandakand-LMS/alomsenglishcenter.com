import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateAttendanceRate } from '../src/utils/attendanceMetrics';

test('attendance rate excludes excused records from the denominator', () => {
  assert.equal(calculateAttendanceRate([
    { status: 'present' },
    { status: 'late' },
    { status: 'absent' },
    { status: 'excused' },
    { status: 'excused' },
  ]), 67);
});

test('attendance rate returns zero when every record is excused or no records exist', () => {
  assert.equal(calculateAttendanceRate([{ status: 'excused' }, { status: 'excused' }]), 0);
  assert.equal(calculateAttendanceRate([]), 0);
});

test('attendance rate counts only present and late as attended', () => {
  assert.equal(calculateAttendanceRate([
    { status: 'present' },
    { status: 'late' },
    { status: 'absent' },
    { status: 'unknown' },
  ]), 50);
});
