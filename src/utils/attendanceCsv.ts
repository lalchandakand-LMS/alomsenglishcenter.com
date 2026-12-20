export interface AttendanceCsvRecord {
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  branchName: string;
  sessionDate: string;
  mode: string;
  status: string;
}

export function buildAttendanceCsv(records: AttendanceCsvRecord[]): string {
  const headers = ['Student', 'Email', 'Course', 'Branch', 'Session date', 'Mode', 'Status'];
  const escapeCell = (value: unknown) => {
    const raw = String(value ?? '');
    // Spreadsheet applications may execute cells beginning with formula markers.
    const safe = /^[\u0000-\u0020]*[=+\-@]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows = records.map((record) => [
    record.studentName, record.studentEmail, record.courseTitle, record.branchName,
    record.sessionDate, record.mode, record.status,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}

export function downloadAttendanceCsv(records: AttendanceCsvRecord[], filenamePrefix = 'attendance'): void {
  const csv = buildAttendanceCsv(records);
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filenamePrefix + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
