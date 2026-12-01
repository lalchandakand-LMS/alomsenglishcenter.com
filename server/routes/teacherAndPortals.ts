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
portalsRouter.get('/student/overview', requireAuth, async (req: AuthenticatedRequest, res) => {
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

    res.json({
      enrollments,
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
  requireRole('teacher', 'admin', 'super_admin'),
  async (_req, res) => {
    try {
      const db = getDb();
      const courses = (await db.all<Record<string, unknown>>('SELECT * FROM courses WHERE trashed = 0 ORDER BY created_at DESC')).map(mapCourseRow);
      const liveClasses = (await db.all<Record<string, unknown>>('SELECT * FROM live_classes ORDER BY scheduled_iso ASC')).map(mapLiveClassRow);
      const exams = await db.all<Record<string, unknown>>(
        `SELECT e.*, c.title AS course_title, (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS q_count
         FROM exams e LEFT JOIN courses c ON e.course_id = c.id ORDER BY e.created_at DESC`
      );
      const assignments = await db.all<Record<string, unknown>>(
        `SELECT a.*, c.title AS course_title FROM assignments a LEFT JOIN courses c ON a.course_id = c.id ORDER BY a.created_at DESC`
      );
      const submissions = await db.all<Record<string, unknown>>(
        `SELECT s.*, a.title AS assignment_title, u.display_name AS student_name, u.email AS student_email
         FROM assignment_submissions s
         LEFT JOIN assignments a ON s.assignment_id = a.id
         LEFT JOIN users u ON s.user_id = u.uid
         ORDER BY s.submitted_at DESC`
      );

      res.json({
        courses,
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
          title: String(a.title),
          instructions: String(a.instructions),
          dueDate: String(a.due_date || ''),
          maxMarks: Number(a.max_marks ?? 100),
          active: Number(a.active ?? 1) === 1,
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
  requireRole('teacher', 'admin', 'super_admin'),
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
      const existing = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ?', [slugId]);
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
            (body.instructorName || req.user!.displayName).trim(),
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
            (body.instructorName || req.user!.displayName).trim(),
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

portalsRouter.post(
  '/teacher/courses/:courseId/lessons',
  requireRole('teacher', 'admin', 'super_admin'),
  async (req, res) => {
    try {
      const { courseId } = req.params;
      const body = req.body as {
        title?: string;
        moduleTitle?: string;
        durationMinutes?: number;
        videoUrl?: string;
        notesMarkdown?: string;
        isFreePreview?: boolean;
      };
      if (!body.title || body.title.trim().length < 2) {
        res.status(400).json({ error: 'Lesson title is required.' });
        return;
      }

      const db = getDb();
      const countRow = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM lessons WHERE course_id = ?', [courseId]);
      const orderIndex = Number(countRow?.cnt ?? 0) + 1;
      const lessonId = `les-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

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
          '[]',
        ]
      );
      await db.run('UPDATE courses SET lesson_count = ? WHERE id = ?', [orderIndex, courseId]);

      res.status(201).json({ id: lessonId, courseId, orderIndex });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add lesson.' });
    }
  }
);

portalsRouter.post(
  '/teacher/live-classes',
  requireRole('teacher', 'admin', 'super_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        title?: string;
        instructorName?: string;
        track?: string;
        branchName?: string;
        scheduledAtLabel?: string;
        scheduledIso?: string;
        durationMinutes?: number;
        seatsTotal?: number;
        meetingLink?: string;
      };
      if (!body.title || !body.meetingLink) {
        res.status(400).json({ error: 'Live class title and meeting link are required.' });
        return;
      }

      const id = `lc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      await getDb().run(
        'INSERT INTO live_classes (id, title, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?)',
        [
          id,
          body.title.trim(),
          (body.instructorName || req.user!.displayName).trim(),
          (body.track || 'IELTS').trim(),
          req.user!.branchId || '',
          (body.branchName || 'Online Live Studio').trim(),
          (body.scheduledAtLabel || 'Tomorrow 8:00 PM').trim(),
          (body.scheduledIso || now).trim(),
          Math.max(15, Number(body.durationMinutes ?? 60)),
          Math.max(10, Number(body.seatsTotal ?? 150)),
          body.meetingLink.trim(),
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

portalsRouter.delete(
  '/teacher/lessons/:lessonId',
  requireRole('teacher', 'admin', 'super_admin'),
  async (req, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ course_id: string }>('SELECT course_id FROM lessons WHERE id = ?', [
        req.params.lessonId,
      ]);
      if (!row) {
        res.status(404).json({ error: 'Lesson not found.' });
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
  requireRole('teacher', 'admin', 'super_admin'),
  async (req, res) => {
    try {
      const db = getDb();
      const row = await db.get<{ active: number }>('SELECT active FROM live_classes WHERE id = ?', [
        req.params.id,
      ]);
      if (!row) {
        res.status(404).json({ error: 'Live class not found.' });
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

// ==================== BRANCH MANAGER PORTAL ====================
portalsRouter.get(
  '/branch/overview',
  requireRole('branch_manager', 'admin', 'super_admin'),
  async (_req, res) => {
    try {
      const db = getDb();
      const attendance = await db.all<Record<string, unknown>>(
        'SELECT * FROM attendance_records ORDER BY created_at DESC LIMIT 200'
      );
      const branchPayments = await db.all<Record<string, unknown>>(
        "SELECT * FROM payment_transactions WHERE gateway = 'Branch Cash' OR branch_id != '' ORDER BY created_at DESC LIMIT 100"
      );
      const settings = await getSiteSettings(db);
      res.json({
        branches: settings.campuses || [],
        notices: settings.notices || [],
        attendance: attendance.map((a) => ({
          id: String(a.id),
          studentId: String(a.student_id || ''),
          studentName: String(a.student_name),
          studentEmail: String(a.student_email || ''),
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
  requireRole('branch_manager', 'teacher', 'admin', 'super_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        studentName?: string;
        studentEmail?: string;
        branchName?: string;
        courseTitle?: string;
        sessionDate?: string;
        mode?: 'online' | 'offline';
        status?: 'present' | 'late' | 'absent';
      };
      if (!body.studentName || !body.courseTitle) {
        res.status(400).json({ error: 'Student name and course/batch title are required.' });
        return;
      }
      const id = `att-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      await getDb().run(
        'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          '',
          body.studentName.trim(),
          (body.studentEmail || '').trim(),
          req.user!.branchId || '',
          (body.branchName || 'Uttara').trim(),
          '',
          body.courseTitle.trim(),
          (body.sessionDate || now.slice(0, 10)).trim(),
          body.mode === 'online' ? 'online' : 'offline',
          body.status === 'absent' || body.status === 'late' ? body.status : 'present',
          req.user!.email,
          now,
        ]
      );
      res.status(201).json({ id, recorded: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record attendance.' });
    }
  }
);

portalsRouter.post(
  '/branch/notices',
  requireRole('branch_manager', 'admin', 'super_admin'),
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
      const settings = await getSiteSettings(db);
      const notice = {
        id: `nt-${Date.now()}`,
        branchName: (body.branchName || 'Uttara').trim(),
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
  requireRole('guardian', 'admin', 'super_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const db = getDb();
      const isAdmin = user.role === 'admin' || user.role === 'super_admin';
      const rows = isAdmin
        ? await db.all<Record<string, unknown>>('SELECT * FROM guardian_reports ORDER BY created_at DESC')
        : await db.all<Record<string, unknown>>(
            'SELECT * FROM guardian_reports WHERE guardian_id = ? OR LOWER(guardian_email) = ? ORDER BY created_at DESC',
            [user.uid, user.email.toLowerCase()]
          );

      const reports = rows.map((r) => ({
        id: String(r.id),
        guardianId: String(r.guardian_id || ''),
        guardianEmail: String(r.guardian_email),
        studentId: String(r.student_id || ''),
        studentName: String(r.student_name),
        branchName: String(r.branch_name || ''),
        reportPeriod: String(r.report_period),
        attendancePercent: Number(r.attendance_percent ?? 0),
        examAverage: Number(r.exam_average ?? 0),
        summaryNote: String(r.summary_note || ''),
        createdBy: String(r.created_by || ''),
        createdAt: String(r.created_at),
      }));

      res.json({ reports });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load guardian reports.' });
    }
  }
);
