import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { calculateServerCheckout } from '../services/pricing.js';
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
    courseId: String(row.course_id),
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
      referralCode?: string;
      gateway?: string;
      txId?: string;
      studentPhone?: string;
      branchId?: string;
    };

    const courseId = (body.courseId || '').trim();
    const gateway = (body.gateway || 'bKash').trim();
    const clientTxId = (body.txId || '').trim();
    const studentPhone = (body.studentPhone || user.phone || '').trim();
    const incomingRefCode = (body.referralCode || body.couponCode || '').trim().toUpperCase();
    // Payment branch attribution must come from the authenticated profile, not the request body.
    const branchId = user.branchId.trim();

    if (!courseId) {
      res.status(400).json({ error: 'courseId is required.' });
      return;
    }

    const db = getDb();
    const quote = await calculateServerCheckout(courseId, body.couponCode, db);

    const affiliateMatch = incomingRefCode
      ? await db.get<{ user_id: string; referral_code: string; commission_percent: number }>(
          "SELECT ra.user_id, ra.referral_code, ra.commission_percent FROM role_applications ra INNER JOIN users u ON ra.user_id = u.uid WHERE ra.requested_role = 'affiliate' AND ra.status = 'approved' AND u.active = 1 AND UPPER(ra.referral_code) = ? LIMIT 1",
          [incomingRefCode]
        )
      : undefined;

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
      await tx.run(
        "UPDATE payment_transactions SET status = 'rejected', verification_note = 'Superseded by newer checkout attempt' WHERE user_id = ? AND course_id = ? AND status = 'pending'",
        [user.uid, quote.courseId]
      );
      await tx.run(
        `INSERT INTO payment_transactions
         (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, coupon_code, referral_code, discount_percent, status, verification_note, branch_id, created_at, verified_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          affiliateMatch?.referral_code || '',
          quote.discountPercent,
          txStatus,
          isFree ? 'Auto-verified free course enrollment' : 'Awaiting admin verification',
          branchId,
          now,
          isFree ? now : '',
        ]
      );

      if (affiliateMatch) {
        const commPct = Math.max(1, Math.min(50, Number(affiliateMatch.commission_percent || 15)));
        const commBdt = Math.round((quote.payableBdt * commPct) / 100);
        await tx.run(
          `INSERT INTO affiliate_referrals (id, affiliate_user_id, referral_code, payment_id, student_name, course_title, amount_bdt, commission_percent, commission_bdt, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `affref-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            affiliateMatch.user_id,
            affiliateMatch.referral_code,
            paymentId,
            user.displayName,
            quote.courseTitle,
            quote.payableBdt,
            commPct,
            commBdt,
            txStatus,
            now,
          ]
        );
      }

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
    const lessonRow = await db.get<{ id: string }>(
      'SELECT id FROM lessons WHERE id = ? AND course_id = ?',
      [lessonId, courseId]
    );
    if (!lessonRow) {
      res.status(404).json({ error: 'Lesson not found in this course.' });
      return;
    }

    const courseLessons = await db.all<{ id: string }>(
      'SELECT id FROM lessons WHERE course_id = ?',
      [courseId]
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
      'SELECT quiz_json FROM lessons WHERE id = ? AND course_id = ?',
      [body.lessonId, body.courseId]
    );
    if (!lessonRow) {
      res.status(404).json({ error: 'Lesson quiz not found.' });
      return;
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
        'SELECT id FROM lessons WHERE course_id = ?',
        [body.courseId]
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
