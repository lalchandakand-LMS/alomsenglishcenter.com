import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';

export const studentFeeLedgerRouter = Router();

// This router is mounted separately from adminRouter, so it must enforce the
// Admin role itself before any PIN-protected student or payment data is exposed.
studentFeeLedgerRouter.use(requireRole('admin'));

export function isValidBillingPeriod(periodType: string, period: string): boolean {
  if (periodType === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
  if (periodType === 'year') return /^(20\d{2}|2100)$/.test(period);
  return false;
}

studentFeeLedgerRouter.get('/students', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const pattern = '%' + search + '%';
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      "SELECT u.uid, u.display_name, u.email, u.phone, u.branch_id, b.name_en AS branch_name " +
      "FROM users u LEFT JOIN branches b ON b.id = u.branch_id " +
      "WHERE u.role = 'student' AND u.active = 1 AND (? = '' OR LOWER(u.display_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR u.phone LIKE ?) " +
      "ORDER BY u.display_name ASC, u.email ASC LIMIT 50",
      [search, pattern, pattern, pattern]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ students: rows.map((row) => ({
      uid: String(row.uid), displayName: String(row.display_name || ''), email: String(row.email || ''),
      phone: String(row.phone || ''), branchId: String(row.branch_id || ''), branchName: String(row.branch_name || ''),
    })) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load students.' });
  }
});

studentFeeLedgerRouter.get('/student/:studentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const studentId = String(req.params.studentId || '').trim();
    const periodType = String(req.query.periodType || 'month');
    const period = String(req.query.period || '');
    if (!studentId || studentId.length > 96 || !isValidBillingPeriod(periodType, period)) {
      res.status(400).json({ error: 'Choose a valid student and monthly/yearly period.' });
      return;
    }
    const db = getDb();
    const student = await db.get<Record<string, unknown>>(
      'SELECT u.uid, u.display_name, u.email, u.phone, b.name_en AS branch_name FROM users u LEFT JOIN branches b ON b.id = u.branch_id WHERE u.uid = ? AND u.role = \'student\' LIMIT 1',
      [studentId]
    );
    if (!student) { res.status(404).json({ error: 'Student not found.' }); return; }
    const prefixLength = periodType === 'month' ? 7 : 4;
    const payments = await db.all<Record<string, unknown>>(
      'SELECT p.id, p.tx_id, p.course_id, p.course_title, p.gateway, p.amount_bdt, p.status, p.created_at, p.verified_at, p.verification_note, ' +
      "COALESCE(l.receipt_number, p.tx_id) AS receipt_number, COALESCE(l.billing_period_type, 'month') AS billing_period_type " +
      'FROM payment_transactions p LEFT JOIN student_fee_ledger l ON l.payment_id = p.id ' +
      'WHERE p.user_id = ? AND SUBSTR(COALESCE(l.billing_period, p.created_at), 1, ?) = ? ORDER BY p.created_at DESC, p.id DESC',
      [studentId, prefixLength, period]
    );
    const attendance = await db.all<Record<string, unknown>>(
      'SELECT id, course_title, session_date, mode, status, teacher_name, notes FROM attendance_records ' +
      'WHERE student_id = ? AND SUBSTR(session_date, 1, ?) = ? ORDER BY session_date DESC, course_title ASC',
      [studentId, prefixLength, period]
    );
    const enrollments = await db.all<Record<string, unknown>>(
      "SELECT e.course_id, c.title AS course_title, e.status FROM enrollments e INNER JOIN courses c ON c.id = e.course_id " +
      "WHERE e.user_id = ? AND e.status IN ('active', 'completed') ORDER BY c.title ASC",
      [studentId]
    );
    const verified = payments.filter((row) => row.status === 'verified');
    const pending = payments.filter((row) => row.status === 'pending');
    const count = (status: string) => attendance.filter((row) => row.status === status).length;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      student: { uid: String(student.uid), displayName: String(student.display_name || ''), email: String(student.email || ''), phone: String(student.phone || ''), branchName: String(student.branch_name || '') },
      periodType, period,
      payments: payments.map((row) => ({
        id: String(row.id), txId: String(row.tx_id), receiptNumber: String(row.receipt_number),
        courseId: String(row.course_id), courseTitle: String(row.course_title), paymentMethod: String(row.gateway),
        amountBdt: Number(row.amount_bdt || 0), status: String(row.status), createdAt: String(row.created_at),
        verifiedAt: String(row.verified_at || ''), note: String(row.verification_note || ''),
      })),
      attendance: attendance.map((row) => ({
        id: String(row.id), courseTitle: String(row.course_title), sessionDate: String(row.session_date),
        mode: String(row.mode), status: String(row.status), teacherName: String(row.teacher_name || ''), notes: String(row.notes || ''),
      })),
      enrollments: enrollments.map((row) => ({ courseId: String(row.course_id), courseTitle: String(row.course_title), status: String(row.status) })),
      totals: {
        verifiedBdt: verified.reduce((sum, row) => sum + Number(row.amount_bdt || 0), 0),
        pendingBdt: pending.reduce((sum, row) => sum + Number(row.amount_bdt || 0), 0),
        verifiedCount: verified.length, pendingCount: pending.length,
        attendance: { total: attendance.length, present: count('present'), late: count('late'), absent: count('absent'), excused: count('excused') },
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load the student ledger.' });
  }
});

