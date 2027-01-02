import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { mapEnrollmentRow } from './learning.js';
import { getSiteSettings, mapCourseRow, mapLiveClassRow } from './catalog.js';
import type { SiteSettings } from '../../src/types/lms.js';
import { validateCourseDraft } from '../../src/utils/lmsLogic.js';

export const portalsRouter = Router();

async function resolveBranchResourceScope(
  db: ReturnType<typeof getDb>,
  user: { role: string; branchId?: string },
  requestedBranchId?: string,
): Promise<string | null> {
  const branchId = user.role === 'admin'
    ? String(requestedBranchId || '').trim()
    : String(user.branchId || '').trim();
  if (!branchId) return null;
  const branch = await db.get<{ id: string }>(
    'SELECT id FROM branches WHERE id = ? AND active = 1',
    [branchId]
  );
  return branch ? branchId : null;
}

async function courseBelongsToBranch(db: ReturnType<typeof getDb>, courseId: string, branchId: string) {
  return Boolean(await db.get(
    `SELECT c.id FROM courses c
     LEFT JOIN users t ON t.uid = c.instructor_id AND t.role = 'teacher'
     WHERE c.id = ? AND c.trashed = 0 AND COALESCE(NULLIF(c.branch_id, ''), t.branch_id) = ?`,
    [courseId, branchId]
  ));
}


portalsRouter.post('/teacher/verification', requireRole('teacher'), async (req: AuthenticatedRequest, res) => {
  try {
    const documentUrl = String((req.body as { documentUrl?: string }).documentUrl || '').trim();
    let parsed: URL;
    try { parsed = new URL(documentUrl); } catch { res.status(400).json({ error: 'Provide a valid HTTPS document link.' }); return; }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || documentUrl.length > 2048) {
      res.status(400).json({ error: 'Use a valid HTTPS link without embedded credentials.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const changed = await tx.run(
        "UPDATE users SET teacher_verification_status = 'pending', teacher_document_url = ?, teacher_verification_note = '', teacher_verified_by = '', teacher_verified_at = '' WHERE uid = ? AND role = 'teacher'",
        [documentUrl, req.user!.uid]
      );
      if (changed.changes !== 1) throw new Error('Teacher account was not found or is no longer eligible to submit verification.');
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'teacher', 'teacher_verification_submitted', `Teacher ${req.user!.uid} submitted a verification document link: ${documentUrl}`, now]
      );
    });
    res.json({ status: 'pending', documentUrl });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit teacher verification.' });
  }
});

