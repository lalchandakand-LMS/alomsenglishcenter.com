import crypto from 'node:crypto';
import { ENV } from '../config/env.js';
import { getDb, type DatabaseAdapter } from '../db/adapter.js';

type ReminderClass = {
  id: string;
  title: string;
  instructor_id: string;
  instructor_name: string;
  track: string;
  branch_name: string;
  scheduled_iso: string;
  scheduled_at_label: string;
  duration_minutes: number;
  meeting_link: string;
  course_id: string | null;
  batch_id: string | null;
};

type ReminderRecipient = {
  uid: string;
  email: string;
  display_name: string;
  role: 'student' | 'guardian' | 'teacher';
};

type ReminderMailer = (input: {
  email: string;
  name: string;
  role: ReminderRecipient['role'];
  liveClass: ReminderClass;
  reminderMinutes: 10 | 30;
}) => Promise<void>;

let testMailer: ReminderMailer | null = null;
let reminderTimer: ReturnType<typeof setInterval> | null = null;

export function setLiveClassReminderMailerForTests(mailer: ReminderMailer | null): void {
  testMailer = mailer;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

async function sendReminderEmail(input: Parameters<ReminderMailer>[0]): Promise<void> {
  if (testMailer) {
    await testMailer(input);
    return;
  }
  if (!ENV.resendApiKey || !ENV.emailFrom) {
    throw new Error('Live-class reminder email is not configured.');
  }
  const title = escapeHtml(input.liveClass.title);
  const subjectTitle = input.liveClass.title.replace(/[\\r\\n]+/g, ' ').slice(0, 120);
  const name = escapeHtml(input.name || (input.role === 'teacher' ? 'Teacher' : 'Learner'));
  const dateLabel = new Date(input.liveClass.scheduled_iso).toLocaleString('en-BD', {
    timeZone: 'Asia/Dhaka', dateStyle: 'full', timeStyle: 'short',
  });
  const safeMeetingLink = (() => {
    try {
      const url = new URL(input.liveClass.meeting_link);
      return url.protocol === 'https:' ? url.toString() : '';
    } catch {
      return '';
    }
  })();
  const roleCopy = input.role === 'teacher'
    ? 'Your scheduled class is approaching.'
    : input.role === 'guardian'
      ? 'A class booked by your linked learner is approaching.'
      : 'Your booked class is approaching.';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ENV.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      from: ENV.emailFrom,
      to: [input.email],
      subject: `Class reminder: ${subjectTitle} starts in ${input.reminderMinutes} minutes`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#172033"><h2 style="color:#0e7490">Alom's English Center</h2><p>Hello ${name},</p><p>${roleCopy}</p><div style="padding:16px;border:1px solid #dbeafe;border-radius:12px;background:#f8fafc"><h3 style="margin:0 0 8px">${title}</h3><p style="margin:4px 0">Starts in <strong>${input.reminderMinutes} minutes</strong></p><p style="margin:4px 0">${escapeHtml(dateLabel)}</p><p style="margin:4px 0">Teacher: ${escapeHtml(input.liveClass.instructor_name || '')}</p><p style="margin:4px 0">Branch / Track: ${escapeHtml([input.liveClass.branch_name, input.liveClass.track].filter(Boolean).join(' · '))}</p>${safeMeetingLink ? `<p style="margin:16px 0 0"><a href="${escapeHtml(safeMeetingLink)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#0891b2;color:#fff;text-decoration:none;font-weight:700">Join class</a></p>` : '<p style="margin:16px 0 0">Open your Student or Teacher Panel on the LMS to join the class.</p>'}</div><p style="margin-top:18px;color:#64748b;font-size:12px">This is an automatic reminder for a scheduled live class. If the schedule has changed, please check your LMS panel.</p></div>`,
      text: `Hello ${input.name || 'there'}, ${input.liveClass.title} starts in ${input.reminderMinutes} minutes on ${dateLabel}. Open your Alom's English Center LMS panel to join.`,
    }),
  });
  if (!response.ok) throw new Error(`Reminder email provider returned HTTP ${response.status}.`);
}

type InAppRecipient = {
  uid: string;
  email: string;
  display_name: string;
  role: 'student' | 'guardian' | 'teacher';
};

