export interface TeacherAttendanceDailySummary {
  sessionDate: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
}

export function getTeacherAttendanceDaySummary(
  summaries: TeacherAttendanceDailySummary[],
  targetDateKey: string,
  getDateKey: (value: string) => string
): TeacherAttendanceDailySummary {
  return summaries.find((item) => getDateKey(item.sessionDate) === targetDateKey) ?? {
    sessionDate: targetDateKey,
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
  };
}