// ==================== STUDENT OVERVIEW ====================
portalsRouter.get('/student/overview', requireRole('student', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const db = getDb();

    const enrRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM enrollments WHERE user_id = ? ORDER BY enrolled_at DESC',
      [user.uid]
    );
    const enrollments = enrRows.map(mapEnrollmentRow);

    const certRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM certificates WHERE user_id = ? ORDER BY id DESC',
      [user.uid]
    );

    const txRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM payment_transactions WHERE user_id = ? ORDER BY created_at DESC',
      [user.uid]
    );

    const attRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM attendance_records WHERE student_id = ? OR student_email = ? ORDER BY session_date DESC',
      [user.uid, user.email]
    );

    const attemptRows = await db.all<Record<string, unknown>>(
      `SELECT ea.*, e.title AS exam_title, e.course_id
       FROM exam_attempts ea
       LEFT JOIN exams e ON ea.exam_id = e.id
       WHERE ea.user_id = ?
       ORDER BY ea.submitted_at DESC`,
      [user.uid]
    );

    const subRows = await db.all<Record<string, unknown>>(
      `SELECT s.*, a.title AS assignment_title, a.course_id
       FROM assignment_submissions s
       LEFT JOIN assignments a ON s.assignment_id = a.id
       WHERE s.user_id = ?
       ORDER BY s.submitted_at DESC`,
      [user.uid]
    );

    const bookingRows = await db.all<{ live_class_id: string }>(
      'SELECT live_class_id FROM live_class_bookings WHERE user_id = ?',
      [user.uid]
    );

    res.json({
      enrollments,
      bookedLiveClassIds: bookingRows.map((b) => String(b.live_class_id)),
      certificates: certRows.map((c) => ({
        id: String(c.id),
        certId: String(c.cert_id),
        userId: String(c.user_id),
        studentName: String(c.student_name),
        courseId: String(c.course_id),
        courseTitle: String(c.course_title),
        scorePercent: Number(c.score_percent ?? 100),
        issuedAtLabel: String(c.issued_at_label),
        revoked: Number(c.revoked ?? 0) === 1,
      })),
      transactions: txRows.map((t) => ({
        id: String(t.id),
        txId: String(t.tx_id),
        userId: String(t.user_id),
        studentName: String(t.student_name),
        studentEmail: String(t.student_email),
        studentPhone: String(t.student_phone || ''),
        courseId: String(t.course_id),
        courseTitle: String(t.course_title),
        gateway: String(t.gateway),
        amountBdt: Number(t.amount_bdt),
        originalPriceBdt: Number(t.original_price_bdt),
        couponCode: String(t.coupon_code || ''),
        discountPercent: Number(t.discount_percent ?? 0),
        status: String(t.status),
        verificationNote: String(t.verification_note || ''),
        createdAt: String(t.created_at),
        verifiedAt: String(t.verified_at || ''),
      })),
      attendance: attRows.map((a) => ({
        id: String(a.id),
        studentId: String(a.student_id || ''),
        studentName: String(a.student_name),
        studentEmail: String(a.student_email || ''),
        branchId: String(a.branch_id || ''),
        branchName: String(a.branch_name || ''),
        courseId: String(a.course_id || ''),
        courseTitle: String(a.course_title),
        sessionDate: String(a.session_date),
        mode: String(a.mode) as 'online' | 'offline' | 'hybrid',
        status: String(a.status) as 'present' | 'late' | 'absent' | 'excused',
        recordedBy: String(a.recorded_by),
        createdAt: String(a.created_at),
      })),
      examAttempts: attemptRows.map((a) => ({
        id: String(a.id),
        examId: String(a.exam_id),
        examTitle: String(a.exam_title || a.exam_id),
        userId: String(a.user_id),
        scorePercent: Number(a.score_percent),
        passed: Number(a.passed) === 1,
        earnedMarks: Number(a.earned_marks),
        totalMarks: Number(a.total_marks),
        submittedAt: String(a.submitted_at),
      })),
      assignmentSubmissions: subRows.map((s) => ({
        id: String(s.id),
        assignmentId: String(s.assignment_id),
        assignmentTitle: String(s.assignment_title || s.assignment_id),
        userId: String(s.user_id),
        submissionText: String(s.submission_text),
        attachmentUrl: String(s.attachment_url || ''),
        grade: s.grade === null || s.grade === undefined ? null : Number(s.grade),
        feedback: String(s.feedback || ''),
        status: String(s.status),
        submittedAt: String(s.submitted_at),
        gradedAt: String(s.graded_at || ''),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load student overview.' });
  }
});

// ==================== TEACHER PORTAL ====================
portalsRouter.get(
  '/teacher/overview',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const teacherId = req.user!.uid;
      const courses = (await db.all<Record<string, unknown>>(
        isAdmin
          ? 'SELECT * FROM courses WHERE trashed = 0 ORDER BY created_at DESC'
          : 'SELECT * FROM courses WHERE trashed = 0 AND instructor_id = ? ORDER BY created_at DESC',
        isAdmin ? [] : [teacherId]
      )).map(mapCourseRow);
      const courseIds = courses.map((course) => course.id);
      const batches = courseIds.length
        ? await db.all<Record<string, unknown>>(
            `SELECT * FROM course_batches WHERE active = 1 AND course_id IN (${courseIds.map(() => '?').join(',')}) ORDER BY starts_at ASC`,
            courseIds
          )
        : [];
      const liveClasses = (await db.all<Record<string, unknown>>(
        isAdmin
          ? 'SELECT * FROM live_classes ORDER BY scheduled_iso ASC'
          : 'SELECT * FROM live_classes WHERE instructor_id = ? ORDER BY scheduled_iso ASC',
        isAdmin ? [] : [teacherId]
      )).map(mapLiveClassRow);
      const exams = await db.all<Record<string, unknown>>(
        `SELECT e.*, c.title AS course_title, (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS q_count
         FROM exams e INNER JOIN courses c ON e.course_id = c.id WHERE (? = 1 OR c.instructor_id = ?) ORDER BY e.created_at DESC`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );
      const assignments = await db.all<Record<string, unknown>>(
        `SELECT a.*, c.title AS course_title, l.title AS lesson_title FROM assignments a INNER JOIN courses c ON a.course_id = c.id LEFT JOIN lessons l ON l.id = a.lesson_id WHERE (? = 1 OR c.instructor_id = ?) ORDER BY a.created_at DESC`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );
      const attendanceRows = req.user!.role === 'admin'
        ? await db.all<Record<string, unknown>>(
            'SELECT * FROM attendance_records ORDER BY session_date DESC, created_at DESC LIMIT 300'
          )
        : await db.all<Record<string, unknown>>(
            `SELECT * FROM attendance_records
             WHERE course_id IN (SELECT id FROM courses WHERE instructor_id = ?)
             ORDER BY session_date DESC, created_at DESC LIMIT 300`,
            [teacherId]
          );
      const attendanceSummaryRows = await db.all<Record<string, unknown>>(
        isAdmin
          ? `SELECT session_date,
                    COUNT(*) AS total,
                    COUNT(CASE WHEN status = 'present' THEN 1 END) AS present,
                    COUNT(CASE WHEN status = 'late' THEN 1 END) AS late,
                    COUNT(CASE WHEN status = 'absent' THEN 1 END) AS absent,
                    COUNT(CASE WHEN status = 'excused' THEN 1 END) AS excused
             FROM attendance_records
             GROUP BY session_date
             ORDER BY session_date DESC`
          : `SELECT session_date,
                    COUNT(*) AS total,
                    COUNT(CASE WHEN status = 'present' THEN 1 END) AS present,
                    COUNT(CASE WHEN status = 'late' THEN 1 END) AS late,
                    COUNT(CASE WHEN status = 'absent' THEN 1 END) AS absent,
                    COUNT(CASE WHEN status = 'excused' THEN 1 END) AS excused
             FROM attendance_records
             WHERE course_id IN (SELECT id FROM courses WHERE instructor_id = ?)
             GROUP BY session_date
             ORDER BY session_date DESC`,
        isAdmin ? [] : [teacherId]
      );
      const submissions = await db.all<Record<string, unknown>>(
        `SELECT s.*, a.title AS assignment_title, a.max_marks AS assignment_max_marks, u.display_name AS student_name, u.email AS student_email
         FROM assignment_submissions s
         INNER JOIN assignments a ON s.assignment_id = a.id
         INNER JOIN courses c ON a.course_id = c.id
         LEFT JOIN users u ON s.user_id = u.uid
         WHERE (? = 1 OR c.instructor_id = ?)
         ORDER BY s.submitted_at DESC`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );

      res.json({
        courses,
        batches: batches.map((batch) => ({
          id: String(batch.id),
          courseId: String(batch.course_id),
          name: String(batch.name),
          startsAt: String(batch.starts_at || ''),
          endsAt: String(batch.ends_at || ''),
          active: Number(batch.active ?? 1) === 1,
          createdAt: String(batch.created_at || ''),
        })),
        liveClasses,
        exams: exams.map((e) => ({
          id: String(e.id),
          courseId: String(e.course_id),
          courseTitle: String(e.course_title || ''),
          title: String(e.title),
          titleBn: String(e.title_bn || ''),
          description: String(e.description || ''),
          durationMinutes: Number(e.duration_minutes ?? 20),
          passMarkPercent: Number(e.pass_mark_percent ?? 60),
          active: Number(e.active ?? 1) === 1,
          questionCount: Number(e.q_count ?? 0),
          createdAt: String(e.created_at),
        })),
        assignments: assignments.map((a) => ({
          id: String(a.id),
          courseId: String(a.course_id),
          courseTitle: String(a.course_title || ''),
          lessonId: a.lesson_id ? String(a.lesson_id) : null,
          lessonTitle: a.lesson_title ? String(a.lesson_title) : '',
          title: String(a.title),
          instructions: String(a.instructions),
          dueDate: String(a.due_date || ''),
          maxMarks: Number(a.max_marks ?? 100),
          active: Number(a.active ?? 1) === 1,
          createdAt: String(a.created_at),
        })),
        attendanceSummaryByDate: attendanceSummaryRows.map((row) => ({
          sessionDate: String(row.session_date || ''),
          total: Number(row.total || 0),
          present: Number(row.present || 0),
          late: Number(row.late || 0),
          absent: Number(row.absent || 0),
          excused: Number(row.excused || 0),
        })),
        attendance: attendanceRows.map((a) => ({
          id: String(a.id),
          studentId: String(a.student_id || ''),
          studentName: String(a.student_name),
          studentEmail: String(a.student_email || ''),
          branchId: String(a.branch_id || ''),
          branchName: String(a.branch_name || ''),
          courseId: String(a.course_id || ''),
          courseTitle: String(a.course_title),
          sessionDate: String(a.session_date),
          mode: String(a.mode) as 'online' | 'offline',
          status: String(a.status) as 'present' | 'late' | 'absent',
          recordedBy: String(a.recorded_by),
          createdAt: String(a.created_at),
        })),
        submissions: submissions.map((s) => ({
          id: String(s.id),
          assignmentId: String(s.assignment_id),
          assignmentTitle: String(s.assignment_title || ''),
          maxMarks: Number(s.assignment_max_marks ?? 100),
          userId: String(s.user_id),
          studentName: String(s.student_name || 'Student'),
          studentEmail: String(s.student_email || ''),
          submissionText: String(s.submission_text),
          attachmentUrl: String(s.attachment_url || ''),
          grade: s.grade === null || s.grade === undefined ? null : Number(s.grade),
          feedback: String(s.feedback || ''),
          status: String(s.status),
          submittedAt: String(s.submitted_at),
          gradedAt: String(s.graded_at || ''),
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load teacher portal.' });
    }
  }
);

portalsRouter.post(
  '/teacher/courses',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        id?: string;
        title?: string;
        titleBn?: string;
        subtitle?: string;
        subtitleBn?: string;
        category?: string;
        level?: string;
        instructorName?: string;
        priceBdt?: number;
        originalPriceBdt?: number;
        durationLabel?: string;
        thumbnailUrl?: string;
        published?: boolean;
      };

      const slugId = (
        body.id ||
        (body.title || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      ).slice(0, 80);

      const errMsg = validateCourseDraft({
        id: slugId,
        title: body.title || '',
        subtitle: body.subtitle || '',
        instructorName: body.instructorName || req.user!.displayName,
        priceBdt: Number(body.priceBdt ?? 0),
      });
      if (errMsg) {
        res.status(400).json({ error: errMsg });
        return;
      }

      const db = getDb();
      const existing = await db.get<{ id: string; instructor_id: string }>('SELECT id, instructor_id FROM courses WHERE id = ?', [slugId]);
      if (existing && req.user!.role === 'teacher' && existing.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only edit courses assigned to their account.' });
        return;
      }
      const now = new Date().toISOString();

      if (existing) {
        await db.run(
          `UPDATE courses SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, category = ?, level = ?, instructor_name = ?, price_bdt = ?, original_price_bdt = ?, duration_label = ?, thumbnail_url = ?, published = ?, updated_at = ? WHERE id = ?`,
          [
            body.title!.trim(),
            (body.titleBn || '').trim(),
            body.subtitle!.trim(),
            (body.subtitleBn || '').trim(),
            (body.category || 'IELTS').trim(),
            (body.level || 'Intermediate').trim(),
            (req.user!.role === 'admin' ? (body.instructorName || req.user!.displayName) : req.user!.displayName).trim(),
            Math.max(0, Math.round(Number(body.priceBdt ?? 0))),
            Math.max(0, Math.round(Number(body.originalPriceBdt ?? 0))),
            (body.durationLabel || '12 Weeks').trim(),
            (body.thumbnailUrl || '').trim(),
            body.published === false ? 0 : 1,
            now,
            slugId,
          ]
        );
      } else {
        await db.run(
          `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.9, 0, 0, ?, 0, '[]', ?, ?)`,
          [
            slugId,
            body.title!.trim(),
            (body.titleBn || '').trim(),
            body.subtitle!.trim(),
            (body.subtitleBn || '').trim(),
            (body.category || 'IELTS').trim(),
            (body.level || 'Intermediate').trim(),
            (req.user!.role === 'teacher' ? req.user!.displayName : (body.instructorName || req.user!.displayName)).trim(),
            req.user!.uid,
            req.user!.branchId || '',
            Math.max(0, Math.round(Number(body.priceBdt ?? 0))),
            Math.max(0, Math.round(Number(body.originalPriceBdt ?? 0))),
            (body.durationLabel || '12 Weeks').trim(),
            (body.thumbnailUrl || '').trim(),
            body.published === false ? 0 : 1,
            now,
            now,
          ]
        );
      }

      const saved = await db.get<Record<string, unknown>>('SELECT * FROM courses WHERE id = ?', [slugId]);
      res.status(existing ? 200 : 201).json({ course: saved ? mapCourseRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save course.' });
    }
  }
);

portalsRouter.patch(
  '/teacher/courses/:courseId/modules',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const courseId = String(req.params.courseId || '');
      const body = req.body as { sourceTitle?: string; targetTitle?: string };
      const sourceTitle = String(body.sourceTitle || '').trim();
      const targetTitle = String(body.targetTitle || '').trim();
      if (!sourceTitle || !targetTitle || sourceTitle.length > 120 || targetTitle.length > 120) {
        res.status(400).json({ error: 'Valid source and destination module names are required.' });
        return;
      }
      if (sourceTitle === targetTitle) {
        res.status(400).json({ error: 'The destination module must be different from the source module.' });
        return;
      }
      const db = getDb();
      const updatedCount = await db.transaction(async (tx) => {
        const course = await tx.get<{ instructor_id: string }>(
          'SELECT instructor_id FROM courses WHERE id = ? AND trashed = 0', [courseId]
        );
        if (!course) throw Object.assign(new Error('Course not found.'), { statusCode: 404 });
        if (req.user!.role === 'teacher' && course.instructor_id !== req.user!.uid) {
          throw Object.assign(new Error('Teachers can only manage modules in assigned courses.'), { statusCode: 403 });
        }
        const result = await tx.run(
          "UPDATE lessons SET module_title = ? WHERE course_id = ? AND COALESCE(NULLIF(TRIM(module_title), ''), 'Module 1') = ?",
          [targetTitle, courseId, sourceTitle]
        );
        if (result.changes === 0) throw Object.assign(new Error('Source module has no lectures in this course.'), { statusCode: 404 });
        return result.changes;
      });
      res.json({ courseId, sourceTitle, targetTitle, updatedCount });
    } catch (err) {
      const statusCode = Number((err as { statusCode?: number })?.statusCode || 500);
      res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Unable to update module lectures.' });
    }
  }
);

portalsRouter.post(
  '/teacher/courses/:courseId/lessons',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { courseId } = req.params;
      const body = req.body as {
        title?: string;
        batchId?: string | null;
        moduleTitle?: string;
        durationMinutes?: number;
        videoUrl?: string;
        notesMarkdown?: string;
        attachmentUrl?: string;
        thumbnailUrl?: string;
        isFreePreview?: boolean;
        published?: boolean;
        quizQuestions?: Array<{
          id?: string;
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };
      if (!body.title || body.title.trim().length < 2) {
        res.status(400).json({ error: 'Lesson title is required.' });
        return;
      }

      const db = getDb();
      const course = await db.get<{ instructor_id: string }>('SELECT instructor_id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
      if (!course) { res.status(404).json({ error: 'Course not found.' }); return; }
      if (req.user!.role === 'teacher' && course.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only add lessons to assigned courses.' });
        return;
      }
      const batchId = body.batchId || null;
      if (batchId) {
        const batch = await db.get<{ id: string }>('SELECT id FROM course_batches WHERE id = ? AND course_id = ? AND active = 1', [batchId, courseId]);
        if (!batch) { res.status(400).json({ error: 'Selected batch is not active or does not belong to this course.' }); return; }
      }
      const countRow = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM lessons WHERE course_id = ?', [courseId]);
      const orderIndex = Number(countRow?.cnt ?? 0) + 1;
      const lessonId = `les-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

      const cleanQuiz = Array.isArray(body.quizQuestions)
        ? body.quizQuestions
            .filter((q) => q.question?.trim() && Array.isArray(q.options) && q.options.filter(Boolean).length >= 2)
            .map((q, idx) => {
              const opts = q.options!.map((o) => String(o).trim()).filter(Boolean);
              return {
                id: q.id || `lq-${Date.now()}-${idx + 1}`,
                question: q.question!.trim(),
                options: opts,
                correctIndex: Math.max(0, Math.min(opts.length - 1, Number(q.correctIndex ?? 0))),
                explanation: (q.explanation || '').trim(),
              };
            })
        : [];

      await db.run(
        'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, attachment_url, thumbnail_url, is_free_preview, is_published, quiz_json, batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          lessonId,
          courseId,
          body.title.trim(),
          (body.moduleTitle || 'Module 1').trim(),
          orderIndex,
          Math.max(1, Number(body.durationMinutes ?? 15)),
          (body.videoUrl || '').trim(),
          (body.notesMarkdown || '').trim(),
          (body.attachmentUrl || '').trim(),
          (body.thumbnailUrl || '').trim(),
          body.isFreePreview ? 1 : 0,
          body.published === false ? 0 : 1,
          JSON.stringify(cleanQuiz),
          batchId,
        ]
      );
      await db.run('UPDATE courses SET lesson_count = ? WHERE id = ?', [orderIndex, courseId]);

      res.status(201).json({ id: lessonId, courseId, orderIndex });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add lesson.' });
    }
  }
);

portalsRouter.patch(
  '/teacher/lessons/:lessonId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<Record<string, unknown>>('SELECT * FROM lessons WHERE id = ?', [
        req.params.lessonId,
      ]);
      if (!row) {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }
      const owner = await db.get<{ instructor_id: string }>('SELECT instructor_id FROM courses WHERE id = ?', [
        String(row.course_id),
      ]);
      if (req.user!.role === 'teacher' && owner?.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only edit lessons from assigned courses.' });
        return;
      }
      const body = req.body as {
        title?: string;
        batchId?: string | null;
        moduleTitle?: string;
        durationMinutes?: number;
        videoUrl?: string;
        notesMarkdown?: string;
        attachmentUrl?: string;
        thumbnailUrl?: string;
        isFreePreview?: boolean;
        published?: boolean;
        quizQuestions?: Array<{
          id?: string;
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };
      const title = body.title !== undefined ? body.title.trim() : String(row.title);
      const batchId = body.batchId === undefined ? (row.batch_id ? String(row.batch_id) : null) : (body.batchId || null);
      if (batchId) {
        const batch = await db.get<{ id: string }>('SELECT id FROM course_batches WHERE id = ? AND course_id = ? AND active = 1', [batchId, String(row.course_id)]);
        if (!batch) { res.status(400).json({ error: 'Selected batch is not active or does not belong to this course.' }); return; }
      }
      if (title.length < 2) {
        res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
        return;
      }
      const quizJson = Array.isArray(body.quizQuestions)
        ? JSON.stringify(
            body.quizQuestions
              .filter((q) => q.question?.trim() && Array.isArray(q.options) && q.options.filter(Boolean).length >= 2)
              .map((q, idx) => {
                const opts = q.options!.map((o) => String(o).trim()).filter(Boolean);
                return {
                  id: q.id || `lq-${Date.now()}-${idx + 1}`,
                  question: q.question!.trim(),
                  options: opts,
                  correctIndex: Math.max(0, Math.min(opts.length - 1, Number(q.correctIndex ?? 0))),
                  explanation: (q.explanation || '').trim(),
                };
              })
          )
        : String(row.quiz_json || '[]');

      await db.run(
        'UPDATE lessons SET title = ?, module_title = ?, duration_minutes = ?, video_url = ?, lecture_notes = ?, attachment_url = ?, thumbnail_url = ?, is_free_preview = ?, is_published = ?, quiz_json = ?, batch_id = ? WHERE id = ?',
        [
          title,
          (body.moduleTitle ?? String(row.module_title || 'Module 1')).trim(),
          Math.max(1, Number(body.durationMinutes ?? row.duration_minutes ?? 15)),
          (body.videoUrl ?? String(row.video_url || '')).trim(),
          (body.notesMarkdown ?? String(row.lecture_notes || '')).trim(),
          (body.attachmentUrl ?? String(row.attachment_url || '')).trim(),
          (body.thumbnailUrl ?? String(row.thumbnail_url || '')).trim(),
          body.isFreePreview === undefined ? Number(row.is_free_preview ?? 0) : body.isFreePreview ? 1 : 0,
          body.published === undefined ? Number(row.is_published ?? 1) : body.published ? 1 : 0,
          quizJson,
          batchId,
          req.params.lessonId,
        ]
      );
      res.json({ id: req.params.lessonId, courseId: String(row.course_id), title });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update lesson.' });
    }
  }
);

portalsRouter.post(
  '/teacher/live-classes',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        title?: string;
        instructorName?: string;
        instructorId?: string;
        track?: string;
        branchName?: string;
        scheduledAtLabel?: string;
        scheduledIso?: string;
        durationMinutes?: number;
        seatsTotal?: number;
        meetingLink?: string;
        courseId?: string;
        batchId?: string;
        classMode?: 'external' | 'p2p' | 'livekit';
      };
      const classMode = body.classMode === 'p2p' || body.classMode === 'livekit' ? body.classMode : 'external';
      const meetingLink = (body.meetingLink || '').trim();
      if (!body.title || (classMode === 'external' && !meetingLink)) {
        res.status(400).json({ error: 'Provide a class title and a meeting link for external classes.' });
        return;
      }
      if (meetingLink && !/^https?:\/\//i.test(meetingLink)) {
        res.status(400).json({ error: 'Meeting link must be a valid http:// or https:// URL.' });
        return;
      }
      const scheduledIsoInput: unknown = body.scheduledIso ?? new Date(Date.now() + 15 * 60 * 1000).toISOString();
      if (typeof scheduledIsoInput !== 'string') {
        res.status(400).json({ error: 'Provide a valid ISO date and time for the live class.' });
        return;
      }
      const scheduledIso = scheduledIsoInput.trim();
      const scheduledTimestamp = Date.parse(scheduledIso);
      // Keep the server-side range aligned with the native Staff Studio controls.
      const durationMinutes = Number(body.durationMinutes ?? 60);
      if (!Number.isFinite(scheduledTimestamp) || scheduledTimestamp <= Date.now()) {
        res.status(400).json({ error: 'Provide a valid future ISO date and time for the live class.' });
        return;
      }
      if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
        res.status(400).json({ error: 'Live class duration must be between 15 and 240 minutes.' });
        return;
      }
      const courseId = (body.courseId || '').trim();
      const batchId = (body.batchId || '').trim();
      if ((classMode === 'p2p' || classMode === 'livekit') && (!courseId || !batchId)) {
        res.status(400).json({ error: 'Select the course and batch for an AEC classroom.' });
        return;
      }
      if (courseId || batchId) {
        if (!courseId || !batchId) {
          res.status(400).json({ error: 'Course and batch must be selected together.' });
          return;
        }
        const assignedBatch = await getDb().get<{ id: string }>(
          'SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.instructor_id = ?',
          [batchId, courseId, req.user!.role === 'teacher' ? req.user!.uid : (body.instructorId || req.user!.uid)]
        );
        if (!assignedBatch) {
          res.status(403).json({ error: 'Select an active batch from a course you are allowed to manage.' });
          return;
        }
      }

      let assignedInstructorId = req.user!.uid;
      let assignedInstructorName = req.user!.displayName;
      let assignedBranchId = req.user!.branchId || '';
      if (req.user!.role === 'admin' && body.instructorId) {
        const selectedTeacher = await getDb().get<{ uid: string; display_name: string; branch_id: string }>(
          "SELECT uid, display_name, branch_id FROM users WHERE uid = ? AND role = 'teacher' AND active = 1",
          [body.instructorId]
        );
        if (!selectedTeacher) {
          res.status(400).json({ error: 'Select an active teacher account for this live class.' });
          return;
        }
        assignedInstructorId = selectedTeacher.uid;
        assignedInstructorName = selectedTeacher.display_name;
        assignedBranchId = selectedTeacher.branch_id || '';
      }
      const id = `lc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      await getDb().run(
        'INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at, course_id, batch_id, class_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?)',
        [
          id,
          body.title.trim(),
          assignedInstructorName.trim(),
          assignedInstructorId,
          (body.track || 'IELTS').trim(),
          assignedBranchId,
          (body.branchName || 'Online Live Studio').trim(),
          (body.scheduledAtLabel || 'Tomorrow 8:00 PM').trim(),
          scheduledIso,
          durationMinutes,
          classMode === 'p2p' ? 6 : classMode === 'livekit' ? 99 : Math.max(10, Number(body.seatsTotal ?? 150)),
          meetingLink,
          now,
          courseId || null,
          batchId || null,
          classMode,
        ]
      );
      const saved = await getDb().get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [id]);
      res.status(201).json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create live class.' });
    }
  }
);

portalsRouter.put(
  '/teacher/live-classes/:classId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const current = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [req.params.classId]);
      if (!current) {
        res.status(404).json({ error: 'Live class not found.' });
        return;
      }
      if (req.user!.role === 'teacher' && String(current.instructor_id || '') !== req.user!.uid) {
        res.status(403).json({ error: 'You can only edit your own live classes.' });
        return;
      }
      const body = req.body as {
        title?: string; instructorName?: string; instructorId?: string; track?: string; branchName?: string;
        scheduledAtLabel?: string; scheduledIso?: string; durationMinutes?: number;
        seatsTotal?: number; meetingLink?: string; classMode?: 'external' | 'p2p' | 'livekit';
        courseId?: string; batchId?: string;
      };
      const title = (body.title ?? String(current.title || '')).trim();
      const meetingLink = (body.meetingLink ?? String(current.meeting_link || '')).trim();
      if (body.scheduledIso !== undefined
        && (typeof body.scheduledIso !== 'string' || !Number.isFinite(Date.parse(body.scheduledIso)) || Date.parse(body.scheduledIso) <= Date.now())) {
        res.status(400).json({ error: 'Provide a valid future ISO date and time for the live class.' });
        return;
      }
      if (body.durationMinutes !== undefined
        && (!Number.isInteger(Number(body.durationMinutes)) || Number(body.durationMinutes) < 15 || Number(body.durationMinutes) > 240)) {
        res.status(400).json({ error: 'Live class duration must be between 15 and 240 minutes.' });
        return;
      }
      const currentMode = String(current.class_mode || 'external');
      const nextClassMode = body.classMode ?? (currentMode === 'p2p' || currentMode === 'livekit' ? currentMode : 'external');
      if (Number(current.active || 0) === 1 && nextClassMode !== String(current.class_mode || 'external')) {
        res.status(409).json({ error: 'End the active classroom before changing its classroom type.' });
        return;
      }
      let nextInstructorId = String(current.instructor_id || '');
      let nextInstructorName = String(current.instructor_name || '');
      if (req.user!.role === 'admin' && body.instructorId) {
        const selectedTeacher = await db.get<{ uid: string; display_name: string }>(
          "SELECT uid, display_name FROM users WHERE uid = ? AND role = 'teacher' AND active = 1",
          [body.instructorId]
        );
        if (!selectedTeacher) {
          res.status(400).json({ error: 'Select an active teacher account for this live class.' });
          return;
        }
        nextInstructorId = selectedTeacher.uid;
        nextInstructorName = selectedTeacher.display_name;
      }
      const nextCourseId = nextClassMode === 'p2p' || nextClassMode === 'livekit'
        ? String(body.courseId ?? current.course_id ?? '').trim()
        : '';
      const nextBatchId = nextClassMode === 'p2p' || nextClassMode === 'livekit'
        ? String(body.batchId ?? current.batch_id ?? '').trim()
        : '';
      if (nextClassMode === 'p2p' || nextClassMode === 'livekit') {
        if (!nextCourseId || !nextBatchId) {
          res.status(400).json({ error: 'Select a course and active batch for an AEC classroom.' });
          return;
        }
        const assignedBatch = await db.get<{ id: string }>(
          'SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.instructor_id = ?',
          [nextBatchId, nextCourseId, nextInstructorId]
        );
        if (!assignedBatch) {
          res.status(403).json({ error: 'The selected teacher must be assigned to the selected course and active batch.' });
          return;
        }
      }
      if (!['external', 'p2p', 'livekit'].includes(String(nextClassMode))
        || !title
        || (nextClassMode === 'external' && !meetingLink)
        || (meetingLink && !/^https?:\/\//i.test(meetingLink))) {
        res.status(400).json({ error: nextClassMode === 'external'
          ? 'A class title and valid http(s) meeting link are required.'
          : 'Provide a valid class title and an assigned course batch.' });
        return;
      }
      if (nextClassMode === 'livekit' && Number(current.seats_booked || 0) > 99) {
        res.status(409).json({ error: 'This class already has more than 99 learner bookings and cannot be converted to a 100-participant SFU room.' });
        return;
      }
      const requestedSeats = nextClassMode === 'p2p' ? 6 : nextClassMode === 'livekit' ? 99 : Number(body.seatsTotal ?? current.seats_total ?? 30);
      const seatsTotal = Math.max(Number(current.seats_booked || 0), Math.max(1, requestedSeats));
      await db.run(
        'UPDATE live_classes SET title = ?, instructor_name = ?, instructor_id = ?, track = ?, branch_name = ?, scheduled_at_label = ?, scheduled_iso = ?, duration_minutes = ?, seats_total = ?, meeting_link = ?, course_id = ?, batch_id = ?, class_mode = ? WHERE id = ?',
        [
          title,
          req.user!.role === 'admin' ? nextInstructorName : (body.instructorName ?? nextInstructorName).trim(),
          nextInstructorId,
          (body.track ?? String(current.track || '')).trim(),
          (body.branchName ?? String(current.branch_name || '')).trim(),
          (body.scheduledAtLabel ?? String(current.scheduled_at_label || '')).trim(),
          (body.scheduledIso ?? String(current.scheduled_iso || '')).trim(),
          Number(body.durationMinutes ?? current.duration_minutes ?? 60),
          seatsTotal,
          meetingLink,
          nextCourseId || null,
          nextBatchId || null,
          nextClassMode,
          req.params.classId,
        ]
      );
      const saved = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [req.params.classId]);
      res.json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update live class.' });
    }
  }
);

