export type AttendanceDraftStatus = 'present' | 'late' | 'absent' | 'excused' | '';
export interface AttendanceDraftStudent {
  uid: string;
  email: string;
  displayName: string;
  branchName: string;
}

export function getPendingAttendanceStudents(
  statuses: Record<string, AttendanceDraftStatus>,
  students: Record<string, AttendanceDraftStudent>
): AttendanceDraftStudent[] {
  return Object.keys(statuses).filter((uid) => Boolean(statuses[uid]))
    .map((uid) => students[uid]).filter(Boolean);
}

export function markAttendancePagePresent(
  statuses: Record<string, AttendanceDraftStatus>,
  students: AttendanceDraftStudent[]
): Record<string, AttendanceDraftStatus> {
  return { ...statuses, ...Object.fromEntries(students.map((student) => [student.uid, 'present' as const])) };
}

export function removeSavedAttendanceStatuses(
  statuses: Record<string, AttendanceDraftStatus>,
  savedIds: string[]
): Record<string, AttendanceDraftStatus> {
  const remaining = { ...statuses };
  for (const uid of savedIds) delete remaining[uid];
  return remaining;
}

export function isAttendanceDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
