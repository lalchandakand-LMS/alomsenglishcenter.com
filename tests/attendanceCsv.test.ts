import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAttendanceCsv } from '../src/utils/attendanceCsv';

test('attendance CSV escapes quotes and prevents spreadsheet formula execution', () => {
  const csv = buildAttendanceCsv([{
    studentName: '=HYPERLINK("https://attacker.example","Open")',
    studentEmail: '\t@SUM(1,1)',
    courseTitle: 'IELTS, Band 8',
    branchName: 'Main "Campus"',
    sessionDate: '2026-12-20',
    mode: 'online',
    status: 'present',
  }]);

  assert.match(csv, /"'=HYPERLINK\(""https:\/\/attacker\.example"",""Open""\)"/);
  assert.match(csv, /"'\t@SUM\(1,1\)"/);
  assert.match(csv, /"IELTS, Band 8"/);
  assert.match(csv, /"Main ""Campus"""/);
  assert.ok(!csv.replace(/\r\n/g, '').includes('\n'));
  assert.ok(csv.includes('\r\n'));
});
