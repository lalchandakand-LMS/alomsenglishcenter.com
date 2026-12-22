import assert from 'node:assert/strict';
import test from 'node:test';
import { getTeacherAttendanceDaySummary } from '../src/utils/teacherAttendanceSummary';

test('teacher dashboard uses the complete daily aggregate when attendance exceeds 300 rows', () => {
  const summaries = [{
    sessionDate: '2026-12-22',
    total: 425,
    present: 350,
    late: 25,
    absent: 40,
    excused: 10,
  }];

  const today = getTeacherAttendanceDaySummary(summaries, '2026-12-22', (value) => value);

  assert.deepEqual(today, {
    sessionDate: '2026-12-22',
    total: 425,
    present: 350,
    late: 25,
    absent: 40,
    excused: 10,
  });
  assert.ok(today.total > 300);
});

test('teacher dashboard returns zero counts when a date has no attendance', () => {
  assert.deepEqual(
    getTeacherAttendanceDaySummary([], '2026-12-21', (value) => value),
    { sessionDate: '2026-12-21', total: 0, present: 0, late: 0, absent: 0, excused: 0 }
  );
});