portalsRouter.delete(
  '/teacher/live-classes/:classId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const liveClass = await db.get<{ active: number; seats_booked: number; instructor_id: string }>(
        'SELECT active, seats_booked, instructor_id FROM live_classes WHERE id = ?',
        [req.params.classId]
      );
      if (!liveClass) {
        res.status(404).json({ error: 'Live class not found.' });
        return;
      }
      if (req.user!.role === 'teacher' && String(liveClass.instructor_id || '') !== req.user!.uid) {
        res.status(403).json({ error: 'You can only delete your own live classes.' });
        return;
      }
      if (Number(liveClass.active) === 1 || Number(liveClass.seats_booked) > 0) {
        res.status(409).json({ error: 'Deactivate the class and clear all bookings before deleting it.' });
        return;
      }
      const membership = await db.get<{ count: number }>(
        'SELECT COUNT(*) AS count FROM live_classroom_members WHERE live_class_id = ?',
        [req.params.classId]
      );
      if (Number(membership?.count || 0) > 0) {
        res.status(409).json({ error: 'This classroom has participant history and cannot be deleted.' });
        return;
      }
      await db.run('DELETE FROM live_classroom_signals WHERE live_class_id = ?', [req.params.classId]);
      await db.run('DELETE FROM live_classes WHERE id = ?', [req.params.classId]);
      res.json({ deleted: req.params.classId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete live class.' });
    }
  }
);

portalsRouter.delete(
  '/teacher/lessons/:lessonId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ course_id: string }>('SELECT course_id FROM lessons WHERE id = ?', [
        req.params.lessonId,
      ]);
      if (!row) {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }
      const owner = await db.get<{ instructor_id: string }>('SELECT instructor_id FROM courses WHERE id = ?', [row.course_id]);
      if (req.user!.role === 'teacher' && owner?.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only delete lessons from assigned courses.' });
        return;
      }
      await db.run('DELETE FROM lessons WHERE id = ?', [req.params.lessonId]);
      const cnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM lessons WHERE course_id = ?', [
        row.course_id,
      ]);
      await db.run('UPDATE courses SET lesson_count = ? WHERE id = ?', [
        Number(cnt?.cnt ?? 0),
        row.course_id,
      ]);
      res.json({ deleted: req.params.lessonId, courseId: row.course_id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete lesson.' });
    }
  }
);

portalsRouter.patch(
  '/teacher/courses/:courseId/lessons/reorder',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as { lessonIds?: string[] };
      if (!Array.isArray(body.lessonIds) || body.lessonIds.some((id) => typeof id !== 'string') ||
          new Set(body.lessonIds).size !== body.lessonIds.length) {
        res.status(400).json({ error: 'lessonIds must be a unique ordered list.' });
        return;
      }
      const db = getDb();
      const course = await db.get<{ instructor_id: string }>(
        'SELECT instructor_id FROM courses WHERE id = ? AND trashed = 0',
        [req.params.courseId]
      );
      if (!course) { res.status(404).json({ error: 'Course not found.' }); return; }
      if (req.user!.role === 'teacher' && course.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only reorder lessons in assigned courses.' });
        return;
      }
      const existing = await db.all<{ id: string }>(
        'SELECT id FROM lessons WHERE course_id = ?',
        [req.params.courseId]
      );
      const existingIds = new Set(existing.map((row) => String(row.id)));
      if (body.lessonIds.length !== existingIds.size || body.lessonIds.some((id) => !existingIds.has(id))) {
        res.status(400).json({ error: 'The ordered list must contain every lesson in this course exactly once.' });
        return;
      }
      await db.transaction(async (tx) => {
        for (const [index, lessonId] of body.lessonIds!.entries()) {
          await tx.run(
            'UPDATE lessons SET order_index = ? WHERE id = ? AND course_id = ?',
            [index + 1, lessonId, req.params.courseId]
          );
        }
      });
      res.json({ courseId: req.params.courseId, lessonIds: body.lessonIds });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to reorder lessons.' });
    }
  }
);

portalsRouter.patch(
  '/teacher/live-classes/:id/toggle',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ active: number; instructor_id: string; instructor_name: string }>(
        'SELECT active, instructor_id, instructor_name FROM live_classes WHERE id = ?',
        [req.params.id]
      );
      if (!row) {
        res.status(404).json({ error: 'Live class not found.' });
        return;
      }
      // Teacher authorization must use the immutable account ID only.
      // Legacy rows without instructor_id fail closed; display names are not identities.
      const ownsClass = String(row.instructor_id || '') === req.user!.uid;
      if (req.user!.role === 'teacher' && !ownsClass) {
        res.status(403).json({ error: 'Teachers can only manage their own live classes.' });
        return;
      }
      const next = Number(row.active) === 1 ? 0 : 1;
      await db.run('UPDATE live_classes SET active = ? WHERE id = ?', [next, req.params.id]);
      res.json({ id: req.params.id, active: next === 1 });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to toggle live class.' });
    }
  }
);

