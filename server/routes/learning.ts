import crypto from 'node:crypto';
import { ENV } from '../config/env.js';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { calculateServerCheckout } from '../services/pricing.js';
import { isStoreProductCategory } from '../../src/utils/lmsLogic.js';
import type { Enrollment, Lesson, QuizQuestion } from '../../src/types/lms.js';
import { gradeQuiz } from '../../src/utils/lmsLogic.js';

export const learningRouter = Router();

export function mapEnrollmentRow(row: Record<string, unknown>): Enrollment {
  let completedLessonIds: string[] = [];
  let quizScores: Record<string, number> = {};
  try {
    completedLessonIds = JSON.parse(String(row.completed_lesson_ids_json || '[]'));
  } catch {
    completedLessonIds = [];
  }
  try {
    quizScores = JSON.parse(String(row.quiz_scores_json || '{}'));
  } catch {
    quizScores = {};
  }
  return {
    id: String(row.id),
    userId: String(row.user_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    studentEmail: row.student_email ? String(row.student_email) : undefined,
    courseId: String(row.course_id),
    batchId: row.batch_id ? String(row.batch_id) : null,
    batchName: row.batch_name ? String(row.batch_name) : undefined,
    enrolledAt: String(row.enrolled_at),
    completedLessonIds,
    quizScores,
    progressPercent: Number(row.progress_percent ?? 0),
    paymentMethod: row.payment_method ? String(row.payment_method) : 'Direct',
    transactionId: row.transaction_id ? String(row.transaction_id) : '',
    amountPaidBdt: Number(row.amount_paid_bdt ?? 0),
    couponCode: row.coupon_code ? String(row.coupon_code) : '',
    status: String(row.status || 'active') as Enrollment['status'],
  };
}

// Digital student ID cards are issued only for approved active/completed enrollments.
learningRouter.get('/student/id-card', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user?.role !== 'student') {
      res.status(403).json({ error: 'শুধু শিক্ষার্থীরাই Student ID Card দেখতে পারবেন।' });
      return;
    }
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT e.id AS enrollment_id, e.course_id, e.batch_id, e.enrolled_at, e.status,
              c.title AS course_title, cb.name AS batch_name, COALESCE(NULLIF(u.avatar_url, ''), (SELECT aa.photo_url FROM admission_applications aa WHERE aa.enrollment_id = e.id ORDER BY aa.updated_at DESC LIMIT 1), '') AS photo_url
       FROM enrollments e
       INNER JOIN courses c ON c.id = e.course_id
       LEFT JOIN course_batches cb ON cb.id = e.batch_id
       LEFT JOIN users u ON u.uid = e.user_id
       WHERE e.user_id = ? AND e.status IN ('active', 'completed')
       ORDER BY e.enrolled_at DESC`,
      [req.user.uid]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      issued: rows.length > 0,
      student: {
        studentId: req.user.uid,
        name: req.user.displayName,
        email: req.user.email,
        phone: req.user.phone || '',
        branchId: req.user.branchId || '',
        photoUrl: String(rows[0]?.photo_url || req.user.avatarUrl || ''),
      },
      cards: rows.map((row) => ({
        enrollmentId: String(row.enrollment_id),
        courseId: String(row.course_id),
        courseName: String(row.course_title || 'AEC Student'),
        batchId: row.batch_id ? String(row.batch_id) : '',
        batchName: String(row.batch_name || 'ব্যাচ নির্ধারিত নয়'),
        admissionDate: String(row.enrolled_at || ''),
        status: String(row.status),
        verifyUrl: `${ENV.appUrl.replace(/\/$/, '')}/api/student/id-card/verify?studentId=${encodeURIComponent(req.user!.uid)}&enrollmentId=${encodeURIComponent(String(row.enrollment_id))}&sig=${crypto.createHmac('sha256', ENV.sessionSecret).update(`${req.user!.uid}:${String(row.enrollment_id)}`).digest('hex')}`,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Student ID Card লোড করা যায়নি।' });
  }
});

// Public verification endpoint: signed QR payload reveals only minimal enrollment validity.
learningRouter.get('/student/id-card/verify', async (req, res) => {
  try {
    const studentId = String(req.query.studentId || '');
    const enrollmentId = String(req.query.enrollmentId || '');
    const signature = String(req.query.sig || '');
    if (!studentId || !enrollmentId || !/^[a-f0-9]{64}$/i.test(signature)) {
      res.status(400).json({ valid: false, error: 'Invalid verification code.' });
      return;
    }
    const expected = crypto.createHmac('sha256', ENV.sessionSecret).update(`${studentId}:${enrollmentId}`).digest('hex');
    const suppliedBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (suppliedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)) {
      res.status(403).json({ valid: false, error: 'Verification signature is invalid.' });
      return;
    }
    const db = getDb();
    const row = await db.get<Record<string, unknown>>(
      `SELECT u.display_name, e.status, c.title AS course_title
       FROM enrollments e
       INNER JOIN users u ON u.uid = e.user_id
       INNER JOIN courses c ON c.id = e.course_id
       WHERE e.id = ? AND e.user_id = ? AND e.status IN ('active', 'completed')`,
      [enrollmentId, studentId]
    );
    res.setHeader('Cache-Control', 'no-store');
    if (!row) {
      res.status(404).json({ valid: false, status: 'not_found', message: 'এই ID Card আর কার্যকর নেই।' });
      return;
    }
    res.json({
      valid: true,
      studentName: String(row.display_name || 'AEC Student'),
      courseName: String(row.course_title || ''),
      status: String(row.status),
      institution: "Alom's English Center",
    });
  } catch {
    res.status(500).json({ valid: false, error: 'Verification could not be completed.' });
  }
});

// Server-side checkout quote preview
learningRouter.post('/checkout/quote', async (req, res) => {
  try {
    const body = req.body as { courseId?: string; couponCode?: string };
    if (!body.courseId) {
      res.status(400).json({ error: 'courseId is required.' });
      return;
    }
    const quote = await calculateServerCheckout(body.courseId, body.couponCode);
    res.json({ quote });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to calculate quote.',
    });
  }
});

// Server-authoritative enrollment & payment submission
// SECURITY: Never reads price, discountPercent, or amountBdt from client request body.
learningRouter.post('/checkout/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const body = req.body as {
      courseId?: string;
      couponCode?: string;
      gateway?: string;
      txId?: string;
      studentPhone?: string;
      branchId?: string;
    };

    const courseId = (body.courseId || '').trim();
    const gateway = (body.gateway || 'bKash').trim();
    const clientTxId = (body.txId || '').trim();
    const studentPhone = (body.studentPhone || user.phone || '').trim();
    // Payment branch attribution must come from the authenticated profile, not the request body.
    const branchId = user.branchId.trim();

    if (!courseId) {
      res.status(400).json({ error: 'courseId is required.' });
      return;
    }

    const db = getDb();
    const quote = await calculateServerCheckout(courseId, body.couponCode, db);

    const isOfflineGateway =
      gateway.toLowerCase() === 'offline' || gateway.toLowerCase() === 'branch cash';
    if (quote.payableBdt > 0 && !isOfflineGateway && clientTxId.length < 4) {
      res.status(400).json({
        error: 'Valid gateway transaction reference ID is required for paid courses.',
      });
      return;
    }

    const existingEnrollment = await db.get<Record<string, unknown>>(
      'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
      [user.uid, courseId]
    );
    if (
      existingEnrollment &&
      (existingEnrollment.status === 'active' || existingEnrollment.status === 'completed')
    ) {
      res.status(409).json({
        error: 'You are already enrolled in this course.',
        enrollment: mapEnrollmentRow(existingEnrollment),
      });
      return;
    }

    const now = new Date().toISOString();
    const finalTxId =
      quote.payableBdt === 0
        ? `FREE-${Date.now().toString().slice(-6)}`
        : clientTxId.length >= 4
          ? clientTxId.toUpperCase()
          : `CASH-${Date.now().toString().slice(-6)}`;
    const isFree = quote.payableBdt === 0;
    const txStatus = isFree ? 'verified' : 'pending';
    const enrollmentStatus = isFree ? 'active' : 'pending';
    const paymentId = `pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const enrollmentId = existingEnrollment
      ? String(existingEnrollment.id)
      : `enr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    await db.transaction(async (tx) => {
      // A provider reference is scoped to its gateway and permanently claimed.
      // This is atomic with payment creation, so concurrent submissions cannot reuse it.
      if (!isFree && !isOfflineGateway) {
        await tx.run(
          'INSERT INTO payment_reference_claims (gateway_key, reference_key, payment_id, claimed_at) VALUES (?, ?, ?, ?)',
          [gateway.toLowerCase(), finalTxId.toUpperCase(), paymentId, now]
        );
      }

      // Release reservations from older pending attempts before starting this checkout.
      const superseded = await tx.all<{ id: string }>(
        "SELECT id FROM payment_transactions WHERE user_id = ? AND course_id = ? AND status = 'pending'",
        [user.uid, quote.courseId]
      );
      for (const previous of superseded) {
        const reservation = await tx.get<{ id: string }>(
          "SELECT id FROM inventory_movements WHERE reference_id = ? AND movement_type = 'sale_out'",
          [previous.id]
        );
        if (reservation) {
          await tx.run('UPDATE courses SET stock_quantity = COALESCE(stock_quantity, 0) + 1 WHERE id = ?', [quote.courseId]);
          await tx.run("UPDATE inventory_movements SET movement_type = 'sale_return' WHERE id = ?", [reservation.id]);
        }
      }
      await tx.run(
        "UPDATE payment_transactions SET status = 'rejected', verification_note = 'Superseded by newer checkout attempt' WHERE user_id = ? AND course_id = ? AND status = 'pending'",
        [user.uid, quote.courseId]
      );

      const storeItem = await tx.get<{ category: string; stock_quantity: number | null }>(
        'SELECT category, stock_quantity FROM courses WHERE id = ?',
        [quote.courseId]
      );
      if (storeItem && isStoreProductCategory(storeItem.category)) {
        if (storeItem.stock_quantity === null || storeItem.stock_quantity === undefined) {
          throw new Error('Store stock has not been initialized by Admin yet.');
        }
        if (Number(storeItem.stock_quantity) < 1) throw new Error('This product is Out of Stock.');
        const changed = await tx.run(
          "UPDATE courses SET stock_quantity = stock_quantity - 1 WHERE id = ? AND category IN ('Book Store', 'Apparel & T-Shirts', 'Stationery', 'Accessories', 'Other Store Products') AND stock_quantity > 0",
          [quote.courseId]
        );
        if (changed.changes !== 1) throw new Error('This product is Out of Stock.');
        const updatedStock = await tx.get<{ stock_quantity: number }>('SELECT stock_quantity FROM courses WHERE id = ?', [quote.courseId]);
        const stockAfter = Number(updatedStock?.stock_quantity ?? 0);
        const stockBefore = stockAfter + 1;
        await tx.run(
          'INSERT INTO inventory_movements (id, course_id, movement_type, quantity, stock_before, stock_after, reference_id, note, actor_email, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)',
          [`inv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, quote.courseId, 'sale_out', stockBefore, stockAfter, paymentId, isFree ? 'Free store order' : 'Stock reserved for payment verification', user.email, now]
        );
      }
      await tx.run(
        `INSERT INTO payment_transactions
         (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, coupon_code, discount_percent, status, verification_note, branch_id, created_at, verified_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          paymentId,
          finalTxId,
          user.uid,
          user.displayName,
          user.email,
          studentPhone,
          quote.courseId,
          quote.courseTitle,
          isFree ? 'Direct Free' : gateway,
          quote.payableBdt,
          quote.originalPriceBdt,
          quote.couponCode,
          quote.discountPercent,
          txStatus,
          isFree ? 'Auto-verified free course enrollment' : 'Awaiting admin verification',
          branchId,
          now,
          isFree ? now : '',
        ]
      );

      if (existingEnrollment) {
        await tx.run(
          `UPDATE enrollments
           SET payment_method = ?, transaction_id = ?, amount_paid_bdt = ?, coupon_code = ?, status = ?
           WHERE id = ?`,
          [
            isFree ? 'Direct Free' : gateway,
            finalTxId,
            quote.payableBdt,
            quote.couponCode,
            enrollmentStatus,
            enrollmentId,
          ]
        );
      } else {
        await tx.run(
          `INSERT INTO enrollments
           (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
           VALUES (?, ?, ?, ?, '[]', '{}', 0, ?, ?, ?, ?, ?)`,
          [
            enrollmentId,
            user.uid,
            quote.courseId,
            now,
            isFree ? 'Direct Free' : gateway,
            finalTxId,
            quote.payableBdt,
            quote.couponCode,
            enrollmentStatus,
          ]
        );
      }

      if (isFree) {
        await tx.run(
          'UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?',
          [quote.courseId]
        );
      }

      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          user.email,
          user.role,
          isFree ? 'course_enrolled_free' : 'payment_submitted',
          `${user.displayName} submitted ${gateway} payment (${finalTxId}) of ৳${quote.payableBdt} for ${quote.courseTitle}`,
          now,
        ]
      );
    });

    const savedEnrollment = await db.get<Record<string, unknown>>(
      'SELECT * FROM enrollments WHERE id = ?',
      [enrollmentId]
    );

    res.status(201).json({
      quote,
      transactionId: paymentId,
      txReference: finalTxId,
      status: txStatus,
      enrollment: savedEnrollment ? mapEnrollmentRow(savedEnrollment) : undefined,
    });
  } catch (err) {
    const dbError = err as { code?: string; errno?: number; message?: string; cause?: { code?: string; errno?: number; message?: string } };
    const dbCause = dbError?.cause;
    const duplicateReference =
      dbError?.code === 'ER_DUP_ENTRY' ||
      dbError?.code === 'SQLITE_CONSTRAINT' ||
      dbError?.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
      dbError?.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      dbError?.errno === 1062 ||
      dbCause?.code === 'ER_DUP_ENTRY' ||
      dbCause?.code === 'SQLITE_CONSTRAINT' ||
      dbCause?.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
      dbCause?.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      dbCause?.errno === 1062 ||
      /unique constraint failed:\s*payment_reference_claims\.(gateway_key|reference_key)|duplicate entry.*payment_reference_claims/i.test(
        `${dbError?.message || ''} ${dbCause?.message || ''}`
      );
    if (duplicateReference) {
      res.status(409).json({ error: 'This gateway transaction reference has already been used.' });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Checkout failed.',
    });
  }
});

learningRouter.post('/learning/complete-lesson', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const body = req.body as { courseId?: string; lessonId?: string };
    const { courseId, lessonId } = body;
    if (!courseId || !lessonId) {
      res.status(400).json({ error: 'courseId and lessonId are required.' });
      return;
    }

    const db = getDb();
    const enrRow = await db.get<Record<string, unknown>>(
      "SELECT * FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed')",
      [user.uid, courseId]
    );
    if (!enrRow) {
      res.status(403).json({ error: 'Active enrollment required to track progress.' });
      return;
    }

    // The submitted lesson must belong to the course being tracked.
    const lessonRow = await db.get<{ id: string; batch_id: string | null }>(
      'SELECT id, batch_id FROM lessons WHERE id = ? AND course_id = ?',
      [lessonId, courseId]
    );
    if (!lessonRow) {
      res.status(404).json({ error: 'Lesson not found in this course.' });
      return;
    }
    if (lessonRow.batch_id) {
      if (String(lessonRow.batch_id) !== String(enrRow.batch_id || '')) {
        res.status(403).json({ error: 'This lecture is restricted to another batch.' });
        return;
      }
      const batch = await db.get<{ active: number }>('SELECT active FROM course_batches WHERE id = ?', [String(lessonRow.batch_id)]);
      if (Number(batch?.active ?? 0) !== 1) {
        res.status(403).json({ error: 'This batch is currently paused.' });
        return;
      }
    }

    const courseLessons = await db.all<{ id: string }>(
      'SELECT id FROM lessons WHERE course_id = ? AND is_published = 1 AND (batch_id IS NULL OR batch_id = ?)',
      [courseId, typeof enrRow.batch_id === 'string' ? enrRow.batch_id : null]
    );
    const validLessonIds = new Set(courseLessons.map((lesson) => String(lesson.id)));
    const totalLessons = validLessonIds.size;
    if (totalLessons === 0) {
      res.status(409).json({ error: 'This course has no lessons available to complete.' });
      return;
    }

    let parsedCompleted: unknown;
    try {
      parsedCompleted = JSON.parse(String(enrRow.completed_lesson_ids_json || '[]'));
    } catch {
      parsedCompleted = [];
    }
    const completed = Array.isArray(parsedCompleted)
      ? [...new Set(parsedCompleted.filter((id): id is string => typeof id === 'string' && validLessonIds.has(id)))]
      : [];
    if (!completed.includes(lessonId)) completed.push(lessonId);

    const progressPercent = Math.min(100, Math.round((completed.length / totalLessons) * 100));
    const nextStatus = progressPercent >= 100 ? 'completed' : 'active';

    await db.run(
      'UPDATE enrollments SET completed_lesson_ids_json = ?, progress_percent = ?, status = ? WHERE id = ?',
      [JSON.stringify(completed), progressPercent, nextStatus, String(enrRow.id)]
    );

    let certificateIssued = null;
    if (progressPercent >= 100) {
      const existingCert = await db.get<Record<string, unknown>>(
        'SELECT * FROM certificates WHERE user_id = ? AND course_id = ?',
        [user.uid, courseId]
      );
      if (!existingCert) {
        const courseRow = await db.get<{ title: string }>(
          'SELECT title FROM courses WHERE id = ?',
          [courseId]
        );
        const certId = `AEC-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const issuedAtLabel = new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await db.run(
          'INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
          [
            `cert-${Date.now()}`,
            certId,
            user.uid,
            user.displayName,
            courseId,
            courseRow?.title || courseId,
            100,
            issuedAtLabel,
          ]
        );
        certificateIssued = certId;
      }
    }

    const updated = await db.get<Record<string, unknown>>(
      'SELECT * FROM enrollments WHERE id = ?',
      [String(enrRow.id)]
    );
    res.json({
      enrollment: updated ? mapEnrollmentRow(updated) : null,
      certificateIssued,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to mark lesson complete.',
    });
  }
});