studentFeeLedgerRouter.post('/collect', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { studentId?: unknown; courseId?: unknown; amountBdt?: unknown; periodType?: unknown; period?: unknown; paymentMethod?: unknown; reference?: unknown; note?: unknown };
    const studentId = String(body.studentId || '').trim();
    const courseId = String(body.courseId || '').trim();
    const amountBdt = Number(body.amountBdt);
    const periodType = String(body.periodType || '');
    const period = String(body.period || '');
    const paymentMethod = String(body.paymentMethod || '').trim().toLowerCase();
    const methods = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];
    if (!studentId || studentId.length > 96 || !courseId || courseId.length > 96
      || !Number.isSafeInteger(amountBdt) || amountBdt <= 0 || amountBdt > 100000000
      || !isValidBillingPeriod(periodType, period) || !methods.includes(paymentMethod)) {
      res.status(400).json({ error: 'Student, course, valid amount, billing period and payment method are required.' });
      return;
    }



    const reference = String(body.reference || '').trim().slice(0, 120);
    const note = String(body.note || '').trim().slice(0, 500);
    const db = getDb();
    const student = await db.get<{ uid: string; display_name: string; email: string; phone: string; branch_id: string }>(
      "SELECT uid, display_name, email, phone, branch_id FROM users WHERE uid = ? AND role = 'student' AND active = 1 LIMIT 1", [studentId]
    );
    if (!student) { res.status(404).json({ error: 'Active student not found.' }); return; }
    const course = await db.get<{ id: string; title: string }>(
      "SELECT c.id, c.title FROM courses c INNER JOIN enrollments e ON e.course_id = c.id WHERE c.id = ? AND e.user_id = ? AND e.status IN ('active', 'completed') AND c.trashed = 0 LIMIT 1",
      [courseId, studentId]
    );
    if (!course) { res.status(400).json({ error: 'The selected course is not actively enrolled by this student.' }); return; }
    const now = new Date().toISOString();
    const paymentId = 'pay-fee-' + crypto.randomUUID();
    const receiptNumber = 'AEC-' + now.slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const txId = reference || receiptNumber;
    if (reference) {
      const duplicate = await db.get<{ id: string }>(
        'SELECT id FROM payment_transactions WHERE user_id = ? AND tx_id = ? LIMIT 1', [student.uid, txId]
      );
      if (duplicate) { res.status(409).json({ error: 'This transaction reference has already been recorded for this student.' }); return; }
    }
    await db.transaction(async (tx) => {
      // Manual bank/e-wallet references must be globally unique per payment method.
      // The claim shares this transaction with the payment and ledger writes, so
      // concurrent collections cannot race past a preflight SELECT.
      if (reference && paymentMethod !== 'cash') {
        await tx.run(
          'INSERT INTO payment_reference_claims (gateway_key, reference_key, payment_id, claimed_at) VALUES (?, ?, ?, ?)',
          ['manual-' + paymentMethod, reference.toUpperCase(), paymentId, now]
        );
      }
      await tx.run(
        "INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, coupon_code, discount_percent, status, verification_note, branch_id, created_at, verified_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 'verified', ?, ?, ?, ?)",
        [paymentId, txId, student.uid, student.display_name, student.email, student.phone || '', course.id, course.title,
          paymentMethod, amountBdt, amountBdt, 'Offline/Admin collection; ' + periodType + ':' + period + (note ? '; ' + note : ''),
          student.branch_id || '', now, now]
      );
      await tx.run(
        'INSERT INTO student_fee_ledger (id, payment_id, user_id, course_id, billing_period_type, billing_period, amount_bdt, payment_method, receipt_number, collected_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ['fee-' + crypto.randomUUID(), paymentId, student.uid, course.id, periodType, period, amountBdt, paymentMethod, receiptNumber, req.user!.email, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ['log-' + crypto.randomUUID(), req.user!.email, req.user!.role, 'student_fee_collected',
          'Collected BDT ' + amountBdt + ' from ' + student.display_name + ' for ' + course.title + ' (' + periodType + ':' + period + ') via ' + paymentMethod + '; receipt ' + receiptNumber + '.', now]
      );
    });
    res.status(201).json({ paymentId, receiptNumber, txId, studentName: student.display_name, courseTitle: course.title, amountBdt, paymentMethod, periodType, period, status: 'verified', createdAt: now });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to record the fee collection.';
    res.status(message.includes('UNIQUE') || message.includes('Duplicate') ? 409 : 500).json({ error: message });
  }
});
