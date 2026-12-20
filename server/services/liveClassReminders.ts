import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';

type ReminderWindow = '24h' | '1h' | '15m';
type ReminderClass = {
  id: string;
  title: string;
  scheduled_iso: string;
  branch_id: string;
  course_id: string | null;
  batch_id: string | null;
};

type ReminderRecipient = { uid: string; email: string; display_name?: string };

let reminderTimer: NodeJS.Timeout | null = null;
let reminderSweepRunning = false;

function getReminderWindow(scheduledIso: string, nowMs: number): ReminderWindow | null {
  const scheduledMs = Date.parse(scheduledIso);
  const remainingMs = scheduledMs - nowMs;
  if (!Number.isFinite(scheduledMs) || remainingMs <= 0 || remainingMs > 24 * 60 * 60 * 1000) return null;
  if (remainingMs <= 15 * 60 * 1000) return '15m';
  if (remainingMs <= 60 * 60 * 1000) return '1h';
  return '24h';
}

function isDuplicateNotificationError(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string };
  const code = String(candidate?.code || '');
  const message = String(candidate?.message || error || '');
  return code === 'ER_DUP_ENTRY' || code.startsWith('SQLITE_CONSTRAINT') || /duplicate entry|unique constraint/i.test(message);
}

function reminderLabel(window: ReminderWindow, lang: 'bn' | 'en') {
  if (lang === 'bn') {
    return window === '15m' ? '১৫ মিনিটের মধ্যে' : window === '1h' ? '১ ঘণ্টার মধ্যে' : '২৪ ঘণ্টার মধ্যে';
  }
  return window === '15m' ? 'within 15 minutes' : window === '1h' ? 'within 1 hour' : 'within 24 hours';
}

async function insertReminder(
  user: ReminderRecipient,
  role: 'student' | 'guardian',
  liveClass: ReminderClass,
  window: ReminderWindow,
  scheduledAtBn: string,
  scheduledAtEn: string,
) {
  const db = getDb();
  const id = `notif-${crypto.randomUUID()}`;
  const dedupeKey = `live-class:${liveClass.id}:${window}:${user.uid}`;
  const targetView = role === 'guardian' ? 'guardian' : 'my-learning';
  const bnWindow = reminderLabel(window, 'bn');
  const enWindow = reminderLabel(window, 'en');
  const messageBn = `“${liveClass.title}” ক্লাস শুরু হবে ${bnWindow} ( ${scheduledAtBn} )। বিস্তারিত ও ক্লাসে যোগ দেওয়ার তথ্য দেখতে আপনার ${role === 'guardian' ? 'Guardian Portal' : 'Student Classroom'} খুলুন।`;
  const messageEn = `“${liveClass.title}” starts ${enWindow} (${scheduledAtEn}). Open your ${role === 'guardian' ? 'Guardian Portal' : 'Student Classroom'} for class details and joining information.`;
  try {
    await db.run(
      'INSERT INTO user_notifications (id, user_id, related_id, reminder_type, title_bn, title_en, message_bn, message_en, target_view, dedupe_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)',
      [id, user.uid, liveClass.id, window, 'লাইভ ক্লাসের রিমাইন্ডার', 'Upcoming live class reminder', messageBn, messageEn, targetView, dedupeKey, new Date().toISOString()]
    );
    return true;
  } catch (error) {
    if (isDuplicateNotificationError(error)) return false;
    throw error;
  }
}

/**
 * Creates one in-app reminder per enrolled student and linked guardian when a
 * scheduled class enters its 24h, 1h or 15m reminder window. A unique dedupe
 * key makes repeated sweeps and multiple app workers safe.
 */
