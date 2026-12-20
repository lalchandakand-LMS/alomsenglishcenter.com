import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations, type DatabaseAdapter } from '../server/db/adapter.js';
import {
  runLiveClassReminderCycle,
  setLiveClassReminderMailerForTests,
} from '../server/services/liveClassReminders.js';

async function insertUser(db: DatabaseAdapter, uid: string, role: string, now: string): Promise<void> {
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    [uid, uid, `${uid}@reminder.test`, 'test-hash', uid, '', role, '', now]
  );
}

async function insertLiveClass(
  db: DatabaseAdapter,
  id: string,
  instructorId: string,
  scheduledIso: string,
  now: string,
  courseId: string | null = null,
  batchId: string | null = null,
): Promise<void> {
  await db.run(
    `INSERT INTO live_classes (
      id, title, instructor_name, instructor_id, track, branch_id, branch_name,
      scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked,
      meeting_link, active, created_at, class_mode, course_id, batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?, 'external', ?, ?)`,
    [id, 'QA Reminder Class', instructorId, instructorId, 'IELTS', '', 'Main Campus', scheduledIso, scheduledIso, 60, 150, 'https://meet.example.test/class', now, courseId, batchId]
  );
}

test('live class reminders email teachers, eligible batch students and linked guardians once at 30 and 10 minutes', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  const now = new Date('2026-12-20T12:00:00.000Z');
  const nowIso = now.toISOString();
  const classId = 'qa-reminder-live-class';
  const teacherId = 'qa-reminder-teacher';
  const studentId = 'qa-reminder-student';
  const otherBatchStudentId = 'qa-reminder-other-batch-student';
  const guardianId = 'qa-reminder-guardian';
  const sent: Array<{ email: string; role: string; reminderMinutes: number }> = [];
  try {
    await runMigrations(db);
    await insertUser(db, teacherId, 'teacher', nowIso);
    await insertUser(db, studentId, 'student', nowIso);
    await insertUser(db, otherBatchStudentId, 'student', nowIso);
    await insertUser(db, guardianId, 'guardian', nowIso);
    const courseId = 'qa-reminder-course';
    const batchId = 'qa-reminder-batch';
    await db.run(
      'INSERT INTO courses (id, title, subtitle, category, level, instructor_name, instructor_id, branch_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [courseId, 'QA Reminder Course', '', 'IELTS', 'intermediate', teacherId, teacherId, '', nowIso, nowIso]
    );
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [batchId, courseId, 'QA Reminder Batch', '2026-01-01', '2027-01-01', nowIso]
    );
    const otherBatchId = 'qa-reminder-other-batch';
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [otherBatchId, courseId, 'QA Other Batch', '2026-01-01', '2027-01-01', nowIso]
    );
    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, batch_id, status) VALUES (?, ?, ?, ?, ?, ?)',
      ['qa-reminder-enrollment', studentId, courseId, nowIso, batchId, 'active']
    );
    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, batch_id, status) VALUES (?, ?, ?, ?, ?, ?)',
      ['qa-reminder-other-enrollment', otherBatchStudentId, courseId, nowIso, otherBatchId, 'active']
    );
    await db.run(
      'INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['qa-reminder-guardian-report', guardianId, `${guardianId}@reminder.test`, studentId, studentId, 'Main Campus', 'QA', 90, 85, '', 'test', nowIso]
    );
    await insertLiveClass(db, classId, teacherId, new Date(now.getTime() + 25 * 60_000).toISOString(), nowIso, courseId, batchId);
    setLiveClassReminderMailerForTests(async ({ email, role, reminderMinutes }) => {
      sent.push({ email, role, reminderMinutes });
    });

    const thirtyMinuteCycle = await runLiveClassReminderCycle({ db, now });
    assert.equal(thirtyMinuteCycle.classesScanned, 1);
    assert.equal(thirtyMinuteCycle.emailsSent, 3);
    assert.equal(thirtyMinuteCycle.notificationsCreated, 3);
    assert.deepEqual(new Set(sent.map((item) => item.role)), new Set(['teacher', 'student', 'guardian']));
    assert.ok(sent.every((item) => item.reminderMinutes === 30));

    const repeatedCycle = await runLiveClassReminderCycle({ db, now });
    assert.equal(repeatedCycle.emailsSent, 0, 'A repeated scheduler cycle must not duplicate sent reminders.');
    assert.equal(repeatedCycle.notificationsCreated, 0, 'A repeated scheduler cycle must not duplicate in-app reminders.');

    const tenMinuteNow = new Date(now.getTime() + 17 * 60_000);
    const tenMinuteCycle = await runLiveClassReminderCycle({ db, now: tenMinuteNow });
    assert.equal(tenMinuteCycle.emailsSent, 3);
    assert.equal(tenMinuteCycle.notificationsCreated, 3);
    assert.equal(sent.filter((item) => item.reminderMinutes === 10).length, 3);

    const notifications = await db.all<{ user_id: string; reminder_type: string }>(
      'SELECT user_id, reminder_type FROM user_notifications WHERE related_id = ?',
      [classId]
    );
    assert.equal(notifications.length, 6);
    assert.deepEqual(new Set(notifications.map((row) => row.reminder_type)), new Set(['live-class-30m', 'live-class-10m']));
    const otherBatchNotifications = await db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM user_notifications WHERE user_id = ?',
      [otherBatchStudentId]
    );
    assert.equal(Number(otherBatchNotifications?.total), 0, 'Students enrolled in a different batch of the same course must not receive this class reminder.');
    assert.equal(new Set(notifications.map((row) => row.user_id)).size, 3);

    const deliveries = await db.all<{ status: string; reminder_minutes: number; attempts: number }>(
      'SELECT status, reminder_minutes, attempts FROM live_class_reminder_deliveries WHERE live_class_id = ? ORDER BY reminder_minutes DESC',
      [classId]
    );
    assert.equal(deliveries.length, 6);
    assert.ok(deliveries.every((row) => row.status === 'sent' && Number(row.attempts) === 1));
  } finally {
    setLiveClassReminderMailerForTests(null);
    await db.close();
  }
});