portalsRouter.post('/live-classes/:id/book', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const liveClassId = req.params.id;
    const result = await db.transaction(async (tx) => {
      const lc = await tx.get<{ id: string; seats_total: number; seats_booked: number }>(
        'SELECT id, seats_total, seats_booked FROM live_classes WHERE id = ? AND active = 1',
        [liveClassId]
      );
      if (!lc) {
        return { kind: 'not_found' as const };
      }
      const existing = await tx.get<{ id: string }>(
        'SELECT id FROM live_class_bookings WHERE live_class_id = ? AND user_id = ?',
        [liveClassId, user.uid]
      );
      if (existing) {
        return { kind: 'already' as const, seatsBooked: Number(lc.seats_booked ?? 0) };
      }
      if (Number(lc.seats_booked ?? 0) >= Number(lc.seats_total ?? 0)) {
        return { kind: 'full' as const };
      }
      const nextSeats = Number(lc.seats_booked ?? 0) + 1;
      await tx.run(
        'INSERT INTO live_class_bookings (id, live_class_id, user_id, booked_at) VALUES (?, ?, ?, ?)',
        [`lcb-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, liveClassId, user.uid, new Date().toISOString()]
      );
      await tx.run('UPDATE live_classes SET seats_booked = ? WHERE id = ?', [nextSeats, liveClassId]);
      return { kind: 'booked' as const, seatsBooked: nextSeats };
    });

    if (result.kind === 'not_found') {
      res.status(404).json({ error: 'Live class session not found.' });
      return;
    }
    if (result.kind === 'full') {
      res.status(409).json({ error: 'No seats remaining in this live session.' });
      return;
    }
    if (result.kind === 'already') {
      res.json({ booked: true, alreadyBooked: true, seatsBooked: result.seatsBooked });
      return;
    }
    res.status(201).json({ booked: true, alreadyBooked: false, seatsBooked: result.seatsBooked });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to reserve live class seat.' });
  }
});

// ==================== BRANCH MANAGER PORTAL ====================

portalsRouter.get(
  '/branch/live-classes',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      if (!isAdmin && !branchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const rows = await db.all<Record<string, unknown>>(
        isAdmin
          ? 'SELECT id, title, instructor_id, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, course_id, batch_id, class_mode FROM live_classes ORDER BY scheduled_iso DESC, id DESC LIMIT 200'
          : 'SELECT id, title, instructor_id, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, course_id, batch_id, class_mode FROM live_classes WHERE branch_id = ? ORDER BY scheduled_iso DESC, id DESC LIMIT 200',
        isAdmin ? [] : [branchId]
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({ liveClasses: rows.map((row) => ({
        ...mapLiveClassRow(row),
        seatsTotal: Number(row.seats_total || 0),
        seatsBooked: Number(row.seats_booked || 0),
        active: Number(row.active || 0) === 1,
      })) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load branch class schedule.' });
    }
  }
);

portalsRouter.get(
  '/branch/live-classes/options',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      if (!isAdmin && !branchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const branches = await db.all<{ id: string; name_bn: string; name_en: string }>(
        isAdmin
          ? 'SELECT id, name_bn, name_en FROM branches WHERE active = 1 ORDER BY sort_order ASC, name_en ASC'
          : 'SELECT id, name_bn, name_en FROM branches WHERE id = ? AND active = 1',
        isAdmin ? [] : [branchId]
      );
      if (!isAdmin && !branches.length) {
        res.status(403).json({ error: 'Your assigned branch is not active.' });
        return;
      }
      const teachers = await db.all<{ uid: string; display_name: string; branch_id: string }>(
        isAdmin
          ? "SELECT uid, display_name, branch_id FROM users WHERE role = 'teacher' AND active = 1 ORDER BY display_name ASC"
          : "SELECT uid, display_name, branch_id FROM users WHERE role = 'teacher' AND active = 1 AND branch_id = ? ORDER BY display_name ASC",
        isAdmin ? [] : [branchId]
      );
      const teacherIds = teachers.map((teacher) => String(teacher.uid));
      const courseBranchScope = isAdmin ? '' : " AND (COALESCE(branch_id, '') = '' OR branch_id = ?)";
      const courses = teacherIds.length
        ? await db.all<{ id: string; title: string; instructor_id: string; branch_id: string }>(
            `SELECT id, title, instructor_id, branch_id FROM courses WHERE trashed = 0 AND instructor_id IN (${teacherIds.map(() => '?').join(', ')})${courseBranchScope} ORDER BY title ASC`,
            isAdmin ? teacherIds : [...teacherIds, branchId]
          )
        : [];
      const courseIds = courses.map((course) => String(course.id));
      const batches = courseIds.length
        ? await db.all<{ id: string; course_id: string; name: string; starts_at: string; ends_at: string }>(
            `SELECT id, course_id, name, starts_at, ends_at FROM course_batches WHERE active = 1 AND course_id IN (${courseIds.map(() => '?').join(', ')}) ORDER BY starts_at ASC`,
            courseIds
          )
        : [];
      const rooms = await db.all<{ id: string; branch_id: string; name: string; capacity: number; location: string }>(
        isAdmin
          ? 'SELECT id, branch_id, name, capacity, location FROM branch_rooms WHERE active = 1 ORDER BY LOWER(name) ASC, id ASC'
          : 'SELECT id, branch_id, name, capacity, location FROM branch_rooms WHERE active = 1 AND branch_id = ? ORDER BY LOWER(name) ASC, id ASC',
        isAdmin ? [] : [branchId]
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        branches: branches.map((item) => ({ id: String(item.id), nameBn: String(item.name_bn || ''), nameEn: String(item.name_en || '') })),
        teachers: teachers.map((teacher) => ({ id: String(teacher.uid), name: String(teacher.display_name || ''), branchId: String(teacher.branch_id || '') })),
        courses: courses.map((course) => ({ id: String(course.id), title: String(course.title || ''), instructorId: String(course.instructor_id || ''), branchId: String(course.branch_id || '') })),
        batches: batches.map((batch) => ({ id: String(batch.id), courseId: String(batch.course_id), name: String(batch.name || ''), startsAt: String(batch.starts_at || ''), endsAt: String(batch.ends_at || '') })),
        rooms: rooms.map((room) => ({ id: String(room.id), branchId: String(room.branch_id), name: String(room.name), capacity: Number(room.capacity || 30), location: String(room.location || '') })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load branch schedule options.' });
    }
  }
);

portalsRouter.post(
  '/branch/live-classes',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      const body = req.body as {
        title?: string; instructorId?: string; track?: string; scheduledAtLabel?: string;
        scheduledIso?: string; durationMinutes?: number; seatsTotal?: number; meetingLink?: string;
        courseId?: string; batchId?: string; classMode?: 'external' | 'p2p' | 'livekit';
      };
      if (!isAdmin && !branchId) { res.status(403).json({ error: 'Your account is not assigned to a branch.' }); return; }
      const branch = isAdmin
        ? (branchId ? await db.get<{ id: string; name_en: string; name_bn: string }>('SELECT id, name_en, name_bn FROM branches WHERE id = ? AND active = 1', [branchId]) : null)
        : await db.get<{ id: string; name_en: string; name_bn: string }>('SELECT id, name_en, name_bn FROM branches WHERE id = ? AND active = 1', [branchId]);
      if (!isAdmin && !branch) { res.status(403).json({ error: 'Your assigned branch is not active.' }); return; }
      const instructorId = String(body.instructorId || (isAdmin ? '' : '')).trim();
      if (!instructorId) { res.status(400).json({ error: 'Select an active teacher for this branch class.' }); return; }
      const teacher = await db.get<{ uid: string; display_name: string; branch_id: string }>(
        "SELECT uid, display_name, branch_id FROM users WHERE uid = ? AND role = 'teacher' AND active = 1",
        [instructorId]
      );
      if (!teacher || (!isAdmin && String(teacher.branch_id || '') !== branchId)) {
        res.status(403).json({ error: 'Select an active teacher assigned to your branch.' });
        return;
      }
      const assignedBranchId = isAdmin ? String(teacher.branch_id || '').trim() : branchId;
      const assignedBranch = await db.get<{ id: string; name_en: string; name_bn: string }>(
        'SELECT id, name_en, name_bn FROM branches WHERE id = ? AND active = 1',
        [assignedBranchId]
      );
      if (!assignedBranch) { res.status(400).json({ error: 'The selected teacher must belong to an active branch.' }); return; }
      const title = String(body.title || '').trim();
      const classMode = body.classMode === 'p2p' || body.classMode === 'livekit' ? body.classMode : 'external';
      const meetingLink = String(body.meetingLink || '').trim();
      const scheduledIso = String(body.scheduledIso || '').trim();
      const durationMinutes = Number(body.durationMinutes ?? 60);
      const scheduledTimestamp = Date.parse(scheduledIso);
      if (title.length < 2 || (classMode === 'external' && !meetingLink) || (meetingLink && !/^https?:\/\//i.test(meetingLink))) {
        res.status(400).json({ error: 'Provide a class title and a valid meeting link for external classes.' }); return;
      }
      if (!Number.isFinite(scheduledTimestamp) || scheduledTimestamp <= Date.now()) {
        res.status(400).json({ error: 'Provide a valid future ISO date and time for the live class.' }); return;
      }
      if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
        res.status(400).json({ error: 'Live class duration must be between 15 and 240 minutes.' }); return;
      }
      const courseId = String(body.courseId || '').trim();
      const batchId = String(body.batchId || '').trim();
      if ((classMode !== 'external' || courseId || batchId) && (!courseId || !batchId)) {
        res.status(400).json({ error: 'Select both an assigned course and active batch for this classroom.' }); return;
      }
      if (courseId && batchId) {
        const courseBranchScope = isAdmin ? '' : " AND (COALESCE(c.branch_id, '') = '' OR c.branch_id = ?)";
        const assignedBatch = await db.get<{ id: string }>(
          `SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.instructor_id = ?${courseBranchScope}`,
          isAdmin ? [batchId, courseId, instructorId] : [batchId, courseId, instructorId, branchId]
        );
        if (!assignedBatch) { res.status(403).json({ error: 'The selected batch must belong to a course assigned to this teacher.' }); return; }
      }
      const id = `lc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      await db.run(
        'INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at, course_id, batch_id, class_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?)',
        [id, title, teacher.display_name, teacher.uid, String(body.track || 'IELTS').trim(), assignedBranch.id, assignedBranch.name_en || assignedBranch.name_bn, String(body.scheduledAtLabel || '').trim(), scheduledIso, durationMinutes, classMode === 'p2p' ? 6 : classMode === 'livekit' ? 99 : Math.max(10, Number(body.seatsTotal ?? 150)), meetingLink, now, courseId || null, batchId || null, classMode]
      );
      const saved = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [id]);
      res.status(201).json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create branch live class.' });
    }
  }
);

portalsRouter.put(
  '/branch/live-classes/:classId',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      const current = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [req.params.classId]);
      if (!current) { res.status(404).json({ error: 'Live class not found.' }); return; }
      if (!isAdmin && (!branchId || String(current.branch_id || '') !== branchId)) {
        res.status(403).json({ error: 'You can only manage live classes assigned to your branch.' }); return;
      }
      const instructorId = String((req.body as { instructorId?: string }).instructorId || current.instructor_id || '').trim();
      const teacher = await db.get<{ uid: string; display_name: string; branch_id: string }>(
        "SELECT uid, display_name, branch_id FROM users WHERE uid = ? AND role = 'teacher' AND active = 1",
        [instructorId]
      );
      const targetBranchId = isAdmin ? String(teacher?.branch_id || '') : branchId;
      if (!teacher || (!isAdmin && String(teacher.branch_id || '') !== branchId) || targetBranchId !== String(current.branch_id || '')) {
        res.status(403).json({ error: 'Select an active teacher assigned to this class branch.' }); return;
      }
      const body = req.body as {
        title?: string; instructorId?: string; track?: string; scheduledAtLabel?: string;
        scheduledIso?: string; durationMinutes?: number; seatsTotal?: number; meetingLink?: string;
        courseId?: string; batchId?: string; classMode?: 'external' | 'p2p' | 'livekit';
      };
      const title = String(body.title ?? current.title ?? '').trim();
      const classMode = body.classMode ?? (String(current.class_mode || 'external') as 'external' | 'p2p' | 'livekit');
      const meetingLink = String(body.meetingLink ?? current.meeting_link ?? '').trim();
      const scheduledIso = String(body.scheduledIso ?? current.scheduled_iso ?? '').trim();
      const durationMinutes = Number(body.durationMinutes ?? current.duration_minutes ?? 60);
      if (body.scheduledIso !== undefined && (!Number.isFinite(Date.parse(scheduledIso)) || Date.parse(scheduledIso) <= Date.now())) {
        res.status(400).json({ error: 'Provide a valid future ISO date and time for the live class.' }); return;
      }
      if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
        res.status(400).json({ error: 'Live class duration must be between 15 and 240 minutes.' }); return;
      }
      if (!['external', 'p2p', 'livekit'].includes(classMode) || title.length < 2 || (classMode === 'external' && !meetingLink) || (meetingLink && !/^https?:\/\//i.test(meetingLink))) {
        res.status(400).json({ error: 'Provide a valid title, classroom type and meeting link.' }); return;
      }
      const courseId = String(body.courseId ?? current.course_id ?? '').trim();
      const batchId = String(body.batchId ?? current.batch_id ?? '').trim();
      if ((classMode !== 'external' || courseId || batchId) && (!courseId || !batchId)) {
        res.status(400).json({ error: 'Select both an assigned course and active batch for this classroom.' }); return;
      }
      if (courseId && batchId) {
        const courseBranchScope = isAdmin ? '' : " AND (COALESCE(c.branch_id, '') = '' OR c.branch_id = ?)";
        const assignedBatch = await db.get<{ id: string }>(
          `SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.instructor_id = ?${courseBranchScope}`,
          isAdmin ? [batchId, courseId, instructorId] : [batchId, courseId, instructorId, branchId]
        );
        if (!assignedBatch) { res.status(403).json({ error: 'The selected batch must belong to a course assigned to this teacher.' }); return; }
      }
      if (Number(current.active || 0) === 1 && classMode !== String(current.class_mode || 'external')) {
        res.status(409).json({ error: 'End the active classroom before changing its classroom type.' }); return;
      }
      const requestedSeats = classMode === 'p2p' ? 6 : classMode === 'livekit' ? 99 : Number(body.seatsTotal ?? current.seats_total ?? 30);
      const seatsTotal = Math.max(Number(current.seats_booked || 0), Math.max(1, requestedSeats));
      await db.run(
        'UPDATE live_classes SET title = ?, instructor_name = ?, instructor_id = ?, track = ?, scheduled_at_label = ?, scheduled_iso = ?, duration_minutes = ?, seats_total = ?, meeting_link = ?, course_id = ?, batch_id = ?, class_mode = ? WHERE id = ? AND branch_id = ?',
        [title, teacher.display_name, teacher.uid, String(body.track ?? current.track ?? '').trim(), String(body.scheduledAtLabel ?? current.scheduled_at_label ?? '').trim(), scheduledIso, durationMinutes, seatsTotal, meetingLink, courseId || null, batchId || null, classMode, req.params.classId, String(current.branch_id || '')]
      );
      const saved = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [req.params.classId]);
      res.json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update branch live class.' });
    }
  }
);

portalsRouter.patch(
  '/branch/live-classes/:classId/toggle',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      const row = await db.get<{ active: number; branch_id: string; seats_booked: number }>(
        'SELECT active, branch_id, seats_booked FROM live_classes WHERE id = ?',
        [req.params.classId]
      );
      if (!row) { res.status(404).json({ error: 'Live class not found.' }); return; }
      if (!isAdmin && (!branchId || String(row.branch_id || '') !== branchId)) {
        res.status(403).json({ error: 'You can only manage live classes assigned to your branch.' }); return;
      }
      const next = Number(row.active) === 1 ? 0 : 1;
      const scheduledIso = String((await db.get<{ scheduled_iso: string }>('SELECT scheduled_iso FROM live_classes WHERE id = ?', [req.params.classId]))?.scheduled_iso || '');
      if (next === 1 && (!Number.isFinite(Date.parse(scheduledIso)) || Date.parse(scheduledIso) <= Date.now())) {
        res.status(409).json({ error: 'A past class cannot be activated. Update its schedule first.' }); return;
      }
      await db.run('UPDATE live_classes SET active = ? WHERE id = ? AND branch_id = ?', [next, req.params.classId, String(row.branch_id || '')]);
      res.json({ id: req.params.classId, active: next === 1 });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to toggle branch live class.' });
    }
  }
);

portalsRouter.delete(
  '/branch/live-classes/:classId',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      const row = await db.get<{ active: number; seats_booked: number; branch_id: string }>(
        'SELECT active, seats_booked, branch_id FROM live_classes WHERE id = ?',
        [req.params.classId]
      );
      if (!row) { res.status(404).json({ error: 'Live class not found.' }); return; }
      if (!isAdmin && (!branchId || String(row.branch_id || '') !== branchId)) {
        res.status(403).json({ error: 'You can only manage live classes assigned to your branch.' }); return;
      }
      if (Number(row.active) === 1 || Number(row.seats_booked) > 0) {
        res.status(409).json({ error: 'Deactivate the class and clear all bookings before deleting it.' }); return;
      }
      const membership = await db.get<{ count: number }>(
        'SELECT COUNT(*) AS count FROM live_classroom_members WHERE live_class_id = ?',
        [req.params.classId]
      );
      if (Number(membership?.count || 0) > 0) {
        res.status(409).json({ error: 'This classroom has participant history and cannot be deleted.' }); return;
      }
      await db.run('DELETE FROM live_classroom_signals WHERE live_class_id = ? AND EXISTS (SELECT 1 FROM live_classes WHERE id = ? AND branch_id = ?)', [req.params.classId, req.params.classId, String(row.branch_id || '')]);
      await db.run('DELETE FROM live_classes WHERE id = ? AND branch_id = ?', [req.params.classId, String(row.branch_id || '')]);
      res.json({ deleted: req.params.classId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete branch live class.' });
    }
  }
);