export async function runLiveClassReminderSweep(now = new Date()) {
  if (reminderSweepRunning) return { classesChecked: 0, notificationsCreated: 0 };
  reminderSweepRunning = true;
  try {
    const db = getDb();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const classes = await db.all<ReminderClass>(
      `SELECT id, title, scheduled_iso, course_id, batch_id
       FROM live_classes
       WHERE active = 1
         AND scheduled_iso > ?
         AND scheduled_iso <= ?
         AND (batch_id IS NULL OR EXISTS (SELECT 1 FROM course_batches b WHERE b.id = live_classes.batch_id AND b.active = 1))
         AND (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = live_classes.course_id AND c.trashed = 0))
       ORDER BY scheduled_iso ASC, id ASC
       LIMIT 200`,
      [nowIso, new Date(nowMs + 24 * 60 * 60 * 1000).toISOString()]
    );
    let notificationsCreated = 0;
    for (const liveClass of classes) {
      const window = getReminderWindow(liveClass.scheduled_iso, nowMs);
      if (!window) continue;
      const courseId = String(liveClass.course_id || '').trim();
      const batchId = String(liveClass.batch_id || '').trim();
      let students: ReminderRecipient[] = [];
      if (courseId && batchId) {
        students = await db.all<ReminderRecipient>(
          `SELECT DISTINCT u.uid, u.email, u.display_name
           FROM enrollments e
           INNER JOIN users u ON u.uid = e.user_id AND u.role = 'student' AND u.active = 1
           WHERE e.status = 'active' AND e.course_id = ? AND e.batch_id = ?`,
          [courseId, batchId]
        );
      } else if (courseId) {
        students = await db.all<ReminderRecipient>(
          `SELECT DISTINCT u.uid, u.email, u.display_name
           FROM enrollments e
           INNER JOIN users u ON u.uid = e.user_id AND u.role = 'student' AND u.active = 1
           WHERE e.status = 'active' AND e.course_id = ?`,
          [courseId]
        );
      } else if (batchId) {
        students = await db.all<ReminderRecipient>(
          `SELECT DISTINCT u.uid, u.email, u.display_name
           FROM enrollments e
           INNER JOIN users u ON u.uid = e.user_id AND u.role = 'student' AND u.active = 1
           WHERE e.status = 'active' AND e.batch_id = ?`,
          [batchId]
        );
      } else if (String(liveClass.branch_id || '').trim()) {
        students = await db.all<ReminderRecipient>(
          "SELECT uid, email, display_name FROM users WHERE role = 'student' AND active = 1 AND branch_id = ?",
          [String(liveClass.branch_id)]
        );
      } else {
        continue;
      }
      if (!students.length) continue;
        const scheduledDate = new Date(liveClass.scheduled_iso);
        const scheduledAtBn = new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }).format(scheduledDate);
        const scheduledAtEn = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(scheduledDate);
        for (const student of students) {
          if (await insertReminder(student, 'student', liveClass, window, scheduledAtBn, scheduledAtEn)) notificationsCreated += 1;
        }
        const studentIds = [...new Set(students.map((student) => String(student.uid)))];
        const guardians = await db.all<ReminderRecipient>(
          `SELECT DISTINCT g.uid, g.email, g.display_name FROM guardian_reports gr INNER JOIN users g ON g.role = 'guardian' AND g.active = 1 AND (g.uid = gr.guardian_id OR LOWER(g.email) = LOWER(gr.guardian_email)) WHERE gr.student_id IN (${studentIds.map(() => '?').join(', ')})`,
          studentIds
        );
        for (const guardian of guardians) {
          if (await insertReminder(guardian, 'guardian', liveClass, window, scheduledAtBn, scheduledAtEn)) notificationsCreated += 1;
        }
        continue;
      } else {
        continue;
      }
      const students = await db.all<ReminderRecipient>(
        `SELECT DISTINCT u.uid, u.email, u.display_name
         FROM enrollments e
         INNER JOIN users u ON u.uid = e.user_id AND u.role = 'student' AND u.active = 1
         WHERE e.status = 'active' AND (${enrollmentClauses.join(' OR ')})`,
        enrollmentParams
      );
      if (!students.length) continue;
      const scheduledDate = new Date(liveClass.scheduled_iso);
      const scheduledAtBn = new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }).format(scheduledDate);
      const scheduledAtEn = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(scheduledDate);
      for (const student of students) {
        if (await insertReminder(student, 'student', liveClass, window, scheduledAtBn, scheduledAtEn)) notificationsCreated += 1;
      }
      const studentIds = [...new Set(students.map((student) => String(student.uid)))];
      const guardians = await db.all<ReminderRecipient>(
        `SELECT DISTINCT g.uid, g.email, g.display_name
         FROM guardian_reports gr
         INNER JOIN users g ON g.role = 'guardian' AND g.active = 1
           AND (g.uid = gr.guardian_id OR LOWER(g.email) = LOWER(gr.guardian_email))
         WHERE gr.student_id IN (${studentIds.map(() => '?').join(', ')})`,
        studentIds
      );
      for (const guardian of guardians) {
        if (await insertReminder(guardian, 'guardian', liveClass, window, scheduledAtBn, scheduledAtEn)) notificationsCreated += 1;
      }
    }
    return { classesChecked: classes.length, notificationsCreated };
  } finally {
    reminderSweepRunning = false;
  }
}

export function startLiveClassReminderScheduler() {
  if (reminderTimer) return;
  void runLiveClassReminderSweep().catch((error) => console.error('[notifications] Initial live-class reminder sweep failed:', error));
  reminderTimer = setInterval(() => {
    void runLiveClassReminderSweep().catch((error) => console.error('[notifications] Live-class reminder sweep failed:', error));
  }, 60_000);
  reminderTimer.unref?.();
}
