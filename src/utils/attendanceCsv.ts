export interface AttendanceCsvRecord {
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  branchName: string;
  sessionDate: string;
  mode: string;
  status: string;
}

export function downloadAttendanceCsv(records: AttendanceCsvRecord[], filenamePrefix = 'attendance'): void {
  const headers = ['Student', 'Email', 'Course', 'Branch', 'Session date', 'Mode', 'Status'];
  const escapeCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const rows = records.map((record) => [
    record.studentName,
    record.studentEmail,
    record.courseTitle,
    record.branchName,
    record.sessionDate,
    record.mode,
    record.status,
  ]);
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
