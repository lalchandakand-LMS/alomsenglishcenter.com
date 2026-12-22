export interface AttendanceCourseReference {
  courseId?: string | null;
}

/** Count distinct courses represented by attendance rows. */
export function getDistinctAttendanceCourseCount(records: AttendanceCourseReference[]): number {
  return new Set(records.map((record) => record.courseId?.trim()).filter((courseId): courseId is string => Boolean(courseId))).size;
}
