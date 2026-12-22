import test from 'node:test';
import assert from 'node:assert/strict';
import { getUpcomingAdminLiveClasses } from '../src/utils/adminDashboardData.js';

test('upcoming Admin live classes are sorted, bounded and exclude past or trashed rows', () => {
  const now = Date.parse('2026-12-22T09:00:00.000Z');
  const classes = [
    { id: 'later', scheduledIso: '2026-12-24T09:00:00.000Z', active: true },
    { id: 'past', scheduledIso: '2026-12-21T09:00:00.000Z', active: true },
    { id: 'soonest', scheduledIso: '2026-12-22T09:30:00.000Z', active: true },
    { id: 'paused', scheduledIso: '2026-12-22T10:00:00.000Z', active: false },
    { id: 'trashed', scheduledIso: '2026-12-22T09:15:00.000Z', active: true, trashed: true },
    { id: 'invalid', scheduledIso: 'not-a-date', active: true },
    { id: 'fourth', scheduledIso: '2026-12-23T09:00:00.000Z', active: true },
    { id: 'fifth', scheduledIso: '2026-12-23T10:00:00.000Z', active: true },
    { id: 'sixth', scheduledIso: '2026-12-23T11:00:00.000Z', active: true },
  ];
  const upcoming = getUpcomingAdminLiveClasses(classes, now, 5);
  assert.deepEqual(upcoming.map((item) => item.id), ['soonest', 'paused', 'fourth', 'fifth', 'sixth']);
  assert.equal(getUpcomingAdminLiveClasses(classes, now, 0).length, 0);
  assert.deepEqual(getUpcomingAdminLiveClasses([], now), [], 'an empty schedule must render an empty state');
  assert.deepEqual(getUpcomingAdminLiveClasses([{ id: 'past-only', scheduledIso: '2026-12-21T09:00:00.000Z' }], now), []);
});


test('attendance dashboard course count counts distinct non-empty course IDs', async () => {
  const { getDistinctAttendanceCourseCount } = await import('../src/utils/attendanceDashboardData.js');
  assert.equal(getDistinctAttendanceCourseCount([
    { courseId: 'course-a' },
    { courseId: 'course-a' },
    { courseId: 'course-b' },
    { courseId: '' },
    { courseId: null },
    {},
  ]), 2);
  assert.equal(getDistinctAttendanceCourseCount([]), 0);
});