test('live class reminder delivery retries a failed email safely and ignores cancelled classes', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  const now = new Date('2026-12-20T15:00:00.000Z');
  const nowIso = now.toISOString();
  const teacherId = 'qa-reminder-retry-teacher';
  let failOnce = true;
  let sends = 0;
  try {
    await runMigrations(db);
    await insertUser(db, teacherId, 'teacher', nowIso);
    await insertLiveClass(db, 'qa-reminder-retry-class', teacherId, new Date(now.getTime() + 5 * 60_000).toISOString(), nowIso);
    await insertLiveClass(db, 'qa-reminder-cancelled-class', teacherId, new Date(now.getTime() + 5 * 60_000).toISOString(), nowIso);
    await db.run("UPDATE live_classes SET active = 0 WHERE id = 'qa-reminder-cancelled-class'");

    setLiveClassReminderMailerForTests(async () => {
      sends += 1;
      if (failOnce) {
        failOnce = false;
        throw new Error('temporary provider failure');
      }
    });

    const first = await runLiveClassReminderCycle({ db, now });
    assert.equal(first.emailsSent, 0);
    const failed = await db.get<{ status: string; attempts: number }>(
      "SELECT status, attempts FROM live_class_reminder_deliveries WHERE live_class_id = 'qa-reminder-retry-class'"
    );
    assert.equal(failed?.status, 'failed');
    assert.equal(Number(failed?.attempts), 1);

    const second = await runLiveClassReminderCycle({ db, now });
    assert.equal(second.emailsSent, 1);
    assert.equal(sends, 2);
    const delivered = await db.get<{ status: string; attempts: number }>(
      "SELECT status, attempts FROM live_class_reminder_deliveries WHERE live_class_id = 'qa-reminder-retry-class'"
    );
    assert.equal(delivered?.status, 'sent');
    assert.equal(Number(delivered?.attempts), 2);
    const cancelledDeliveries = await db.get<{ total: number }>(
      "SELECT COUNT(*) AS total FROM live_class_reminder_deliveries WHERE live_class_id = 'qa-reminder-cancelled-class'"
    );
    assert.equal(Number(cancelledDeliveries?.total), 0);
  } finally {
    setLiveClassReminderMailerForTests(null);
    await db.close();
  }
});


test('standalone live-class reminders reach only students who booked the session and their linked guardians', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  const now = new Date('2026-12-20T18:00:00.000Z');
  const nowIso = now.toISOString();
  const teacherId = 'qa-reminder-standalone-teacher';
  const studentId = 'qa-reminder-standalone-student';
  const unbookedStudentId = 'qa-reminder-standalone-unbooked';
  const guardianId = 'qa-reminder-standalone-guardian';
  const classId = 'qa-reminder-standalone-class';
  const sent: Array<{ email: string; role: string; reminderMinutes: number }> = [];
  try {
    await runMigrations(db);
    await insertUser(db, teacherId, 'teacher', nowIso);
    await insertUser(db, studentId, 'student', nowIso);
    await insertUser(db, unbookedStudentId, 'student', nowIso);
    await insertUser(db, guardianId, 'guardian', nowIso);
    await db.run(
      'INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['qa-reminder-standalone-report', guardianId, `${guardianId}@reminder.test`, studentId, studentId, 'Main Campus', 'QA', 90, 85, '', 'test', nowIso]
    );
    await insertLiveClass(db, classId, teacherId, new Date(now.getTime() + 25 * 60_000).toISOString(), nowIso);
    await db.run(
      'INSERT INTO live_class_bookings (id, live_class_id, user_id, booked_at) VALUES (?, ?, ?, ?)',
      ['qa-reminder-standalone-booking', classId, studentId, nowIso]
    );
    setLiveClassReminderMailerForTests(async ({ email, role, reminderMinutes }) => {
      sent.push({ email, role, reminderMinutes });
    });

    const result = await runLiveClassReminderCycle({ db, now });
    assert.equal(result.emailsSent, 3);
    assert.equal(result.notificationsCreated, 3);
    assert.deepEqual(new Set(sent.map((item) => item.role)), new Set(['teacher', 'student', 'guardian']));
    assert.ok(sent.every((item) => item.reminderMinutes === 30));

    const studentNotifications = await db.all<{ user_id: string }>(
      'SELECT user_id FROM user_notifications WHERE related_id = ? ORDER BY user_id',
      [classId]
    );
    assert.deepEqual(new Set(studentNotifications.map((row) => row.user_id)), new Set([teacherId, studentId, guardianId]));
    assert.equal(studentNotifications.some((row) => row.user_id === unbookedStudentId), false);
  } finally {
    setLiveClassReminderMailerForTests(null);
    await db.close();
  }
});