learningRouter.post('/learning/quiz-score', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const body = req.body as {
      courseId?: string;
      lessonId?: string;
      answers?: Record<string, number>;
    };
    if (!body.courseId || !body.lessonId || !body.answers) {
      res.status(400).json({ error: 'courseId, lessonId, and answers are required.' });
      return;
    }

    const db = getDb();
    const enrRow = await db.get<Record<string, unknown>>(
      "SELECT * FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed')",
      [user.uid, body.courseId]
    );
    if (!enrRow) {
      res.status(403).json({ error: 'Active enrollment required to submit lesson quiz.' });
      return;
    }

    const lessonRow = await db.get<Record<string, unknown>>(
      'SELECT quiz_json, batch_id FROM lessons WHERE id = ? AND course_id = ?',
      [body.lessonId, body.courseId]
    );
    if (!lessonRow) {
      res.status(404).json({ error: 'Lesson quiz not found.' });
      return;
    }
    if (lessonRow.batch_id) {
      if (String(lessonRow.batch_id) !== String(enrRow.batch_id || '')) {
        res.status(403).json({ error: 'This quiz is restricted to another batch.' });
        return;
      }
      const batch = await db.get<{ active: number }>('SELECT active FROM course_batches WHERE id = ?', [String(lessonRow.batch_id)]);
      if (Number(batch?.active ?? 0) !== 1) {
        res.status(403).json({ error: 'This batch is currently paused.' });
        return;
      }
    }

    const questions: QuizQuestion[] = JSON.parse(String(lessonRow.quiz_json || '[]'));
    const result = gradeQuiz(questions, body.answers, 60);

    const quizScores: Record<string, number> = JSON.parse(String(enrRow.quiz_scores_json || '{}'));
    quizScores[body.lessonId] = result.scorePercent;

    let completed: string[] = [];
    try {
      const parsed = JSON.parse(String(enrRow.completed_lesson_ids_json || '[]'));
      if (Array.isArray(parsed)) {
        completed = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      completed = [];
    }

    let progressPercent = Number(enrRow.progress_percent ?? 0);
    let nextStatus = String(enrRow.status || 'active');
    let certificateIssued: string | null = null;

    if (result.passed) {
      const courseLessons = await db.all<{ id: string }>(
        'SELECT id FROM lessons WHERE course_id = ? AND is_published = 1 AND (batch_id IS NULL OR batch_id = ?)',
        [body.courseId, typeof enrRow.batch_id === 'string' ? enrRow.batch_id : null]
      );
      const validIds = new Set(courseLessons.map((l) => String(l.id)));
      completed = [...new Set(completed.filter((id) => validIds.has(id)))];
      if (validIds.has(body.lessonId) && !completed.includes(body.lessonId)) {
        completed.push(body.lessonId);
      }
      if (validIds.size > 0) {
        progressPercent = Math.min(100, Math.round((completed.length / validIds.size) * 100));
      }
      nextStatus = progressPercent >= 100 ? 'completed' : 'active';
      if (progressPercent >= 100) {
        const existingCert = await db.get<Record<string, unknown>>(
          'SELECT cert_id FROM certificates WHERE user_id = ? AND course_id = ?',
          [user.uid, body.courseId]
        );
        if (!existingCert) {
          const courseRow = await db.get<{ title: string }>(
            'SELECT title FROM courses WHERE id = ?',
            [body.courseId]
          );
          const certId = `AEC-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const issuedAtLabel = new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
          await db.run(
            'INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
            [
              `cert-${Date.now()}`,
              certId,
              user.uid,
              user.displayName,
              body.courseId,
              courseRow?.title || body.courseId,
              result.scorePercent,
              issuedAtLabel,
            ]
          );
          certificateIssued = certId;
        }
      }
    }

    await db.run(
      'UPDATE enrollments SET quiz_scores_json = ?, completed_lesson_ids_json = ?, progress_percent = ?, status = ? WHERE id = ?',
      [JSON.stringify(quizScores), JSON.stringify(completed), progressPercent, nextStatus, String(enrRow.id)]
    );

    const updated = await db.get<Record<string, unknown>>(
      'SELECT * FROM enrollments WHERE id = ?',
      [String(enrRow.id)]
    );
    res.json({
      result,
      enrollment: updated ? mapEnrollmentRow(updated) : null,
      certificateIssued,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to submit lesson quiz.',
    });
  }
});

learningRouter.post('/attendance/online', requireAuth, async (_req, res) => {
  // A Join click is not proof of attendance. This legacy endpoint is intentionally
  // closed so older clients cannot self-certify a student as present.
  res.status(403).json({
    error: 'Live-class attendance must be recorded by an authorized teacher or Admin after the session.',
  });
});