// Recurring weekly routines are separate from dated live-class sessions.
portalsRouter.get(
  '/branch/class-routines',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const assignedBranchId = String(req.user!.branchId || '').trim();
      const branchId = isAdmin ? String(req.query.branchId || '').trim() : assignedBranchId;
      if (!isAdmin && !branchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const rows = await db.all<Record<string, unknown>>(
        `SELECT r.id, r.branch_id, r.course_id, r.batch_id, r.teacher_id, r.weekday,
                r.start_time, r.end_time, r.mode, r.room, r.active, br.name_en AS branch_name,
                c.title AS course_title, b.name AS batch_name, t.display_name AS teacher_name
         FROM branch_class_routines r
         INNER JOIN courses c ON c.id = r.course_id
         INNER JOIN course_batches b ON b.id = r.batch_id
         INNER JOIN users t ON t.uid = r.teacher_id AND t.role = 'teacher'
         LEFT JOIN branches br ON br.id = r.branch_id
         ${branchId ? 'WHERE r.branch_id = ?' : ''}
         ORDER BY r.weekday ASC, r.start_time ASC, c.title ASC, r.id ASC
         LIMIT 500`,
        branchId ? [branchId] : []
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({ routines: rows.map((row) => ({
        id: String(row.id), branchId: String(row.branch_id), branchName: String(row.branch_name || ''), courseId: String(row.course_id),
        batchId: String(row.batch_id), teacherId: String(row.teacher_id),
        weekday: Number(row.weekday), startTime: String(row.start_time), endTime: String(row.end_time),
        mode: String(row.mode || 'offline'), room: String(row.room || ''),
        active: Number(row.active) === 1, courseTitle: String(row.course_title || ''),
        batchName: String(row.batch_name || ''), teacherName: String(row.teacher_name || ''),
      })) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load weekly class routines.' });
    }
  }
);

portalsRouter.post(
  '/branch/class-routines',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const user = req.user!;
      const isAdmin = user.role === 'admin';
      const body = (req.body || {}) as Record<string, unknown>;
      const branchId = isAdmin ? String(body.branchId || '').trim() : String(user.branchId || '').trim();
      const courseId = String(body.courseId || '').trim();
      const batchId = String(body.batchId || '').trim();
      const teacherId = String(body.teacherId || '').trim();
      const weekday = Number(body.weekday);
      const startTime = String(body.startTime || '').trim();
      const endTime = String(body.endTime || '').trim();
      const mode = String(body.mode || 'offline');
      const room = String(body.room || '').trim().slice(0, 191);
      if (!branchId || !courseId || !batchId || !teacherId ||
          !Number.isInteger(weekday) || weekday < 0 || weekday > 6 ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime ||
          !['online', 'offline', 'hybrid'].includes(mode)) {
        res.status(400).json({ error: 'Provide a branch, course, batch, teacher, weekday, valid time range and class mode.' });
        return;
      }
      const branch = await db.get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [branchId]);
      if (!branch) { res.status(400).json({ error: 'Select an active branch.' }); return; }
      if (!isAdmin && branchId !== String(user.branchId || '')) {
        res.status(403).json({ error: 'You can only manage routines for your assigned branch.' });
        return;
      }
      const teacher = await db.get<{ uid: string }>(
        "SELECT uid FROM users WHERE uid = ? AND role = 'teacher' AND active = 1 AND branch_id = ?",
        [teacherId, branchId]
      );
      if (!teacher) { res.status(403).json({ error: 'Select an active teacher assigned to this branch.' }); return; }
      const course = await db.get<{ id: string }>(
        "SELECT id FROM courses WHERE id = ? AND instructor_id = ? AND trashed = 0 AND (COALESCE(branch_id, '') = '' OR branch_id = ?)",
        [courseId, teacherId, branchId]
      );
      if (!course) { res.status(403).json({ error: 'Select a course assigned to this teacher and branch.' }); return; }
      const batch = await db.get<{ id: string }>(
        'SELECT id FROM course_batches WHERE id = ? AND course_id = ? AND active = 1',
        [batchId, courseId]
      );
      if (!batch) { res.status(400).json({ error: 'Select an active batch from the selected course.' }); return; }
      const conflict = await db.get<{ id: string }>(
        "SELECT id FROM branch_class_routines WHERE branch_id = ? AND weekday = ? AND active = 1 AND start_time < ? AND end_time > ? AND (teacher_id = ? OR batch_id = ? OR (room = ? AND room <> '')) LIMIT 1",
        [branchId, weekday, endTime, startTime, teacherId, batchId, room]
      );
      if (conflict) { res.status(409).json({ error: 'This teacher or batch already has a class during the selected time.' }); return; }
      const id = `routine-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(
          'INSERT INTO branch_class_routines (id, branch_id, course_id, batch_id, teacher_id, weekday, start_time, end_time, mode, room, active, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
          [id, branchId, courseId, batchId, teacherId, weekday, startTime, endTime, mode, room, user.email, now, now]
        );
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'branch_class_routine_created', `Created weekly routine ${id} for branch ${branchId}`, now]
        );
      });
      res.status(201).json({ id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create weekly class routine.' });
    }
  }
);

portalsRouter.put(
  '/branch/class-routines/:routineId',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const user = req.user!;
      const isAdmin = user.role === 'admin';
      const current = await db.get<{ id: string; branch_id: string }>(
        'SELECT id, branch_id FROM branch_class_routines WHERE id = ?',
        [req.params.routineId]
      );
      if (!current) { res.status(404).json({ error: 'Weekly routine not found.' }); return; }
      const branchId = isAdmin ? String((req.body as Record<string, unknown>).branchId || current.branch_id).trim() : String(user.branchId || '').trim();
      if (!branchId || (!isAdmin && String(current.branch_id) !== branchId)) {
        res.status(403).json({ error: 'You can only edit routines for your assigned branch.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const courseId = String(body.courseId || '').trim();
      const batchId = String(body.batchId || '').trim();
      const teacherId = String(body.teacherId || '').trim();
      const weekday = Number(body.weekday);
      const startTime = String(body.startTime || '').trim();
      const endTime = String(body.endTime || '').trim();
      const mode = String(body.mode || 'offline');
      const room = String(body.room || '').trim().slice(0, 191);
      if (!courseId || !batchId || !teacherId ||
          !Number.isInteger(weekday) || weekday < 0 || weekday > 6 ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime ||
          !['online', 'offline', 'hybrid'].includes(mode)) {
        res.status(400).json({ error: 'Provide a course, batch, teacher, weekday, valid time range and class mode.' });
        return;
      }
      const teacher = await db.get<{ uid: string }>(
        "SELECT uid FROM users WHERE uid = ? AND role = 'teacher' AND active = 1 AND branch_id = ?",
        [teacherId, branchId]
      );
      if (!teacher) { res.status(403).json({ error: 'Select an active teacher assigned to this branch.' }); return; }
      const course = await db.get<{ id: string }>(
        "SELECT id FROM courses WHERE id = ? AND instructor_id = ? AND trashed = 0 AND (COALESCE(branch_id, '') = '' OR branch_id = ?)",
        [courseId, teacherId, branchId]
      );
      if (!course) { res.status(403).json({ error: 'Select a course assigned to this teacher and branch.' }); return; }
      const batch = await db.get<{ id: string }>(
        'SELECT id FROM course_batches WHERE id = ? AND course_id = ? AND active = 1',
        [batchId, courseId]
      );
      if (!batch) { res.status(400).json({ error: 'Select an active batch from the selected course.' }); return; }
      const conflict = await db.get<{ id: string }>(
        "SELECT id FROM branch_class_routines WHERE branch_id = ? AND weekday = ? AND active = 1 AND start_time < ? AND end_time > ? AND (teacher_id = ? OR batch_id = ? OR (room = ? AND room <> '')) AND id <> ? LIMIT 1",
        [branchId, weekday, endTime, startTime, teacherId, batchId, room, req.params.routineId]
      );
      if (conflict) { res.status(409).json({ error: 'This teacher or batch already has a class during the selected time.' }); return; }
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(
          'UPDATE branch_class_routines SET branch_id = ?, course_id = ?, batch_id = ?, teacher_id = ?, weekday = ?, start_time = ?, end_time = ?, mode = ?, room = ?, updated_at = ? WHERE id = ? AND branch_id = ?',
          [branchId, courseId, batchId, teacherId, weekday, startTime, endTime, mode, room, now, req.params.routineId, String(current.branch_id)]
        );
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'branch_class_routine_updated', `Updated weekly routine ${req.params.routineId}`, now]
        );
      });
      res.json({ id: req.params.routineId, updated: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update weekly class routine.' });
    }
  }
);

portalsRouter.patch(
  '/branch/class-routines/:routineId/toggle',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const user = req.user!;
      const isAdmin = user.role === 'admin';
      const row = await db.get<{ branch_id: string; active: number; weekday: number; start_time: string; end_time: string; teacher_id: string; batch_id: string; room: string }>(
        'SELECT branch_id, active, weekday, start_time, end_time, teacher_id, batch_id, room FROM branch_class_routines WHERE id = ?',
        [req.params.routineId]
      );
      if (!row) { res.status(404).json({ error: 'Weekly routine not found.' }); return; }
      if (!isAdmin && String(row.branch_id) !== String(user.branchId || '')) {
        res.status(403).json({ error: 'You can only manage routines for your assigned branch.' });
        return;
      }
      const next = Number(row.active) === 1 ? 0 : 1;
      if (next === 1) {
        const conflict = await db.get<{ id: string }>(
          "SELECT id FROM branch_class_routines WHERE branch_id = ? AND weekday = ? AND active = 1 AND start_time < ? AND end_time > ? AND (teacher_id = ? OR batch_id = ? OR (room = ? AND room <> '')) AND id <> ? LIMIT 1",
          [String(row.branch_id), row.weekday, row.end_time, row.start_time, row.teacher_id, row.batch_id, row.room, req.params.routineId]
        );
        if (conflict) { res.status(409).json({ error: 'This teacher or batch already has an active class during the selected time.' }); return; }
      }
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.run('UPDATE branch_class_routines SET active = ?, updated_at = ? WHERE id = ? AND branch_id = ?', [next, now, req.params.routineId, String(row.branch_id)]);
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'branch_class_routine_status_changed', `Changed weekly routine ${req.params.routineId} active state to ${next}`, now]
        );
      });
      res.json({ id: req.params.routineId, active: next === 1 });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to change weekly routine status.' });
    }
  }
);

portalsRouter.delete(
  '/branch/class-routines/:routineId',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const user = req.user!;
      const isAdmin = user.role === 'admin';
      const row = await db.get<{ branch_id: string }>(
        'SELECT branch_id FROM branch_class_routines WHERE id = ?',
        [req.params.routineId]
      );
      if (!row) { res.status(404).json({ error: 'Weekly routine not found.' }); return; }
      if (!isAdmin && String(row.branch_id) !== String(user.branchId || '')) {
        res.status(403).json({ error: 'You can only delete routines for your assigned branch.' });
        return;
      }
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        const removed = await tx.run(
          'DELETE FROM branch_class_routines WHERE id = ? AND branch_id = ?',
          [req.params.routineId, String(row.branch_id)]
        );
        if (removed.changes !== 1) throw Object.assign(new Error('Weekly routine was not found.'), { statusCode: 404 });
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'branch_class_routine_deleted', `Deleted weekly routine ${req.params.routineId}`, now]
        );
      });
      res.json({ deleted: req.params.routineId });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 500);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to delete weekly class routine.' });
    }
  }
);

portalsRouter.get('/branch/resources', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const branchId = user.role === 'admin' ? '' : String(user.branchId || '');
    if (user.role !== 'admin' && !(await resolveBranchResourceScope(db, user))) {
      res.status(403).json({ error: 'An active assigned branch is required.' });
      return;
    }
    const batchWhere = branchId ? "WHERE COALESCE(NULLIF(c.branch_id, ''), t.branch_id) = ?" : '';
    const batchParams = branchId ? [branchId] : [];
    const roomWhere = branchId ? 'WHERE r.branch_id = ?' : '';
    const roomParams = branchId ? [branchId] : [];
    const [batches, rooms, branches] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT cb.id, cb.course_id, cb.name, cb.starts_at, cb.ends_at, cb.active, cb.created_at,
                c.title AS course_title, COALESCE(NULLIF(c.branch_id, ''), t.branch_id) AS branch_id,
                br.name_en AS branch_name,
                (SELECT COUNT(*) FROM enrollments e WHERE e.batch_id = cb.id AND e.status IN ('active', 'completed')) AS enrolled_count
         FROM course_batches cb
         INNER JOIN courses c ON c.id = cb.course_id
         LEFT JOIN users t ON t.uid = c.instructor_id AND t.role = 'teacher'
         LEFT JOIN branches br ON br.id = COALESCE(NULLIF(c.branch_id, ''), t.branch_id)
         ${batchWhere}
         ORDER BY cb.created_at DESC, cb.id DESC LIMIT 500`,
        batchParams
      ),
      db.all<Record<string, unknown>>(
        `SELECT r.id, r.branch_id, r.name, r.capacity, r.location, r.active, r.created_at, b.name_en AS branch_name
         FROM branch_rooms r LEFT JOIN branches b ON b.id = r.branch_id
         ${roomWhere}
         ORDER BY LOWER(r.name) ASC, r.id ASC LIMIT 500`,
        roomParams
      ),
      user.role === 'admin'
        ? db.all<Record<string, unknown>>('SELECT id, name_bn, name_en FROM branches WHERE active = 1 ORDER BY sort_order ASC, name_en ASC')
        : Promise.resolve([] as Record<string, unknown>[]),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      batches: batches.map((row) => ({
        id: String(row.id), courseId: String(row.course_id), courseTitle: String(row.course_title || ''),
        branchId: String(row.branch_id || ''), branchName: String(row.branch_name || ''),
        name: String(row.name), startsAt: String(row.starts_at || ''), endsAt: String(row.ends_at || ''),
        active: Number(row.active ?? 1) === 1, enrolledCount: Number(row.enrolled_count || 0),
      })),
      rooms: rooms.map((row) => ({
        id: String(row.id), branchId: String(row.branch_id), branchName: String(row.branch_name || ''),
        name: String(row.name), capacity: Number(row.capacity || 30), location: String(row.location || ''),
        active: Number(row.active ?? 1) === 1,
      })),
      branches: branches.map((row) => ({ id: String(row.id), nameBn: String(row.name_bn || ''), nameEn: String(row.name_en || '') })),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch resources.' });
  }
});

portalsRouter.post('/branch/batches', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const body = req.body as { branchId?: string; courseId?: string; name?: string; startsAt?: string; endsAt?: string };
    const branchId = await resolveBranchResourceScope(db, user, body.branchId);
    if (!branchId) { res.status(400).json({ error: 'Select an active branch before creating a batch.' }); return; }
    const courseId = String(body.courseId || '').trim();
    const name = String(body.name || '').trim();
    const startsAt = String(body.startsAt || '').trim();
    const endsAt = String(body.endsAt || '').trim();
    if (!courseId || name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Choose a course and enter a batch name between 2 and 80 characters.' });
      return;
    }
    if (startsAt && endsAt && (!Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt)) || Date.parse(startsAt) > Date.parse(endsAt))) {
      res.status(400).json({ error: 'Batch end date must be the same as or later than its start date.' });
      return;
    }
    if (!(await courseBelongsToBranch(db, courseId, branchId))) {
      res.status(403).json({ error: 'The selected course does not belong to this branch.' });
      return;
    }
    const duplicate = await db.get('SELECT id FROM course_batches WHERE course_id = ? AND LOWER(name) = LOWER(?)', [courseId, name]);
    if (duplicate) { res.status(409).json({ error: 'A batch with this name already exists for the selected course.' }); return; }
    const id = `batch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [id, courseId, name, startsAt, endsAt, createdAt]
    );
    res.status(201).json({ batch: { id, branchId, courseId, name, startsAt, endsAt, active: true, enrolledCount: 0 } });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create branch batch.' });
  }
});

portalsRouter.patch('/branch/batches/:batchId', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const body = req.body as { name?: string; startsAt?: string; endsAt?: string; active?: boolean };
    const current = await db.get<Record<string, unknown>>(
      `SELECT cb.*, COALESCE(NULLIF(c.branch_id, ''), t.branch_id) AS branch_id
       FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id
       LEFT JOIN users t ON t.uid = c.instructor_id AND t.role = 'teacher'
       WHERE cb.id = ?`,
      [req.params.batchId]
    );
    if (!current) { res.status(404).json({ error: 'Batch not found.' }); return; }
    if (user.role !== 'admin' && (!(await resolveBranchResourceScope(db, user)) || String(current.branch_id || '') !== String(user.branchId || ''))) {
      res.status(403).json({ error: 'You can only update batches in your active assigned branch.' });
      return;
    }
    const name = body.name === undefined ? String(current.name) : String(body.name).trim();
    const startsAt = body.startsAt === undefined ? String(current.starts_at || '') : String(body.startsAt).trim();
    const endsAt = body.endsAt === undefined ? String(current.ends_at || '') : String(body.endsAt).trim();
    if (name.length < 2 || name.length > 80) { res.status(400).json({ error: 'Batch name must contain 2 to 80 characters.' }); return; }
    if (startsAt && endsAt && (!Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt)) || Date.parse(startsAt) > Date.parse(endsAt))) {
      res.status(400).json({ error: 'Batch end date must be the same as or later than its start date.' });
      return;
    }
    const duplicate = await db.get('SELECT id FROM course_batches WHERE course_id = ? AND LOWER(name) = LOWER(?) AND id <> ?', [String(current.course_id), name, req.params.batchId]);
    if (duplicate) { res.status(409).json({ error: 'A batch with this name already exists for the selected course.' }); return; }
    await db.run(
      'UPDATE course_batches SET name = ?, starts_at = ?, ends_at = ?, active = ? WHERE id = ?',
      [name, startsAt, endsAt, body.active === undefined ? Number(current.active ?? 1) : body.active ? 1 : 0, req.params.batchId]
    );
    res.json({ id: req.params.batchId, name, startsAt, endsAt, active: body.active === undefined ? Number(current.active ?? 1) === 1 : Boolean(body.active) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update branch batch.' });
  }
});

portalsRouter.delete('/branch/batches/:batchId', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const current = await db.get<Record<string, unknown>>(
      `SELECT cb.id, COALESCE(NULLIF(c.branch_id, ''), t.branch_id) AS branch_id
       FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id
       LEFT JOIN users t ON t.uid = c.instructor_id AND t.role = 'teacher'
       WHERE cb.id = ?`,
      [req.params.batchId]
    );
    if (!current) { res.status(404).json({ error: 'Batch not found.' }); return; }
    if (user.role !== 'admin' && (!(await resolveBranchResourceScope(db, user)) || String(current.branch_id || '') !== String(user.branchId || ''))) {
      res.status(403).json({ error: 'You can only delete batches in your active assigned branch.' });
      return;
    }
    const [enrollments, lessons, liveClasses, routines] = await Promise.all([
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM enrollments WHERE batch_id = ?', [req.params.batchId]),
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM lessons WHERE batch_id = ?', [req.params.batchId]),
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM live_classes WHERE batch_id = ?', [req.params.batchId]),
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM branch_class_routines WHERE batch_id = ?', [req.params.batchId]),
    ]);
    const references = {
      enrollments: Number(enrollments?.total || 0), lessons: Number(lessons?.total || 0),
      liveClasses: Number(liveClasses?.total || 0), weeklyRoutines: Number(routines?.total || 0),
    };
    if (Object.values(references).some((count) => count > 0)) {
      res.status(409).json({ error: 'This batch is linked to student or class records. Deactivate it instead of deleting it.', references });
      return;
    }
    await db.run('DELETE FROM course_batches WHERE id = ?', [req.params.batchId]);
    res.json({ deleted: req.params.batchId });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete branch batch.' });
  }
});

portalsRouter.post('/branch/rooms', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const body = req.body as { branchId?: string; name?: string; capacity?: number; location?: string };
    const branchId = await resolveBranchResourceScope(db, user, body.branchId);
    if (!branchId) { res.status(400).json({ error: 'Select an active branch before creating a room.' }); return; }
    const name = String(body.name || '').trim();
    const capacity = Number(body.capacity ?? 30);
    const location = String(body.location || '').trim().slice(0, 191);
    if (name.length < 2 || name.length > 96 || !Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
      res.status(400).json({ error: 'Enter a room name (2–96 characters) and a capacity between 1 and 500.' });
      return;
    }
    const duplicate = await db.get('SELECT id FROM branch_rooms WHERE branch_id = ? AND LOWER(name) = LOWER(?)', [branchId, name]);
    if (duplicate) { res.status(409).json({ error: 'A room with this name already exists in this branch.' }); return; }
    const id = `room-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO branch_rooms (id, branch_id, name, capacity, location, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      [id, branchId, name, capacity, location, now, now]
    );
    res.status(201).json({ room: { id, branchId, name, capacity, location, active: true } });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create branch room.' });
  }
});

