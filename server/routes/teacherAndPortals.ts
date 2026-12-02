import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { mapEnrollmentRow } from './learning.js';
import { getSiteSettings, mapCourseRow, mapLiveClassRow } from './catalog.js';
import type { SiteSettings } from '../../src/types/lms.js';
import { validateCourseDraft } from '../../src/utils/lmsLogic.js';

export const portalsRouter = Router();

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
        mode: String(a.mode) as 'online' | 'offline',
        status: String(a.status) as 'present' | 'late' | 'absent',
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
      const liveClasses = (await db.all<Record<string, unknown>>(
        isAdmin
          ? 'SELECT * FROM live_classes ORDER BY scheduled_iso ASC'
          : "SELECT * FROM live_classes WHERE instructor_id = ? OR ((instructor_id IS NULL OR instructor_id = '') AND instructor_name = ?) ORDER BY scheduled_iso ASC",
        isAdmin ? [] : [teacherId, req.user!.displayName]
      )).map(mapLiveClassRow);
      const exams = await db.all<Record<string, unknown>>(
        `SELECT e.*, c.title AS course_title, (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS q_count
         FROM exams e INNER JOIN courses c ON e.course_id = c.id WHERE (? = 1 OR c.instructor_id = ?) ORDER BY e.created_at DESC`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );
      const assignments = await db.all<Record<string, unknown>>(
        `SELECT a.*, c.title AS course_title FROM assignments a INNER JOIN courses c ON a.course_id = c.id WHERE (? = 1 OR c.instructor_id = ?) ORDER BY a.created_at DESC`,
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
      const submissions = await db.all<Record<string, unknown>>(
        `SELECT s.*, a.title AS assignment_title, u.display_name AS student_name, u.email AS student_email
         FROM assignment_submissions s
         INNER JOIN assignments a ON s.assignment_id = a.id
         INNER JOIN courses c ON a.course_id = c.id
         LEFT JOIN users u ON s.user_id = u.uid
         WHERE (? = 1 OR c.instructor_id = ?)
         ORDER BY s.submitted_at DESC`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );

      const enrolledRows = await db.all<Record<string, unknown>>(
        `SELECT DISTINCT u.uid, u.display_name, u.email, u.branch_id, c.id AS course_id, c.title AS course_title
         FROM enrollments e
         INNER JOIN users u ON e.user_id = u.uid
         INNER JOIN courses c ON e.course_id = c.id
         WHERE e.status IN ('active', 'completed') AND u.active = 1 AND (? = 1 OR c.instructor_id = ?)
         ORDER BY u.display_name ASC LIMIT 300`,
        isAdmin ? [1, teacherId] : [0, teacherId]
      );

      res.json({
        courses,
        liveClasses,
        enrolledStudents: enrolledRows.map((s) => ({
          uid: String(s.uid),
          displayName: String(s.display_name),
          email: String(s.email),
          branchId: String(s.branch_id || ''),
          courseId: String(s.course_id),
          courseTitle: String(s.course_title),
        })),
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
          title: String(a.title),
          instructions: String(a.instructions),
          dueDate: String(a.due_date || ''),
          maxMarks: Number(a.max_marks ?? 100),
          active: Number(a.active ?? 1) === 1,
          createdAt: String(a.created_at),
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
        deliveryMode?: string;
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
      const existing = await db.get<{ id: string; instructor_id: string; delivery_mode: string }>(
        'SELECT id, instructor_id, delivery_mode FROM courses WHERE id = ?',
        [slugId]
      );
      if (existing && req.user!.role === 'teacher' && existing.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only edit courses assigned to their account.' });
        return;
      }
      const now = new Date().toISOString();
      const rawMode = String(body.deliveryMode || existing?.delivery_mode || 'online').toLowerCase();
      const deliveryMode = rawMode === 'offline' || rawMode === 'hybrid' ? rawMode : 'online';

      if (existing) {
        await db.run(
          `UPDATE courses SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, category = ?, level = ?, delivery_mode = ?, instructor_name = ?, price_bdt = ?, original_price_bdt = ?, duration_label = ?, thumbnail_url = ?, published = ?, updated_at = ? WHERE id = ?`,
          [
            body.title!.trim(),
            (body.titleBn || '').trim(),
            body.subtitle!.trim(),
            (body.subtitleBn || '').trim(),
            (body.category || 'IELTS').trim(),
            (body.level || 'Intermediate').trim(),
            deliveryMode,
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
          `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, delivery_mode, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.9, 0, 0, ?, 0, '[]', ?, ?)`,
          [
            slugId,
            body.title!.trim(),
            (body.titleBn || '').trim(),
            body.subtitle!.trim(),
            (body.subtitleBn || '').trim(),
            (body.category || 'IELTS').trim(),
            (body.level || 'Intermediate').trim(),
            deliveryMode,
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

portalsRouter.delete(
  '/teacher/courses/:courseId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const course = await db.get<{ id: string; instructor_id: string }>(
        'SELECT id, instructor_id FROM courses WHERE id = ?',
        [req.params.courseId]
      );
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      if (req.user!.role === 'teacher' && course.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only archive their own assigned courses.' });
        return;
      }
      await db.run('UPDATE courses SET trashed = 1, published = 0 WHERE id = ?', [req.params.courseId]);
      res.json({ deleted: req.params.courseId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete course.' });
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
        moduleTitle?: string;
        durationMinutes?: number;
        videoUrl?: string;
        notesMarkdown?: string;
        isFreePreview?: boolean;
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
        'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, is_free_preview, quiz_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          lessonId,
          courseId,
          body.title.trim(),
          (body.moduleTitle || 'Module 1').trim(),
          orderIndex,
          Math.max(1, Number(body.durationMinutes ?? 15)),
          (body.videoUrl || '').trim(),
          (body.notesMarkdown || '').trim(),
          body.isFreePreview ? 1 : 0,
          JSON.stringify(cleanQuiz),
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
        moduleTitle?: string;
        durationMinutes?: number;
        videoUrl?: string;
        notesMarkdown?: string;
        isFreePreview?: boolean;
        quizQuestions?: Array<{
          id?: string;
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };
      const title = body.title !== undefined ? body.title.trim() : String(row.title);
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
        'UPDATE lessons SET title = ?, module_title = ?, duration_minutes = ?, video_url = ?, lecture_notes = ?, is_free_preview = ?, quiz_json = ? WHERE id = ?',
        [
          title,
          (body.moduleTitle ?? String(row.module_title || 'Module 1')).trim(),
          Math.max(1, Number(body.durationMinutes ?? row.duration_minutes ?? 15)),
          (body.videoUrl ?? String(row.video_url || '')).trim(),
          (body.notesMarkdown ?? String(row.lecture_notes || '')).trim(),
          body.isFreePreview === undefined ? Number(row.is_free_preview ?? 0) : body.isFreePreview ? 1 : 0,
          quizJson,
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
        courseId?: string;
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
        platform?: string;
        status?: string;
      };
      if (!body.title || !body.meetingLink) {
        res.status(400).json({ error: 'Live class title and meeting link are required.' });
        return;
      }
      const meetingLink = body.meetingLink.trim();
      if (!/^https?:\/\//i.test(meetingLink)) {
        res.status(400).json({ error: 'Meeting link must be a valid http:// or https:// URL.' });
        return;
      }

      const id = `lc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      const platform = ['Zoom', 'Google Meet', 'YouTube Live', 'Live Studio'].includes(body.platform || '')
        ? body.platform!
        : 'Zoom';
      const status = ['scheduled', 'live', 'completed'].includes(body.status || '')
        ? body.status!
        : 'scheduled';
      const instructorId =
        req.user!.role === 'admin' && body.instructorId?.trim() ? body.instructorId.trim() : req.user!.uid;
      const instructorName =
        req.user!.role === 'teacher'
          ? req.user!.displayName
          : (body.instructorName || req.user!.displayName).trim();

      await getDb().run(
        'INSERT INTO live_classes (id, course_id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, platform, status, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 1, ?)',
        [
          id,
          (body.courseId || '').trim(),
          body.title.trim(),
          instructorName,
          instructorId,
          (body.track || 'IELTS').trim(),
          req.user!.branchId || '',
          (body.branchName || 'Online Live Studio').trim(),
          (body.scheduledAtLabel || 'Tomorrow 8:00 PM').trim(),
          (body.scheduledIso || now).trim(),
          Math.max(15, Number(body.durationMinutes ?? 60)),
          Math.max(10, Number(body.seatsTotal ?? 150)),
          meetingLink,
          platform,
          status,
          now,
        ]
      );
      const saved = await getDb().get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [id]);
      res.status(201).json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create live class.' });
    }
  }
);

portalsRouter.patch(
  '/teacher/live-classes/:id',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [
        req.params.id,
      ]);
      if (!row) {
        res.status(404).json({ error: 'Live class not found.' });
        return;
      }
      const ownerId = String(row.instructor_id || '');
      const ownsClass = ownerId
        ? ownerId === req.user!.uid
        : String(row.instructor_name || '') === req.user!.displayName;
      if (req.user!.role === 'teacher' && !ownsClass) {
        res.status(403).json({ error: 'Teachers can only edit their own live classes.' });
        return;
      }
      const body = req.body as {
        courseId?: string;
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
        platform?: string;
        status?: 'scheduled' | 'live' | 'completed';
        active?: boolean;
      };
      const meetingLink = body.meetingLink !== undefined ? body.meetingLink.trim() : String(row.meeting_link);
      if (!/^https?:\/\//i.test(meetingLink)) {
        res.status(400).json({ error: 'Meeting link must be a valid http:// or https:// URL.' });
        return;
      }
      const nextStatus =
        body.status && ['scheduled', 'live', 'completed'].includes(body.status)
          ? body.status
          : String(row.status || 'scheduled');
      const nextActive =
        body.active !== undefined
          ? body.active
            ? 1
            : 0
          : nextStatus === 'completed'
            ? Number(row.active ?? 1)
            : 1;

      await db.run(
        `UPDATE live_classes SET course_id = ?, title = ?, instructor_name = ?, instructor_id = ?, track = ?, branch_name = ?, scheduled_at_label = ?, scheduled_iso = ?, duration_minutes = ?, seats_total = ?, meeting_link = ?, platform = ?, status = ?, active = ? WHERE id = ?`,
        [
          (body.courseId ?? String(row.course_id || '')).trim(),
          (body.title ?? String(row.title)).trim(),
          (req.user!.role === 'admin' && body.instructorName ? body.instructorName : String(row.instructor_name)).trim(),
          (req.user!.role === 'admin' && body.instructorId !== undefined ? body.instructorId : String(row.instructor_id || '')).trim(),
          (body.track ?? String(row.track)).trim(),
          (body.branchName ?? String(row.branch_name || 'Online Live Studio')).trim(),
          (body.scheduledAtLabel ?? String(row.scheduled_at_label)).trim(),
          (body.scheduledIso ?? String(row.scheduled_iso)).trim(),
          Math.max(15, Number(body.durationMinutes ?? row.duration_minutes ?? 60)),
          Math.max(10, Number(body.seatsTotal ?? row.seats_total ?? 150)),
          meetingLink,
          (body.platform ?? String(row.platform || 'Zoom')).trim(),
          nextStatus,
          nextActive,
          req.params.id,
        ]
      );
      const saved = await db.get<Record<string, unknown>>('SELECT * FROM live_classes WHERE id = ?', [
        req.params.id,
      ]);
      res.json({ liveClass: saved ? mapLiveClassRow(saved) : null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update live class.' });
    }
  }
);

portalsRouter.delete(
  '/teacher/live-classes/:id',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ instructor_id: string; instructor_name: string }>(
        'SELECT instructor_id, instructor_name FROM live_classes WHERE id = ?',
        [req.params.id]
      );
      if (!row) {
        res.status(404).json({ error: 'Live class not found.' });
        return;
      }
      const ownsClass = row.instructor_id
        ? row.instructor_id === req.user!.uid
        : row.instructor_name === req.user!.displayName;
      if (req.user!.role === 'teacher' && !ownsClass) {
        res.status(403).json({ error: 'Teachers can only delete their own live classes.' });
        return;
      }
      await db.run('DELETE FROM live_class_bookings WHERE live_class_id = ?', [req.params.id]);
      await db.run('DELETE FROM live_classes WHERE id = ?', [req.params.id]);
      res.json({ deleted: req.params.id });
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
      const ownsClass = row.instructor_id
        ? row.instructor_id === req.user!.uid
        : row.instructor_name === req.user!.displayName;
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
      const enrolledRows = isAdmin
        ? await db.all<Record<string, unknown>>(
            `SELECT DISTINCT u.uid, u.display_name, u.email, u.branch_id, c.id AS course_id, c.title AS course_title
             FROM enrollments e
             INNER JOIN users u ON e.user_id = u.uid
             INNER JOIN courses c ON e.course_id = c.id
             WHERE e.status IN ('active', 'completed') AND u.active = 1
             ORDER BY u.display_name ASC LIMIT 300`
          )
        : await db.all<Record<string, unknown>>(
            `SELECT DISTINCT u.uid, u.display_name, u.email, u.branch_id, c.id AS course_id, c.title AS course_title
             FROM enrollments e
             INNER JOIN users u ON e.user_id = u.uid
             INNER JOIN courses c ON e.course_id = c.id
             WHERE e.status IN ('active', 'completed') AND u.active = 1 AND u.branch_id = ?
             ORDER BY u.display_name ASC LIMIT 300`,
            [branchId]
          );
      res.json({
        branches: settings.campuses || [],
        notices: settings.notices || [],
        enrolledStudents: enrolledRows.map((s) => ({
          uid: String(s.uid),
          displayName: String(s.display_name),
          email: String(s.email),
          branchId: String(s.branch_id || ''),
          courseId: String(s.course_id),
          courseTitle: String(s.course_title),
        })),
        attendance: attendance.map((a) => ({
          id: String(a.id),
          studentId: String(a.student_id || ''),
          studentName: String(a.student_name),
          studentEmail: String(a.student_email || ''),
          branchId: String(a.branch_id || ''),
          branchName: String(a.branch_name || ''),
          courseId: String(a.course_id || ''),
          courseTitle: String(a.course_title),
          sessionDate: String(a.session_date),
          mode: String(a.mode),
          status: String(a.status),
          recordedBy: String(a.recorded_by),
          createdAt: String(a.created_at),
        })),
        admissions: branchPayments.map((t) => ({
          id: String(t.id),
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

portalsRouter.post(
  '/branch/attendance',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        studentEmail?: string;
        branchName?: string;
        courseTitle?: string;
        sessionDate?: string;
        mode?: 'online' | 'offline';
        status?: 'present' | 'late' | 'absent';
      };
      const studentEmail = (body.studentEmail || '').trim().toLowerCase();
      const courseTitle = (body.courseTitle || '').trim();
      const sessionDate = (body.sessionDate || new Date().toISOString().slice(0, 10)).trim();
      const mode = body.mode === 'online' ? 'online' : 'offline';
      const status = body.status === 'absent' || body.status === 'late' ? body.status : 'present';
      if (!studentEmail || !courseTitle) {
        res.status(400).json({ error: 'A registered student email and course/batch title are required.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || Number.isNaN(Date.parse(sessionDate)) || new Date(`${sessionDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== sessionDate) {
        res.status(400).json({ error: 'sessionDate must use YYYY-MM-DD format.' });
        return;
      }

      const db = getDb();
      const student = await db.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
        "SELECT uid, email, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND active = 1 LIMIT 1",
        [studentEmail]
      );
      if (!student) {
        res.status(404).json({ error: 'No active registered student was found for that email.' });
        return;
      }

      const isAdmin = req.user!.role === 'admin';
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
      const branchName = branch?.name_en || (isAdmin ? (body.branchName || 'Unassigned').trim() : branchId);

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
      if (!enrollment) {
        res.status(403).json({ error: 'The student does not have an active enrollment in this course.' });
        return;
      }
      if (req.user!.role === 'teacher' && String(course.instructor_id || '') !== req.user!.uid) {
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
            'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
            [student.display_name, student.email, branchId, branchName, courseKey, course.title, status, req.user!.email, now, existingKey.record_id]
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
            'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
            [student.display_name, student.email, branchId, branchName, courseKey, course?.title || courseTitle, status, req.user!.email, now, id]
          );
        } else {
          await tx.run(
            'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [id, student.uid, student.display_name, student.email, branchId, branchName, courseKey, course?.title || courseTitle, sessionDate, mode, status, req.user!.email, now]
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
            'UPDATE attendance_records SET status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
            [status, req.user!.email, now, raced.record_id]
          );
          return { id: raced.record_id, updated: true };
        }
        return { id, updated: Boolean(legacy) };
      });

      res.status(200).json({ id: saved.id, recorded: true, updated: saved.updated, status, sessionDate });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record attendance.' });
    }
  }
);

portalsRouter.post(
  '/branch/attendance/bulk',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        courseId?: string;
        courseTitle?: string;
        sessionDate?: string;
        mode?: 'online' | 'offline';
        branchId?: string;
        branchName?: string;
        entries?: Array<{ studentEmail: string; status: 'present' | 'late' | 'absent' }>;
      };
      const sessionDate = (body.sessionDate || new Date().toISOString().slice(0, 10)).trim();
      const mode = body.mode === 'online' ? 'online' : 'offline';
      const entries = Array.isArray(body.entries) ? body.entries : [];
      if (entries.length === 0) {
        res.status(400).json({ error: 'At least one student attendance entry is required.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
        res.status(400).json({ error: 'sessionDate must use YYYY-MM-DD format.' });
        return;
      }

      const db = getDb();
      const course = body.courseId
        ? await db.get<{ id: string; title: string; instructor_id: string; branch_id: string }>(
            'SELECT id, title, instructor_id, branch_id FROM courses WHERE id = ? AND trashed = 0 LIMIT 1',
            [body.courseId]
          )
        : await db.get<{ id: string; title: string; instructor_id: string; branch_id: string }>(
            'SELECT id, title, instructor_id, branch_id FROM courses WHERE LOWER(title) = LOWER(?) AND trashed = 0 LIMIT 1',
            [(body.courseTitle || '').trim()]
          );

      if (!course) {
        res.status(404).json({ error: 'Course not found in catalog.' });
        return;
      }

      const isAdmin = req.user!.role === 'admin';
      const assignedBranchId = String(req.user!.branchId || '').trim();
      if (req.user!.role === 'teacher' && String(course.instructor_id || '') !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only mark attendance for their assigned courses.' });
        return;
      }
      if (req.user!.role === 'branch_manager' && !assignedBranchId) {
        res.status(403).json({ error: 'Your account is not assigned to a branch.' });
        return;
      }

      const now = new Date().toISOString();
      let recordedCount = 0;

      await db.transaction(async (tx) => {
        for (const entry of entries) {
          const email = (entry.studentEmail || '').trim().toLowerCase();
          if (!email) continue;
          const student = await tx.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
            "SELECT uid, email, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND active = 1 LIMIT 1",
            [email]
          );
          if (!student) continue;
          if (req.user!.role === 'branch_manager' && String(student.branch_id || '') !== assignedBranchId) {
            continue;
          }
          const enrollment = await tx.get<{ id: string }>(
            "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed') LIMIT 1",
            [student.uid, course.id]
          );
          if (!enrollment) continue;

          const status = entry.status === 'absent' || entry.status === 'late' ? entry.status : 'present';
          const effectiveBranchId = isAdmin
            ? (body.branchId || String(student.branch_id || '')).trim()
            : assignedBranchId || String(student.branch_id || '');
          const branchRow = effectiveBranchId
            ? await tx.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [effectiveBranchId])
            : undefined;
          const effectiveBranchName = branchRow?.name_en || (body.branchName || 'Unassigned').trim();

          const existingKey = await tx.get<{ record_id: string }>(
            'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
            [student.uid, course.id, sessionDate, mode]
          );

          if (existingKey) {
            await tx.run(
              'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
              [student.display_name, student.email, effectiveBranchId, effectiveBranchName, course.id, course.title, status, req.user!.email, now, existingKey.record_id]
            );
          } else {
            const id = `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
            await tx.run(
              'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
              [id, student.uid, student.display_name, student.email, effectiveBranchId, effectiveBranchName, course.id, course.title, sessionDate, mode, status, req.user!.email, now]
            );
            await tx.run(
              'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
              [student.uid, course.id, sessionDate, mode, id]
            );
          }
          recordedCount += 1;
        }
      });

      res.status(200).json({ recordedCount, courseId: course.id, sessionDate, mode });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record batch attendance.' });
    }
  }
);

portalsRouter.delete(
  '/branch/attendance/:id',
  requireRole('branch_manager', 'teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ id: string; course_id: string; branch_id: string }>(
        'SELECT id, course_id, branch_id FROM attendance_records WHERE id = ?',
        [req.params.id]
      );
      if (!row) {
        res.status(404).json({ error: 'Attendance record not found.' });
        return;
      }
      if (req.user!.role === 'branch_manager' && row.branch_id !== String(req.user!.branchId || '')) {
        res.status(403).json({ error: 'Branch managers can only delete records for their own branch.' });
        return;
      }
      if (req.user!.role === 'teacher' && row.course_id) {
        const crs = await db.get<{ instructor_id: string }>('SELECT instructor_id FROM courses WHERE id = ?', [
          row.course_id,
        ]);
        if (crs && crs.instructor_id !== req.user!.uid) {
          res.status(403).json({ error: 'Teachers can only delete attendance for assigned courses.' });
          return;
        }
      }
      await db.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.id]);
      await db.run('DELETE FROM attendance_records WHERE id = ?', [req.params.id]);
      res.json({ deleted: req.params.id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete attendance record.' });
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

// ==================== AFFILIATE PORTAL ====================
portalsRouter.get(
  '/affiliate/overview',
  requireRole('affiliate', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      const appRow = await db.get<Record<string, unknown>>(
        "SELECT * FROM role_applications WHERE user_id = ? AND requested_role = 'affiliate' ORDER BY created_at DESC LIMIT 1",
        [user.uid]
      );
      const referralCode = String(
        appRow?.referral_code ||
          `${user.displayName.split(/\s+/)[0] || 'ALOM'}`.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) + '10'
      );
      const commissionPercent = Number(appRow?.commission_percent ?? 15);
      const coupon = await db.get<{ discount_percent: number; active: number }>(
        'SELECT discount_percent, active FROM coupons WHERE UPPER(code) = ? LIMIT 1',
        [referralCode.toUpperCase()]
      );
      const referrals = await db.all<Record<string, unknown>>(
        'SELECT * FROM affiliate_referrals WHERE affiliate_user_id = ? OR UPPER(referral_code) = ? ORDER BY created_at DESC LIMIT 200',
        [user.uid, referralCode.toUpperCase()]
      );

      let totalSalesBdt = 0;
      let earnedCommissionBdt = 0;
      let verifiedReferrals = 0;
      const mapped = referrals.map((r) => {
        const amt = Number(r.amount_bdt ?? 0);
        const comm = Number(r.commission_bdt ?? 0);
        const st = String(r.status || 'pending');
        if (st === 'verified') {
          verifiedReferrals += 1;
          totalSalesBdt += amt;
          earnedCommissionBdt += comm;
        }
        return {
          id: String(r.id),
          studentName: String(r.student_name),
          courseTitle: String(r.course_title),
          amountBdt: amt,
          commissionBdt: comm,
          status: st,
          createdAt: String(r.created_at),
        };
      });

      res.json({
        referralCode,
        commissionPercent,
        couponDiscountPercent: coupon && Number(coupon.active) === 1 ? Number(coupon.discount_percent) : 0,
        payoutMethod: String(appRow?.payout_method || 'bKash'),
        payoutAccount: String(appRow?.payout_account || user.phone || ''),
        totalReferrals: mapped.length,
        verifiedReferrals,
        totalSalesBdt,
        earnedCommissionBdt,
        referrals: mapped,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load affiliate overview.' });
    }
  }
);

// ==================== COURSE MASTERBOOKS & PDF CRUD ====================
portalsRouter.post(
  '/teacher/masterbooks',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        id?: string;
        courseId?: string;
        titleBn?: string;
        titleEn?: string;
        descBn?: string;
        descEn?: string;
        format?: 'PDF' | 'Printed + PDF' | 'Printed Book';
        pdfUrl?: string;
        coverUrl?: string;
        isFreePreview?: boolean;
        active?: boolean;
      };
      const courseId = (body.courseId || '').trim();
      const titleEn = (body.titleEn || body.titleBn || '').trim();
      const titleBn = (body.titleBn || body.titleEn || '').trim();
      if (!courseId || !titleEn) {
        res.status(400).json({ error: 'Course and Masterbook/PDF title are required.' });
        return;
      }

      const db = getDb();
      const course = await db.get<{ id: string; instructor_id: string }>(
        'SELECT id, instructor_id FROM courses WHERE id = ? AND trashed = 0',
        [courseId]
      );
      if (!course) {
        res.status(404).json({ error: 'Linked course not found.' });
        return;
      }
      if (req.user!.role === 'teacher' && course.instructor_id !== req.user!.uid) {
        res.status(403).json({ error: 'Teachers can only manage Masterbooks & PDFs for their assigned courses.' });
        return;
      }

      const pdfUrl = (body.pdfUrl || '').trim();
      if (pdfUrl && !/^(\/(?!\/)|https?:\/\/)/i.test(pdfUrl)) {
        res.status(400).json({ error: 'PDF URL must be a valid relative path or http/https link.' });
        return;
      }

      const settings = await getSiteSettings(db);
      const list = Array.isArray(settings.courseMasterbooks) ? [...settings.courseMasterbooks] : [];
      const itemId = (body.id || '').trim() || `cmb-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const format: 'PDF' | 'Printed + PDF' | 'Printed Book' =
        body.format === 'Printed + PDF' || body.format === 'Printed Book' ? body.format : 'PDF';

      const entry = {
        id: itemId,
        courseId,
        titleBn,
        titleEn,
        descBn: (body.descBn || '').trim(),
        descEn: (body.descEn || '').trim(),
        format,
        pdfUrl,
        coverUrl: (body.coverUrl || '').trim(),
        isFreePreview: Boolean(body.isFreePreview),
        active: body.active !== false,
      };

      const existingIdx = list.findIndex((item) => item.id === itemId);
      if (existingIdx >= 0) {
        list[existingIdx] = entry;
      } else {
        list.unshift(entry);
      }

      const updated: SiteSettings = { ...settings, courseMasterbooks: list };
      await db.run(
        "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
        [JSON.stringify(updated), new Date().toISOString()]
      );
      res.status(existingIdx >= 0 ? 200 : 201).json({ masterbook: entry, courseMasterbooks: list });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save course masterbook.' });
    }
  }
);

portalsRouter.delete(
  '/teacher/masterbooks/:id',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const settings = await getSiteSettings(db);
      const list = Array.isArray(settings.courseMasterbooks) ? settings.courseMasterbooks : [];
      const target = list.find((item) => item.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Course Masterbook not found.' });
        return;
      }
      if (req.user!.role === 'teacher') {
        const course = await db.get<{ instructor_id: string }>(
          'SELECT instructor_id FROM courses WHERE id = ?',
          [target.courseId]
        );
        if (course?.instructor_id !== req.user!.uid) {
          res.status(403).json({ error: 'Teachers can only delete Masterbooks from their assigned courses.' });
          return;
        }
      }

      const nextList = list.filter((item) => item.id !== req.params.id);
      const updated: SiteSettings = { ...settings, courseMasterbooks: nextList };
      await db.run(
        "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
        [JSON.stringify(updated), new Date().toISOString()]
      );
      res.json({ deleted: req.params.id, courseMasterbooks: nextList });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete course masterbook.' });
    }
  }
);
