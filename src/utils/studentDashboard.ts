import type { AttendanceRecord, Enrollment, LiveClass } from '../types/lms';

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Keep SQL DATE values as calendar dates; convert timestamp values in the user's local timezone. */
export function getAttendanceDateKey(value: string): string | null {
  const trimmed = value.trim();
  if (/^\\d{4}-\\d{2}-\\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : localDateKey(parsed);
}

/** Counts an unbroken attendance streak without an artificial seven-day ceiling. */
export function getCurrentStudyStreak(records: AttendanceRecord[], now = new Date()): number {
  const studyDays = new Set(
    records
      .filter((record) => record.status !== 'absent')
      .map((record) => getAttendanceDateKey(record.sessionDate))
      .filter((key): key is string => Boolean(key))
  );

  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!studyDays.has(localDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (studyDays.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Only show future live sessions linked to a course/batch the student can access. */
export function getUpcomingEligibleLiveClasses(
  liveClasses: LiveClass[],
  enrollments: Enrollment[],
  now = Date.now(),
  limit = 3
): LiveClass[] {
  const eligibleEnrollments = enrollments.filter(
    (enrollment) => enrollment.status === undefined || enrollment.status === 'active'
  );

  return liveClasses
    .filter((item) => {
      const scheduledAt = Date.parse(item.scheduledIso);
      if (!item.active || item.trashed || !Number.isFinite(scheduledAt) || scheduledAt < now) return false;
      if (!item.courseId) return false;
      return eligibleEnrollments.some((enrollment) =>
        enrollment.courseId === item.courseId &&
        (!item.batchId || enrollment.batchId === item.batchId)
      );
    })
    .sort((a, b) => Date.parse(a.scheduledIso) - Date.parse(b.scheduledIso))
    .slice(0, Math.max(0, limit));
}