portalsRouter.patch('/branch/rooms/:roomId', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const body = req.body as { name?: string; capacity?: number; location?: string; active?: boolean };
    const current = await db.get<Record<string, unknown>>('SELECT * FROM branch_rooms WHERE id = ?', [req.params.roomId]);
    if (!current) { res.status(404).json({ error: 'Room not found.' }); return; }
    if (user.role !== 'admin' && (!(await resolveBranchResourceScope(db, user)) || String(current.branch_id) !== String(user.branchId || ''))) {
      res.status(403).json({ error: 'You can only update rooms in your active assigned branch.' });
      return;
    }
    const name = body.name === undefined ? String(current.name) : String(body.name).trim();
    const capacity = body.capacity === undefined ? Number(current.capacity || 30) : Number(body.capacity);
    const location = body.location === undefined ? String(current.location || '') : String(body.location).trim().slice(0, 191);
    if (name.length < 2 || name.length > 96 || !Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
      res.status(400).json({ error: 'Enter a room name (2–96 characters) and a capacity between 1 and 500.' });
      return;
    }
    const duplicate = await db.get('SELECT id FROM branch_rooms WHERE branch_id = ? AND LOWER(name) = LOWER(?) AND id <> ?', [String(current.branch_id), name, req.params.roomId]);
    if (duplicate) { res.status(409).json({ error: 'A room with this name already exists in this branch.' }); return; }
    const updatedAt = new Date().toISOString();
    await db.transaction(async (tx) => {
      await tx.run(
        'UPDATE branch_rooms SET name = ?, capacity = ?, location = ?, active = ?, updated_at = ? WHERE id = ?',
        [name, capacity, location, body.active === undefined ? Number(current.active ?? 1) : body.active ? 1 : 0, updatedAt, req.params.roomId]
      );
      if (name !== String(current.name)) {
        await tx.run(
          'UPDATE branch_class_routines SET room = ?, updated_at = ? WHERE branch_id = ? AND room = ?',
          [name, updatedAt, String(current.branch_id), String(current.name)]
        );
      }
    });
    res.json({ id: req.params.roomId, branchId: String(current.branch_id), name, capacity, location, active: body.active === undefined ? Number(current.active ?? 1) === 1 : Boolean(body.active) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update branch room.' });
  }
});

portalsRouter.delete('/branch/rooms/:roomId', requireRole('branch_manager', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const user = req.user!;
    const current = await db.get<{ id: string; branch_id: string; name: string }>('SELECT id, branch_id, name FROM branch_rooms WHERE id = ?', [req.params.roomId]);
    if (!current) { res.status(404).json({ error: 'Room not found.' }); return; }
    if (user.role !== 'admin' && (!(await resolveBranchResourceScope(db, user)) || String(current.branch_id) !== String(user.branchId || ''))) {
      res.status(403).json({ error: 'You can only delete rooms in your active assigned branch.' });
      return;
    }
    const routines = await db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM branch_class_routines WHERE branch_id = ? AND room = ?',
      [current.branch_id, current.name]
    );
    if (Number(routines?.total || 0) > 0) {
      res.status(409).json({ error: 'This room is used by a weekly class routine. Change the routine room or deactivate the room before deleting it.' });
      return;
    }
    await db.run('DELETE FROM branch_rooms WHERE id = ?', [req.params.roomId]);
    res.json({ deleted: req.params.roomId });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete branch room.' });
  }
});

portalsRouter.get(
  '/branch/overview',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const branchId = String(req.user!.branchId || '').trim();
      if (!isAdmin && !branchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const requestedToday = String(req.query.today || '');
      const dhakaParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date());
      const dhakaValues = Object.fromEntries(dhakaParts.map((part) => [part.type, part.value]));
      const defaultToday = `${dhakaValues.year}-${dhakaValues.month}-${dhakaValues.day}`;
      const today = requestedToday || defaultToday;
      const parsedToday = new Date(today + 'T00:00:00.000Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || Number.isNaN(parsedToday.getTime()) || parsedToday.toISOString().slice(0, 10) !== today) {
        res.status(400).json({ error: 'A valid Bangladesh-local date (YYYY-MM-DD) is required.' });
        return;
      }
      const [todayYear, todayMonth, todayDay] = today.split('-').map(Number);
      const monthStartIso = new Date(Date.UTC(todayYear, todayMonth - 1, 1, -6)).toISOString();
      const nextMonthStartIso = new Date(Date.UTC(todayYear, todayMonth, 1, -6)).toISOString();
      const todayStartIso = new Date(`${today}T00:00:00+06:00`).toISOString();
      const tomorrowStartIso = new Date(new Date(todayStartIso).getTime() + 24 * 60 * 60 * 1000).toISOString();
      const admissionsSummaryRows = await db.all<Record<string, unknown>>(
        isAdmin
          ? `SELECT branch_id,
              SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) AS month_count,
              SUM(CASE WHEN LOWER(status) IN ('pending', 'submitted', 'unverified', 'due') THEN 1 ELSE 0 END) AS pending_count,
              SUM(CASE WHEN created_at >= ? AND created_at < ? AND LOWER(status) IN ('paid', 'verified', 'success', 'completed', 'approved') THEN amount_bdt ELSE 0 END) AS today_collection
             FROM payment_transactions WHERE gateway = 'Branch Cash' OR branch_id != '' GROUP BY branch_id`
          : `SELECT branch_id,
              SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) AS month_count,
              SUM(CASE WHEN LOWER(status) IN ('pending', 'submitted', 'unverified', 'due') THEN 1 ELSE 0 END) AS pending_count,
              SUM(CASE WHEN created_at >= ? AND created_at < ? AND LOWER(status) IN ('paid', 'verified', 'success', 'completed', 'approved') THEN amount_bdt ELSE 0 END) AS today_collection
             FROM payment_transactions WHERE branch_id = ? GROUP BY branch_id`,
        isAdmin
          ? [monthStartIso, nextMonthStartIso, todayStartIso, tomorrowStartIso]
          : [monthStartIso, nextMonthStartIso, todayStartIso, tomorrowStartIso, branchId]
      );
      const admissionsSummaryByBranch = admissionsSummaryRows.map((row) => ({
        branchId: String(row.branch_id || ''),
        monthAdmissionsCount: Number(row.month_count || 0),
        pendingAdmissionsCount: Number(row.pending_count || 0),
        todayCollectionBdt: Number(row.today_collection || 0),
      }));
      const attendanceSummaryRows = await db.all<Record<string, unknown>>(
        isAdmin
          ? `SELECT branch_id, COUNT(*) AS total,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
              SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
              SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
              SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused
             FROM attendance_records WHERE DATE(session_date) = ? GROUP BY branch_id`
          : `SELECT branch_id, COUNT(*) AS total,
              SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
              SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
              SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
              SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused
             FROM attendance_records WHERE DATE(session_date) = ? AND branch_id = ? GROUP BY branch_id`,
        isAdmin ? [today] : [today, branchId]
      );
      const attendanceSummaryByBranch = attendanceSummaryRows.map((row) => ({
        branchId: String(row.branch_id || ''),
        total: Number(row.total || 0),
        present: Number(row.present || 0),
        late: Number(row.late || 0),
        absent: Number(row.absent || 0),
        excused: Number(row.excused || 0),
      }));
      const attendance = isAdmin
        ? await db.all<Record<string, unknown>>(
            'SELECT * FROM attendance_records ORDER BY created_at DESC LIMIT 200'
          )
        : await db.all<Record<string, unknown>>(
            'SELECT * FROM attendance_records WHERE branch_id = ? ORDER BY created_at DESC LIMIT 200',
            [branchId]
          );
      const branchPayments = isAdmin
        ? await db.all<Record<string, unknown>>(
            "SELECT * FROM payment_transactions WHERE gateway = 'Branch Cash' OR branch_id != '' ORDER BY created_at DESC LIMIT 100"
          )
        : await db.all<Record<string, unknown>>(
            "SELECT * FROM payment_transactions WHERE branch_id = ? ORDER BY created_at DESC LIMIT 100",
            [branchId]
          );
      const settings = await getSiteSettings(db);
      const liveClassRows = await db.all<Record<string, unknown>>(
        isAdmin
          ? 'SELECT id, title, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, course_id, batch_id, class_mode FROM live_classes WHERE active = 1 AND scheduled_iso >= ? ORDER BY scheduled_iso ASC, id ASC LIMIT 30'
          : 'SELECT id, title, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, course_id, batch_id, class_mode FROM live_classes WHERE active = 1 AND scheduled_iso >= ? AND branch_id = ? ORDER BY scheduled_iso ASC, id ASC LIMIT 30',
        isAdmin ? [new Date().toISOString()] : [new Date().toISOString(), branchId]
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        branches: settings.campuses || [],
        notices: settings.notices || [],
        liveClasses: liveClassRows.map((row) => ({
          id: String(row.id), title: String(row.title || ''), branchId: String(row.branch_id || ''),
          instructorName: String(row.instructor_name || ''), track: String(row.track || ''),
          branchName: String(row.branch_name || ''), scheduledAtLabel: String(row.scheduled_at_label || ''),
          scheduledIso: String(row.scheduled_iso || ''), durationMinutes: Number(row.duration_minutes || 0),
          courseId: String(row.course_id || ''), batchId: String(row.batch_id || ''),
          classMode: String(row.class_mode || 'external'),
        })),
        attendanceSummaryByBranch,
        admissionsSummaryByBranch,
        attendance: attendance.map((a) => ({
          id: String(a.id),
          studentId: String(a.student_id || ''),
          studentName: String(a.student_name),
          studentEmail: String(a.student_email || ''),
          branchId: String(a.branch_id || ''),
          branchName: String(a.branch_name || ''),
          courseTitle: String(a.course_title),
          sessionDate: String(a.session_date),
          mode: String(a.mode),
          status: String(a.status),
          recordedBy: String(a.recorded_by),
          createdAt: String(a.created_at),
        })),
        admissions: branchPayments.map((t) => ({
          id: String(t.id),
          branchId: String(t.branch_id || ''),
          txId: String(t.tx_id),
          studentName: String(t.student_name),
          studentEmail: String(t.student_email),
          courseTitle: String(t.course_title),
          amountBdt: Number(t.amount_bdt),
          status: String(t.status),
          gateway: String(t.gateway),
          createdAt: String(t.created_at),
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load branch portal.' });
    }
  }
);

portalsRouter.get(
  '/branch/attendance/options',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      const role = user.role;
      const branchId = String(user.branchId || '').trim();
      if (role === 'branch_manager' && !branchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const requestedPage = Number(req.query.page || 1);
      const requestedLimit = Number(req.query.limit || 100);
      const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(100000, requestedPage)) : 1;
      const limit = Number.isSafeInteger(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 100;
      const offset = (page - 1) * limit;
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
      const searchClause = search
        ? " AND (LOWER(u.display_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR COALESCE(u.phone, '') LIKE ?)"
        : '';
      const searchParams = search ? ['%' + search + '%', '%' + search + '%', '%' + search + '%'] : [];
      const scopeClause = role === 'teacher'
        ? 'c.instructor_id = ?'
        : role === 'branch_manager'
          ? "(u.branch_id = ? AND (c.branch_id = ? OR COALESCE(c.branch_id, '') = ''))"
          : '1 = 1';
      const scopeParams = role === 'teacher' ? [user.uid] : role === 'branch_manager' ? [branchId, branchId] : [];
      const [students, count] = await Promise.all([
        db.all<{ uid: string; email: string; display_name: string; phone: string; branch_id: string }>(
          `SELECT DISTINCT u.uid, u.email, u.display_name, COALESCE(u.phone, '') AS phone, COALESCE(u.branch_id, '') AS branch_id
           FROM users u
           INNER JOIN enrollments e ON e.user_id = u.uid AND e.status IN ('active', 'completed')
           INNER JOIN courses c ON c.id = e.course_id AND c.trashed = 0
           WHERE u.role = 'student' AND u.active = 1 AND ${scopeClause}${searchClause}
           ORDER BY u.display_name ASC, u.email ASC
           LIMIT ? OFFSET ?`,
          [...scopeParams, ...searchParams, limit, offset]
        ),
        db.get<{ total: number | string }>(
          `SELECT COUNT(DISTINCT u.uid) AS total
           FROM users u
           INNER JOIN enrollments e ON e.user_id = u.uid AND e.status IN ('active', 'completed')
           INNER JOIN courses c ON c.id = e.course_id AND c.trashed = 0
           WHERE u.role = 'student' AND u.active = 1 AND ${scopeClause}${searchClause}`,
          [...scopeParams, ...searchParams]
        ),
      ]);
      const studentIds = students.map((student) => String(student.uid));
      const enrollmentRows = studentIds.length
        ? await db.all<{ user_id: string; course_id: string; title: string }>(
            `SELECT e.user_id, c.id AS course_id, c.title
             FROM enrollments e
             INNER JOIN users u ON u.uid = e.user_id
             INNER JOIN courses c ON c.id = e.course_id
             WHERE e.user_id IN (${studentIds.map(() => '?').join(', ')})
               AND e.status IN ('active', 'completed') AND c.trashed = 0 AND ${scopeClause}
             ORDER BY c.title ASC`,
            [...studentIds, ...scopeParams]
          )
        : [];
      const coursesByStudent = new Map<string, Array<{ id: string; title: string }>>();
      for (const row of enrollmentRows) {
        const key = String(row.user_id);
        const courses = coursesByStudent.get(key) || [];
        if (!courses.some((course) => course.id === String(row.course_id))) {
          courses.push({ id: String(row.course_id), title: String(row.title) });
        }
        coursesByStudent.set(key, courses);
      }
      const total = Number(count?.total || 0);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        students: students.map((student) => ({
          uid: String(student.uid),
          email: String(student.email),
          displayName: String(student.display_name || ''),
          phone: String(student.phone || ''),
          branchId: String(student.branch_id || ''),
          courses: coursesByStudent.get(String(student.uid)) || [],
        })),
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: page < Math.ceil(total / limit),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load attendance roster options.' });
    }
  }
);

portalsRouter.get(
  '/branch/attendance',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const requestedPage = Number(req.query.page || 1);
      const requestedLimit = Number(req.query.limit || 25);
      const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(100000, requestedPage)) : 1;
      const limit = Number.isSafeInteger(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 25;
      const offset = (page - 1) * limit;
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
      const status = typeof req.query.status === 'string' ? req.query.status : 'all';
      const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
      const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : '';
      const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '';
      const isDate = (value: string) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(value + 'T00:00:00.000Z').getTime()) && new Date(value + 'T00:00:00.000Z').toISOString().slice(0, 10) === value);
      if (!['all', 'present', 'late', 'absent', 'excused'].includes(status) || !['all', 'online', 'offline', 'hybrid'].includes(mode) || !isDate(fromDate) || !isDate(toDate) || (fromDate && toDate && fromDate > toDate)) {
        res.status(400).json({ error: 'Attendance filters contain an invalid status, mode or date range.' });
        return;
      }
      const conditions = ['1 = 1'];
      const params: Array<string | number> = [];
      if (user.role === 'teacher') {
        conditions.push("(ar.course_id IN (SELECT id FROM courses WHERE instructor_id = ?) OR (COALESCE(ar.course_id, '') = '' AND ar.course_title IN (SELECT title FROM courses WHERE instructor_id = ?)))");
        params.push(user.uid, user.uid);
      } else if (user.role === 'branch_manager') {
        const branchId = String(user.branchId || '').trim();
        if (!branchId) { res.status(403).json({ error: 'Your account is not assigned to a branch.' }); return; }
        conditions.push('ar.branch_id = ?');
        params.push(branchId);
      } else if (typeof req.query.branchId === 'string' && req.query.branchId.trim()) {
        conditions.push('ar.branch_id = ?');
        params.push(req.query.branchId.trim());
      }
      if (status !== 'all') { conditions.push('ar.status = ?'); params.push(status); }
      if (mode !== 'all') { conditions.push('ar.mode = ?'); params.push(mode); }
      if (fromDate) { conditions.push('ar.session_date >= ?'); params.push(fromDate); }
      if (toDate) { conditions.push('ar.session_date <= ?'); params.push(toDate); }
      if (search) {
        conditions.push("(LOWER(ar.student_name) LIKE LOWER(?) OR LOWER(ar.student_email) LIKE LOWER(?) OR LOWER(ar.course_title) LIKE LOWER(?) OR LOWER(ar.branch_name) LIKE LOWER(?))");
        const pattern = '%' + search + '%';
        params.push(pattern, pattern, pattern, pattern);
      }
      const where = conditions.join(' AND ');
      const db = getDb();
      const [rows, count] = await Promise.all([
        db.all<Record<string, unknown>>(
          `SELECT ar.id, ar.student_id, ar.student_name, ar.student_email, ar.branch_id, ar.branch_name, ar.course_id, ar.course_title, ar.session_date, ar.mode, ar.status, ar.teacher_id, ar.teacher_name, ar.notes, ar.recorded_by, ar.created_at
           FROM attendance_records ar WHERE ${where}
           ORDER BY ar.session_date DESC, ar.created_at DESC, ar.id DESC LIMIT ? OFFSET ?`,
          [...params, limit, offset]
        ),
        db.get<{ total: number | string }>(`SELECT COUNT(*) AS total FROM attendance_records ar WHERE ${where}`, params),
      ]);
      const total = Number(count?.total || 0);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        attendance: rows.map((row) => ({
          id: String(row.id), studentId: String(row.student_id || ''), studentName: String(row.student_name || ''),
          studentEmail: String(row.student_email || ''), branchId: String(row.branch_id || ''),
          branchName: String(row.branch_name || ''), courseId: String(row.course_id || ''),
          courseTitle: String(row.course_title || ''), sessionDate: String(row.session_date || ''),
          mode: String(row.mode || 'offline'), status: String(row.status || 'present'),
          teacherId: String(row.teacher_id || ''), teacherName: String(row.teacher_name || ''), notes: String(row.notes || ''),
          recordedBy: String(row.recorded_by || ''), createdAt: String(row.created_at || ''),
        })),
        page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), hasMore: page < Math.ceil(total / limit),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load attendance records.' });
    }
  }
);