async function getEnrolledStudents(db: DatabaseAdapter, liveClass: ReminderClass): Promise<InAppRecipient[]> {
  const courseId = String(liveClass.course_id || '').trim();
  const batchId = String(liveClass.batch_id || '').trim();
  const [enrolledRows, bookedRows] = await Promise.all([
    courseId && batchId
      ? db.all<InAppRecipient>(
          `SELECT DISTINCT u.uid, u.email, u.display_name, 'student' AS role
           FROM enrollments e
           INNER JOIN users u ON u.uid = e.user_id AND u.role = 'student' AND u.active = 1
           INNER JOIN course_batches b ON b.id = e.batch_id AND b.course_id = e.course_id AND b.active = 1
           INNER JOIN courses c ON c.id = e.course_id AND c.published = 1 AND c.trashed = 0
           WHERE e.course_id = ? AND e.batch_id = ? AND e.status = 'active'`,
          [courseId, batchId]
        )
      : Promise.resolve([] as InAppRecipient[]),
    db.all<InAppRecipient>(
      `SELECT DISTINCT u.uid, u.email, u.display_name, 'student' AS role
       FROM live_class_bookings b
       INNER JOIN users u ON u.uid = b.user_id
       WHERE b.live_class_id = ? AND u.role = 'student' AND u.active = 1`,
      [liveClass.id]
    ),
  ]);
  const byUid = new Map<string, InAppRecipient>();
  for (const student of [...enrolledRows, ...bookedRows]) {
    const uid = String(student.uid || '').trim();
    if (uid && !byUid.has(uid)) byUid.set(uid, { ...student, uid });
  }
  return [...byUid.values()];
}

