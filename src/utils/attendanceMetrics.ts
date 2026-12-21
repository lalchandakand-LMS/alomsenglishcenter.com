export function calculateAttendanceRate(records: readonly { status: string }[]): number {
  const eligibleRecords = records.filter((record) => record.status !== 'excused');
  if (eligibleRecords.length === 0) return 0;
  const attendedRecords = eligibleRecords.filter((record) => record.status === 'present' || record.status === 'late').length;
  return Math.round((attendedRecords / eligibleRecords.length) * 100);
}