portalsRouter.patch(
  '/branch/attendance/:attendanceId',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as { sessionDate?: string; mode?: 'online' | 'offline' | 'hybrid'; status?: 'present' | 'late' | 'absent' | 'excused'; teacherId?: string; notes?: string };
      const sessionDate = String(body.sessionDate || '');
      const parsedDate = new Date(sessionDate + 'T00:00:00.000Z');
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(sessionDate) && !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === sessionDate;
      if (!validDate || !['online', 'offline', 'hybrid'].includes(String(body.mode)) || !['present', 'late', 'absent', 'excused'].includes(String(body.status))) {
        res.status(400).json({ error: 'Valid session date, mode and attendance status are required.' });
        return;
      }
      const user = req.user!;
      const db = getDb();
      let scopeClause = '1 = 1';
      const scopeParams: string[] = [];
      if (user.role === 'teacher') {
        scopeClause = "(ar.course_id IN (SELECT id FROM courses WHERE instructor_id = ?) OR (COALESCE(ar.course_id, '') = '' AND ar.course_title IN (SELECT title FROM courses WHERE instructor_id = ?)))";
        scopeParams.push(user.uid, user.uid);
      } else if (user.role === 'branch_manager') {
        const branchId = String(user.branchId || '').trim();
        if (!branchId) { res.status(403).json({ error: 'Your account is not assigned to a branch.' }); return; }
        scopeClause = 'ar.branch_id = ?';
        scopeParams.push(branchId);
      }
      const existing = await db.get<{ id: string; student_id: string | null; course_id: string | null; course_title: string; teacher_id: string | null; teacher_name: string | null; notes: string | null }>(
        `SELECT ar.id, ar.student_id, ar.course_id, ar.course_title, ar.teacher_id, ar.teacher_name, ar.notes FROM attendance_records ar WHERE ar.id = ? AND ${scopeClause}`,
        [req.params.attendanceId, ...scopeParams]
      );
      if (!existing) { res.status(404).json({ error: 'Attendance record not found in your assigned scope.' }); return; }
      const teacherId = typeof body.teacherId === 'string' ? body.teacherId.trim() : String(existing.teacher_id || '');
      if (teacherId.length > 96) { res.status(400).json({ error: 'Invalid teacher selection.' }); return; }
      const teacherChanged = teacherId !== String(existing.teacher_id || '');
      const teacher = teacherId && teacherChanged ? await db.get<{ uid: string; display_name: string; active: number; branch_id: string }>("SELECT uid, display_name, active, COALESCE(branch_id, '') AS branch_id FROM users WHERE uid = ? AND role = 'teacher' LIMIT 1", [teacherId]) : undefined;
      if (teacherChanged && teacherId && (!teacher || Number(teacher.active) !== 1)) { res.status(400).json({ error: 'Select an active teacher.' }); return; }
      if (user.role === 'branch_manager' && teacherChanged && teacherId && String(teacher?.branch_id || '') !== String(user.branchId || '')) { res.status(403).json({ error: 'You can only assign teachers from your branch.' }); return; }
      if (user.role === 'teacher' && teacherChanged && teacherId !== user.uid) { res.status(403).json({ error: 'Teachers cannot assign attendance to another teacher.' }); return; }
      const teacherName = teacherChanged ? (teacher?.display_name || '') : String(existing.teacher_name || '');
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : String(existing.notes || '');
      const resolvedCourse = existing.course_id
        ? null
        : await db.get<{ id: string }>('SELECT id FROM courses WHERE title = ? ORDER BY created_at DESC LIMIT 1', [existing.course_title]);
      const courseKey = String(existing.course_id || resolvedCourse?.id || existing.course_title || '').trim();
      const studentId = String(existing.student_id || '').trim();
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        if (studentId && courseKey) {
          const conflict = await tx.get<{ record_id: string }>(
            'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ? AND record_id <> ? LIMIT 1',
            [studentId, courseKey, sessionDate, body.mode!, req.params.attendanceId]
          );
          if (conflict) throw new Error('ATTENDANCE_DEDUP_CONFLICT');
          await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
          try {
            await tx.run(
              'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
              [studentId, courseKey, sessionDate, body.mode!, req.params.attendanceId]
            );
          } catch (insertError) {
            const raced = await tx.get<{ record_id: string }>(
              'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ? LIMIT 1',
              [studentId, courseKey, sessionDate, body.mode!]
            );
            if (raced && raced.record_id !== req.params.attendanceId) throw new Error('ATTENDANCE_DEDUP_CONFLICT');
            throw insertError;
          }
        } else {
          await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
        }
        await tx.run('UPDATE attendance_records SET session_date = ?, mode = ?, status = ?, teacher_id = ?, teacher_name = ?, notes = ? WHERE id = ?', [sessionDate, body.mode, body.status, teacherId || null, teacherName, notes, req.params.attendanceId]);
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'attendance_record_corrected', `Corrected attendance ${req.params.attendanceId}: ${sessionDate} / ${body.mode} / ${body.status}`, now]
        );
      });
      res.json({ id: req.params.attendanceId, sessionDate, mode: body.mode, status: body.status });
    } catch (error) {
      if (error instanceof Error && error.message === 'ATTENDANCE_DEDUP_CONFLICT') {
        res.status(409).json({ error: 'Another attendance record already exists for this student, course, date and mode. Choose a different session date or mode.' });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update attendance.' });
    }
  }
);

portalsRouter.delete(
  '/branch/attendance/:attendanceId',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      let scopeClause = '1 = 1';
      const scopeParams: string[] = [];
      if (user.role === 'teacher') {
        scopeClause = "(ar.course_id IN (SELECT id FROM courses WHERE instructor_id = ?) OR (COALESCE(ar.course_id, '') = '' AND ar.course_title IN (SELECT title FROM courses WHERE instructor_id = ?)))";
        scopeParams.push(user.uid, user.uid);
      } else if (user.role === 'branch_manager') {
        const branchId = String(user.branchId || '').trim();
        if (!branchId) { res.status(403).json({ error: 'Your account is not assigned to a branch.' }); return; }
        scopeClause = 'ar.branch_id = ?';
        scopeParams.push(branchId);
      }
      const existing = await db.get<{ id: string; student_name: string; course_title: string }>(
        `SELECT ar.id, ar.student_name, ar.course_title FROM attendance_records ar WHERE ar.id = ? AND ${scopeClause}`,
        [req.params.attendanceId, ...scopeParams]
      );
      if (!existing) { res.status(404).json({ error: 'Attendance record not found in your assigned scope.' }); return; }
      const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
        await tx.run('DELETE FROM attendance_records WHERE id = ?', [req.params.attendanceId]);
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, user.email, user.role, 'attendance_record_deleted', `Deleted attendance ${req.params.attendanceId}: ${existing.student_name} / ${existing.course_title}`, now]
        );
      });
      res.json({ deleted: true, id: req.params.attendanceId });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete attendance.' });
    }
  }
);