async function getRecipients(db: DatabaseAdapter, liveClass: ReminderClass): Promise<ReminderRecipient[]> {
  const [teacherRows, studentRows] = await Promise.all([
    liveClass.instructor_id
      ? db.all<ReminderRecipient>(
          "SELECT uid, email, display_name, 'teacher' AS role FROM users WHERE uid = ? AND role = 'teacher' AND active = 1 AND email <> ''",
          [liveClass.instructor_id]
        )
      : Promise.resolve([] as ReminderRecipient[]),
    getEnrolledStudents(db, liveClass),
  ]);
  const studentIds = [...new Set(studentRows.map((student) => String(student.uid)))];
  const guardianRows = studentIds.length
    ? await db.all<ReminderRecipient>(
        `SELECT DISTINCT COALESCE(gu.uid, gr.guardian_id) AS uid,
                COALESCE(NULLIF(gu.email, ''), NULLIF(gr.guardian_email, '')) AS email,
                COALESCE(NULLIF(gu.display_name, ''), 'Guardian') AS display_name,
                'guardian' AS role
         FROM guardian_reports gr
         LEFT JOIN users gu ON gu.uid = gr.guardian_id
         WHERE gr.student_id IN (${studentIds.map(() => '?').join(', ')})
           AND COALESCE(NULLIF(gu.email, ''), NULLIF(gr.guardian_email, '')) IS NOT NULL
           AND COALESCE(NULLIF(gu.email, ''), NULLIF(gr.guardian_email, '')) <> ''
           AND (gu.uid IS NULL OR (gu.role = 'guardian' AND gu.active = 1))`,
        studentIds
      )
    : [];
  const byEmail = new Map<string, ReminderRecipient>();
  for (const recipient of [...teacherRows, ...studentRows, ...guardianRows]) {
    const email = String(recipient.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (!byEmail.has(email)) byEmail.set(email, { ...recipient, email });
  }
  return [...byEmail.values()];
}

async function getInAppRecipients(db: DatabaseAdapter, liveClass: ReminderClass): Promise<InAppRecipient[]> {
  const [teacherRows, studentRows] = await Promise.all([
    liveClass.instructor_id
      ? db.all<InAppRecipient>(
          "SELECT uid, email, display_name, 'teacher' AS role FROM users WHERE uid = ? AND role = 'teacher' AND active = 1",
          [liveClass.instructor_id]
        )
      : Promise.resolve([] as InAppRecipient[]),
    getEnrolledStudents(db, liveClass),
  ]);
  const studentIds = [...new Set(studentRows.map((student) => String(student.uid)))];
  const guardianRows = studentIds.length
    ? await db.all<InAppRecipient>(
        `SELECT DISTINCT gu.uid, gu.email, gu.display_name, 'guardian' AS role
         FROM guardian_reports gr
         INNER JOIN users gu ON gu.role = 'guardian' AND gu.active = 1
           AND (gu.uid = gr.guardian_id OR LOWER(gu.email) = LOWER(gr.guardian_email))
         WHERE gr.student_id IN (${studentIds.map(() => '?').join(', ')})`,
        studentIds
      )
    : [];
  const byUser = new Map<string, InAppRecipient>();
  for (const recipient of [...teacherRows, ...studentRows, ...guardianRows]) {
    const uid = String(recipient.uid || '').trim();
    if (uid && !byUser.has(uid)) byUser.set(uid, { ...recipient, uid });
  }
  return [...byUser.values()];
}

async function createInAppReminderOnce(
  db: DatabaseAdapter,
  liveClass: ReminderClass,
  recipient: InAppRecipient,
  reminderMinutes: 10 | 30,
  now: Date,
): Promise<boolean> {
  const scheduledIso = String(liveClass.scheduled_iso);
  const dedupeHash = crypto.createHash('sha256').update(`${liveClass.id}:${scheduledIso}:${reminderMinutes}:${recipient.uid}`).digest('hex');
  const dedupeKey = `live-class:${dedupeHash}`;
  const targetView = recipient.role === 'guardian' ? 'guardian' : recipient.role === 'teacher' ? 'teacher' : 'my-learning';
  const dateBn = new Date(scheduledIso).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' });
  const dateEn = new Date(scheduledIso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' });
  const messageBn = `“${liveClass.title}” লাইভ ক্লাস শুরু হতে ${reminderMinutes} মিনিট বাকি (${dateBn})। বিস্তারিত দেখতে আপনার ${recipient.role === 'guardian' ? 'Guardian Portal' : recipient.role === 'teacher' ? 'Teacher Panel' : 'Student Classroom'} খুলুন।`;
  const messageEn = `“${liveClass.title}” starts in ${reminderMinutes} minutes (${dateEn}). Open your ${recipient.role === 'guardian' ? 'Guardian Portal' : recipient.role === 'teacher' ? 'Teacher Panel' : 'Student Classroom'} for details.`;
  try {
    await db.run(
      'INSERT INTO user_notifications (id, user_id, related_id, related_schedule, reminder_type, title_bn, title_en, message_bn, message_en, target_view, dedupe_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)',
      [`notif-${crypto.randomUUID()}`, recipient.uid, liveClass.id, scheduledIso, `live-class-${reminderMinutes}m`, 'লাইভ ক্লাসের রিমাইন্ডার', 'Live class reminder', messageBn, messageEn, targetView, dedupeKey, now.toISOString()]
    );
    return true;
  } catch (error) {
    if (isUniqueConstraintError(error)) return false;
    throw error;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique constraint|duplicate entry|already exists/i.test(message);
}

async function deliverOnce(
  db: DatabaseAdapter,
  liveClass: ReminderClass,
  recipient: ReminderRecipient,
  reminderMinutes: 10 | 30,
  now: Date,
): Promise<boolean> {
  const scheduledIso = String(liveClass.scheduled_iso);
  const email = recipient.email.trim().toLowerCase();
  const id = `lcr-${crypto.randomUUID()}`;
  const nowIso = now.toISOString();
  try {
    await db.run(
      'INSERT INTO live_class_reminder_deliveries (id, live_class_id, recipient_email, recipient_name, reminder_minutes, scheduled_iso, status, attempts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
      [id, liveClass.id, email, recipient.display_name || '', reminderMinutes, scheduledIso, 'pending', nowIso, nowIso]
    );
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
  }

  const delivery = await db.get<{ id: string; status: string; attempts: number }>(
    'SELECT id, status, attempts FROM live_class_reminder_deliveries WHERE live_class_id = ? AND recipient_email = ? AND reminder_minutes = ? AND scheduled_iso = ?',
    [liveClass.id, email, reminderMinutes, scheduledIso]
  );
  if (!delivery || delivery.status === 'sent' || Number(delivery.attempts) >= 3) return false;

  // Re-check the live class immediately before claiming a send. A cancelled or
  // rescheduled class must not receive a stale reminder from an older scan.
  const latestClass = await db.get<{ active: number; scheduled_iso: string }>(
    'SELECT active, scheduled_iso FROM live_classes WHERE id = ?',
    [liveClass.id]
  );
  if (!latestClass || Number(latestClass.active) !== 1 || String(latestClass.scheduled_iso) !== scheduledIso) return false;

  const leaseUntil = new Date(now.getTime() + 2 * 60_000).toISOString();
  const claimed = await db.run(
    "UPDATE live_class_reminder_deliveries SET status = 'sending', attempts = attempts + 1, lease_until = ?, updated_at = ? WHERE id = ? AND attempts < 3 AND (status IN ('pending', 'failed') OR (status = 'sending' AND lease_until < ?))",
    [leaseUntil, nowIso, delivery.id, nowIso]
  );
  if (claimed.changes !== 1) return false;

  try {
    await sendReminderEmail({
      email, name: recipient.display_name, role: recipient.role, liveClass, reminderMinutes,
    });
    const sentAt = new Date().toISOString();
    await db.run(
      "UPDATE live_class_reminder_deliveries SET status = 'sent', lease_until = NULL, last_error = '', sent_at = ?, updated_at = ? WHERE id = ?",
      [sentAt, sentAt, delivery.id]
    );
    return true;
  } catch (error) {
    const message = (error instanceof Error ? error.message : 'Reminder email failed.').slice(0, 480);
    await db.run(
      "UPDATE live_class_reminder_deliveries SET status = 'failed', lease_until = NULL, last_error = ?, updated_at = ? WHERE id = ?",
      [message, new Date().toISOString(), delivery.id]
    );
    return false;
  }
}

export async function runLiveClassReminderCycle(options: {
  db?: DatabaseAdapter;
  now?: Date;
} = {}): Promise<{ classesScanned: number; emailsSent: number; notificationsCreated: number; skipped: 'email_not_configured' | null }> {
  const emailConfigured = Boolean(testMailer || (ENV.resendApiKey && ENV.emailFrom));
  const db = options.db || getDb();
  const now = options.now || new Date();
  const nowIso = now.toISOString();
  const upperBound = new Date(now.getTime() + 30 * 60_000).toISOString();
  const classes = await db.all<ReminderClass>(
    `SELECT id, title, instructor_id, instructor_name, track, branch_name,
            scheduled_iso, scheduled_at_label, duration_minutes, meeting_link, course_id, batch_id
     FROM live_classes
     WHERE active = 1
       AND scheduled_iso > ?
       AND scheduled_iso <= ?
       AND (batch_id IS NULL OR EXISTS (SELECT 1 FROM course_batches b WHERE b.id = live_classes.batch_id AND b.active = 1))
       AND (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = live_classes.course_id AND c.published = 1 AND c.trashed = 0))
     ORDER BY scheduled_iso ASC
     LIMIT 200`,
    [nowIso, upperBound]
  );
  let emailsSent = 0;
  let notificationsCreated = 0;
  for (const liveClass of classes) {
    const scheduledAt = Date.parse(liveClass.scheduled_iso);
    if (!Number.isFinite(scheduledAt)) continue;
    const remaining = scheduledAt - now.getTime();
    const reminderMinutes: Array<10 | 30> = remaining > 0 && remaining <= 10 * 60_000
      ? [10]
      : remaining > 10 * 60_000 && remaining <= 30 * 60_000
        ? [30]
        : [];
    if (!reminderMinutes.length) continue;
    const inAppRecipients = await getInAppRecipients(db, liveClass);
    const emailRecipients = emailConfigured ? await getRecipients(db, liveClass) : [];
    for (const minutes of reminderMinutes) {
      for (const recipient of inAppRecipients) {
        if (await createInAppReminderOnce(db, liveClass, recipient, minutes, now)) notificationsCreated += 1;
      }
      for (const recipient of emailRecipients) {
        if (await deliverOnce(db, liveClass, recipient, minutes, now)) emailsSent += 1;
      }
    }
  }
  return {
    classesScanned: classes.length,
    emailsSent,
    notificationsCreated,
    skipped: emailConfigured ? null : 'email_not_configured',
  };
}

export function startLiveClassReminderScheduler(): void {
  if (reminderTimer) return;
  if (!ENV.resendApiKey || !ENV.emailFrom) {
    console.warn('[live-class-reminders] Resend is not configured; in-app reminders will continue without email delivery.');
  }
  const run = () => {
    void runLiveClassReminderCycle().catch((error) => {
      console.error('[live-class-reminders] Reminder cycle failed:', error instanceof Error ? error.message : 'unknown error');
    });
  };
  run();
  reminderTimer = setInterval(run, 60_000);
  reminderTimer.unref?.();
}

export function stopLiveClassReminderSchedulerForTests(): void {
  if (reminderTimer) clearInterval(reminderTimer);
  reminderTimer = null;
}