portalsRouter.post(
  '/branch/attendance',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const studentEmail = typeof body.studentEmail === 'string' ? body.studentEmail.trim().toLowerCase() : '';
      const courseTitle = typeof body.courseTitle === 'string' ? body.courseTitle.trim() : '';
      const sessionDate = body.sessionDate === undefined || body.sessionDate === null || body.sessionDate === ''
        ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())
        : typeof body.sessionDate === 'string' ? body.sessionDate.trim() : '';
      const mode = body.mode as 'online' | 'offline' | 'hybrid';
      const status = body.status as 'present' | 'late' | 'absent' | 'excused';
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
      const requestedTeacherId = typeof body.teacherId === 'string' ? body.teacherId.trim() : '';
      const parsedDate = new Date(sessionDate + 'T00:00:00.000Z');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail) || studentEmail.length > 191 ||
          courseTitle.length < 1 || courseTitle.length > 191 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== sessionDate ||
          !['online', 'offline', 'hybrid'].includes(String(mode)) || !['present', 'late', 'absent', 'excused'].includes(String(status))) {
        res.status(400).json({ error: 'Provide a valid student email, course, date, mode and attendance status.' });
        return;
      }

      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const student = await db.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
        "SELECT uid, email, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND (? = 1 OR active = 1) LIMIT 1",
        [studentEmail, isAdmin ? 1 : 0]
      );
      if (!student) {
        res.status(404).json({ error: isAdmin ? 'No registered student account was found for that email.' : 'No active registered student was found for that email.' });
        return;
      }
      const assignedBranchId = String(req.user!.branchId || '').trim();
      if (!isAdmin && !assignedBranchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      if (!isAdmin && String(student.branch_id || '') !== assignedBranchId) {
        res.status(403).json({ error: 'You can only record attendance for students in your assigned branch.' });
        return;
      }

      const branchId = isAdmin ? String(student.branch_id || '').trim() : assignedBranchId;
      const branch = branchId
        ? await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [branchId])
        : undefined;
      const branchName = branch?.name_en || (isAdmin ? (typeof body.branchName === 'string' ? body.branchName.trim().slice(0, 100) : 'Unassigned') : branchId);

      const course = await db.get<{ id: string; title: string; instructor_id: string; branch_id: string }>(
        'SELECT id, title, instructor_id, branch_id FROM courses WHERE LOWER(title) = LOWER(?) AND trashed = 0 LIMIT 1',
        [courseTitle]
      );
      if (!course) {
        res.status(404).json({ error: 'Select an existing course from the course catalog.' });
        return;
      }
      const enrollment = await db.get<{ id: string }>(
        "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed') LIMIT 1",
        [student.uid, course.id]
      );
      if (!enrollment && !isAdmin) {
        res.status(403).json({ error: 'The student does not have an active enrollment in this course. Ask an Admin to review this attendance exception.' });
        return;
      }
      const adminEnrollmentOverride = isAdmin && !enrollment;
      const teacherId = requestedTeacherId || String(course.instructor_id || '');
      if (teacherId.length > 96) { res.status(400).json({ error: 'Invalid teacher selection.' }); return; }
      const teacher = teacherId ? await db.get<{ uid: string; display_name: string; active: number; branch_id: string }>("SELECT uid, display_name, active, COALESCE(branch_id, '') AS branch_id FROM users WHERE uid = ? AND role = 'teacher' LIMIT 1", [teacherId]) : undefined;
      if (teacherId && (!teacher || Number(teacher.active) !== 1)) { res.status(400).json({ error: 'Select an active teacher.' }); return; }
      if (req.user!.role === 'branch_manager' && teacherId && String(teacher?.branch_id || '') !== assignedBranchId) { res.status(403).json({ error: 'You can only assign teachers from your branch.' }); return; }
      if (req.user!.role === 'teacher' && (String(course.instructor_id || '') !== req.user!.uid || teacherId !== req.user!.uid)) {
        res.status(403).json({ error: 'Teachers can only record attendance for their assigned courses.' });
        return;
      }
      if (req.user!.role === 'branch_manager' && course.branch_id && course.branch_id !== assignedBranchId) {
        res.status(403).json({ error: 'You can only record attendance for courses assigned to your branch.' });
        return;
      }

      const courseKey = course.id;
      const now = new Date().toISOString();
      const recordId = 'att-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');

      const saved = await db.transaction(async (tx) => {
        const existingKey = await tx.get<{ record_id: string }>(
          'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
          [student.uid, courseKey, sessionDate, mode]
        );
        if (existingKey) {
          await tx.run(
            'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ?, teacher_id = ?, teacher_name = ?, notes = ? WHERE id = ?',
            [student.display_name, student.email, branchId, branchName, courseKey, course.title, status, req.user!.email, now, teacherId || null, teacher?.display_name || '', notes, existingKey.record_id]
          );
          return { id: existingKey.record_id, updated: true };
        }

        const legacy = await tx.get<{ id: string }>(
          'SELECT id FROM attendance_records WHERE student_id = ? AND course_title = ? AND session_date = ? AND mode = ? ORDER BY created_at DESC LIMIT 1',
          [student.uid, course.title, sessionDate, mode]
        );
        const id = legacy?.id || recordId;
        if (legacy) {
          await tx.run(
            'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ?, teacher_id = ?, teacher_name = ?, notes = ? WHERE id = ?',
            [student.display_name, student.email, branchId, branchName, courseKey, course?.title || courseTitle, status, req.user!.email, now, teacherId || null, teacher?.display_name || '', notes, id]
          );
        } else {
          await tx.run(
            'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at, teacher_id, teacher_name, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [id, student.uid, student.display_name, student.email, branchId, branchName, courseKey, course?.title || courseTitle, sessionDate, mode, status, req.user!.email, now, teacherId || null, teacher?.display_name || '', notes]
          );
        }
        try {
          await tx.run(
            'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
            [student.uid, courseKey, sessionDate, mode, id]
          );
        } catch (error) {
          const raced = await tx.get<{ record_id: string }>(
            'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
            [student.uid, courseKey, sessionDate, mode]
          );
          if (!raced) throw error;
          await tx.run(
            'UPDATE attendance_records SET status = ?, recorded_by = ?, created_at = ?, teacher_id = ?, teacher_name = ?, notes = ? WHERE id = ?',
            [status, req.user!.email, now, teacherId || null, teacher?.display_name || '', notes, raced.record_id]
          );
          return { id: raced.record_id, updated: true };
        }
        return { id, updated: Boolean(legacy) };
      });

      if (adminEnrollmentOverride) {
        try {
          await db.run(
            'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [
              `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              req.user!.email,
              'admin',
              'attendance_enrollment_override',
              `Recorded attendance without an enrollment row for ${student.email} in ${course.title} (${sessionDate}); no enrollment was created.`,
              now,
            ]
          );
        } catch (auditError) {
          console.error('[attendance] Failed to record Admin enrollment-override audit event:', auditError);
        }
      }

      res.status(200).json({ id: saved.id, recorded: true, updated: saved.updated, status, sessionDate });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record attendance.' });
    }
  }
);

portalsRouter.post(
  '/branch/notices',
  requireRole('branch_manager', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        branchName?: string;
        titleBn?: string;
        titleEn?: string;
        bodyBn?: string;
        bodyEn?: string;
      };
      if (!body.titleEn && !body.titleBn) {
        res.status(400).json({ error: 'Notice title is required.' });
        return;
      }
      const db = getDb();
      const isAdmin = req.user!.role === 'admin';
      const assignedBranchId = String(req.user!.branchId || '').trim();
      if (!isAdmin && !assignedBranchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }
      const assignedBranch = !isAdmin
        ? await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [assignedBranchId])
        : undefined;
      if (!isAdmin && !assignedBranch) {
        res.status(403).json({ error: 'Your assigned branch could not be verified.' });
        return;
      }
      const settings = await getSiteSettings(db);
      const notice = {
        id: `nt-${Date.now()}`,
        branchName: isAdmin ? (body.branchName || 'General').trim() : assignedBranch!.name_en,
        titleBn: (body.titleBn || body.titleEn || '').trim(),
        titleEn: (body.titleEn || body.titleBn || '').trim(),
        bodyBn: (body.bodyBn || body.bodyEn || '').trim(),
        bodyEn: (body.bodyEn || body.bodyBn || '').trim(),
        dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        active: true,
      };
      const updatedSettings: SiteSettings = {
        ...settings,
        notices: [notice, ...(settings.notices || [])],
      };
      await db.run(
        "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
        [JSON.stringify(updatedSettings), new Date().toISOString()]
      );
      res.status(201).json({ notice });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to publish branch notice.' });
    }
  }
);

// ==================== GUARDIAN PORTAL ====================
portalsRouter.get(
  '/guardian/overview',
  requireRole('guardian', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      const isAdmin = user.role === 'admin';
      const rows = isAdmin
        ? await db.all<Record<string, unknown>>('SELECT * FROM guardian_reports ORDER BY created_at DESC')
        : await db.all<Record<string, unknown>>(
            'SELECT * FROM guardian_reports WHERE guardian_id = ? OR LOWER(guardian_email) = ? ORDER BY created_at DESC',
            [user.uid, user.email.toLowerCase()]
          );

      const reports = await Promise.all(rows.map(async (r) => {
        const studentId = String(r.student_id || '');
        let attendancePercent = Number(r.attendance_percent ?? 0);
        let examAverage = Number(r.exam_average ?? 0);
        if (studentId) {
          const attendance = await db.get<{ total: number; attended: number }>(
            "SELECT COUNT(*) AS total, SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended FROM attendance_records WHERE student_id = ?",
            [studentId]
          );
          const attempts = await db.get<{ average: number | null }>(
            'SELECT AVG(score_percent) AS average FROM exam_attempts WHERE user_id = ?',
            [studentId]
          );
          const total = Number(attendance?.total ?? 0);
          attendancePercent = total > 0 ? Math.round((Number(attendance?.attended ?? 0) / total) * 100) : 0;
          examAverage = Math.round(Number(attempts?.average ?? 0));
        }
        return {
          id: String(r.id),
          guardianId: String(r.guardian_id || ''),
          guardianEmail: String(r.guardian_email),
          studentId,
          studentName: String(r.student_name),
          branchName: String(r.branch_name || ''),
          reportPeriod: String(r.report_period),
          attendancePercent,
          examAverage,
          summaryNote: String(r.summary_note || ''),
          createdBy: String(r.created_by || ''),
          createdAt: String(r.created_at),
        };
      }));

      res.json({ reports });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load guardian reports.' });
    }
  }
);


// Guardian workspace data is always scoped through the student accounts linked
// to the signed-in guardian's reports. Never accept student IDs from the client.
portalsRouter.get(
  '/guardian/workspace',
  requireRole('guardian', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      const pageSize = 25;
      const parsePage = (value: unknown) => {
        const parsed = Number.parseInt(String(value ?? '1'), 10);
        return Number.isFinite(parsed) ? Math.max(1, Math.min(100000, parsed)) : 1;
      };
      const attendancePage = parsePage(req.query.attendancePage);
      const paymentPage = parsePage(req.query.paymentPage);
      const linkedReports = user.role === 'admin'
        ? await db.all<Record<string, unknown>>('SELECT student_id, branch_name FROM guardian_reports')
        : await db.all<Record<string, unknown>>(
            'SELECT student_id, branch_name FROM guardian_reports WHERE guardian_id = ? OR LOWER(guardian_email) = ?',
            [user.uid, user.email.toLowerCase()]
          );
      const authorizedStudentIds = [...new Set(linkedReports.map((row) => String(row.student_id || '').trim()).filter(Boolean))];
      const requestedStudentId = String(req.query.studentId || '').trim();
      const studentIds = requestedStudentId
        ? (authorizedStudentIds.includes(requestedStudentId) ? [requestedStudentId] : [])
        : authorizedStudentIds;
      const branchNames = new Set(linkedReports.map((row) => String(row.branch_name || '').trim()).filter(Boolean));
      const settings = await getSiteSettings(db);
      const notices = (settings.notices || []).filter((notice) =>
        notice.active && (!notice.branchName || branchNames.has(notice.branchName))
      );
      if (studentIds.length === 0) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ attendance: [], payments: [], liveClasses: [], routines: [], notices, attendanceTotal: 0, paymentTotal: 0, attendancePage, paymentPage, pageSize });
        return;
      }

      const placeholders = studentIds.map(() => '?').join(', ');
      const [attendanceRows, attendanceCount, paymentRows, paymentCount, enrollmentRows] = await Promise.all([
        db.all<Record<string, unknown>>(
          `SELECT * FROM attendance_records WHERE student_id IN (${placeholders}) ORDER BY session_date DESC, created_at DESC LIMIT ? OFFSET ?`,
          [...studentIds, pageSize, (attendancePage - 1) * pageSize]
        ),
        db.get<{ total: number | string }>(
          `SELECT COUNT(*) AS total FROM attendance_records WHERE student_id IN (${placeholders})`,
          studentIds
        ),
        db.all<Record<string, unknown>>(
          `SELECT * FROM payment_transactions WHERE user_id IN (${placeholders}) ORDER BY created_at DESC LIMIT ? OFFSET ?`,
          [...studentIds, pageSize, (paymentPage - 1) * pageSize]
        ),
        db.get<{ total: number | string }>(
          `SELECT COUNT(*) AS total FROM payment_transactions WHERE user_id IN (${placeholders})`,
          studentIds
        ),
        db.all<Record<string, unknown>>(
          `SELECT user_id, course_id, batch_id FROM enrollments WHERE user_id IN (${placeholders}) AND status IN ('active', 'completed')`,
          studentIds
        ),
      ]);

      const courseIds = [...new Set(enrollmentRows.map((row) => String(row.course_id || '')).filter(Boolean))];
      const batchIds = [...new Set(enrollmentRows.map((row) => String(row.batch_id || '')).filter(Boolean))];
      const routineRows = await db.all<Record<string, unknown>>(
        `SELECT r.id, r.branch_id, r.course_id, r.batch_id, r.teacher_id, r.weekday,
                r.start_time, r.end_time, r.mode, r.room, c.title AS course_title,
                b.name AS batch_name, t.display_name AS teacher_name,
                s.uid AS student_id, s.display_name AS student_name
         FROM branch_class_routines r
         INNER JOIN enrollments e ON e.course_id = r.course_id AND e.batch_id = r.batch_id AND e.status = 'active'
         INNER JOIN users s ON s.uid = e.user_id AND s.role = 'student' AND s.branch_id = r.branch_id
         INNER JOIN courses c ON c.id = r.course_id
         INNER JOIN course_batches b ON b.id = r.batch_id
         INNER JOIN users t ON t.uid = r.teacher_id AND t.role = 'teacher'
         WHERE r.active = 1 AND b.active = 1 AND c.trashed = 0 AND s.uid IN (${placeholders})
         ORDER BY r.weekday ASC, r.start_time ASC, r.id ASC, s.display_name ASC`,
        studentIds
      );
      const routineMap = new Map<string, {
        id: string; branchId: string; courseId: string; batchId: string; teacherId: string;
        weekday: number; startTime: string; endTime: string; mode: string; room: string;
        courseTitle: string; batchName: string; teacherName: string; studentIds: string[]; studentNames: string[];
      }>();
      for (const row of routineRows) {
        const id = String(row.id);
        const existing = routineMap.get(id);
        if (existing) {
          existing.studentIds.push(String(row.student_id));
          existing.studentNames.push(String(row.student_name || ''));
        } else {
          routineMap.set(id, {
            id, branchId: String(row.branch_id), courseId: String(row.course_id), batchId: String(row.batch_id),
            teacherId: String(row.teacher_id), weekday: Number(row.weekday), startTime: String(row.start_time),
            endTime: String(row.end_time), mode: String(row.mode || 'offline'), room: String(row.room || ''),
            courseTitle: String(row.course_title || ''), batchName: String(row.batch_name || ''),
            teacherName: String(row.teacher_name || ''), studentIds: [String(row.student_id)],
            studentNames: [String(row.student_name || '')],
          });
        }
      }
      const routines = [...routineMap.values()].map((routine) => ({
        ...routine,
        studentIds: [...new Set(routine.studentIds)],
        studentNames: [...new Set(routine.studentNames)],
      }));
      const liveClassClauses: string[] = [];
      const liveClassParams: Array<string> = [new Date().toISOString()];
      if (courseIds.length) {
        liveClassClauses.push(`course_id IN (${courseIds.map(() => '?').join(', ')})`);
        liveClassParams.push(...courseIds);
      }
      if (batchIds.length) {
        liveClassClauses.push(`batch_id IN (${batchIds.map(() => '?').join(', ')})`);
        liveClassParams.push(...batchIds);
      }
      const liveClassRows = liveClassClauses.length
        ? await db.all<Record<string, unknown>>(
            `SELECT id, title, instructor_name, track, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, course_id, batch_id, class_mode FROM live_classes WHERE active = 1 AND scheduled_iso >= ? AND (${liveClassClauses.join(' OR ')}) ORDER BY scheduled_iso ASC, id ASC LIMIT 50`,
            liveClassParams
          )
        : [];

      const liveClasses = liveClassRows.map((row) => {
        const courseId = String(row.course_id || '');
        const batchId = String(row.batch_id || '');
        const linkedStudentIds = enrollmentRows
          .filter((enrollment) =>
            (courseId && String(enrollment.course_id || '') === courseId) ||
            (batchId && String(enrollment.batch_id || '') === batchId)
          )
          .map((enrollment) => String(enrollment.user_id));
        return {
          id: String(row.id),
          title: String(row.title || ''),
          instructorName: String(row.instructor_name || ''),
          track: String(row.track || ''),
          branchName: String(row.branch_name || ''),
          scheduledAtLabel: String(row.scheduled_at_label || ''),
          scheduledIso: String(row.scheduled_iso || ''),
          durationMinutes: Number(row.duration_minutes || 0),
          courseId,
          batchId,
          classMode: String(row.class_mode || 'external'),
          studentIds: [...new Set(linkedStudentIds)],
        };
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        attendance: attendanceRows.map((row) => ({
          id: String(row.id),
          studentId: String(row.student_id || ''),
          studentName: String(row.student_name || ''),
          studentEmail: String(row.student_email || ''),
          branchName: String(row.branch_name || ''),
          courseTitle: String(row.course_title || ''),
          sessionDate: String(row.session_date || ''),
          mode: String(row.mode || 'online'),
          status: String(row.status || 'absent'),
          createdAt: String(row.created_at || ''),
        })),
        payments: paymentRows.map((row) => ({
          id: String(row.id),
          txId: String(row.tx_id || ''),
          userId: String(row.user_id || ''),
          studentName: String(row.student_name || ''),
          studentEmail: String(row.student_email || ''),
          studentPhone: String(row.student_phone || ''),
          courseId: String(row.course_id || ''),
          courseTitle: String(row.course_title || ''),
          gateway: String(row.gateway || ''),
          amountBdt: Number(row.amount_bdt || 0),
          originalPriceBdt: Number(row.original_price_bdt || 0),
          couponCode: String(row.coupon_code || ''),
          discountPercent: Number(row.discount_percent || 0),
          status: String(row.status || 'pending'),
          verificationNote: String(row.verification_note || ''),
          branchId: String(row.branch_id || ''),
          createdAt: String(row.created_at || ''),
          verifiedAt: String(row.verified_at || ''),
        })),
        liveClasses,
        routines,
        notices,
        attendanceTotal: Number(attendanceCount?.total || 0),
        paymentTotal: Number(paymentCount?.total || 0),
        attendancePage,
        paymentPage,
        pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load guardian workspace.' });
    }
  }
);
