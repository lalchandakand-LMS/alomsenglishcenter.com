import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';

export const examsRouter = Router();

// Every Admin mutation in the exam/assignment API requires a fresh Admin PIN grant.
// Teacher mutations remain governed by course ownership checks below.
examsRouter.use((req, res, next) => {
  // The shared /api router is mounted before /api/admin. Let the Admin PIN
  // verification endpoint reach its own handler instead of requiring a PIN first.
  if (req.path === '/admin/verify-pin') return next();
  if ((req as AuthenticatedRequest).user?.role !== 'admin' || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) return next();
  return requireAdminPin(req as AuthenticatedRequest, res, next);
});

function isStaff(req: AuthenticatedRequest): boolean {
  return (
    req.user?.role === 'admin' ||
    req.user?.role === 'teacher'
  );
}

async function canManageCourse(req: AuthenticatedRequest, courseId: string): Promise<boolean> {
  if (req.user?.role === 'admin') return true;
  if (req.user?.role !== 'teacher') return false;
  const course = await getDb().get<{ instructor_id: string }>(
    'SELECT instructor_id FROM courses WHERE id = ? AND trashed = 0',
    [courseId]
  );
  return Boolean(course && course.instructor_id === req.user.uid);
}

async function hasActiveEnrollment(uid: string, courseId: string): Promise<boolean> {
  const row = await getDb().get<{ status: string }>(
    "SELECT status FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed')",
    [uid, courseId]
  );
  return Boolean(row);
}

// Admin exam directory: one grouped query replaces one request per course.
examsRouter.get('/admin/exams', requireAuth, requireRole('admin'), requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const rows = await getDb().all<Record<string, unknown>>(
      `SELECT e.id, e.course_id, e.title, e.title_bn, e.description,
              e.exam_type, e.module_number, e.topic_name, e.source_label,
              e.duration_minutes, e.pass_mark_percent, e.active, e.created_at,
              COUNT(q.id) AS question_count
       FROM exams e
       LEFT JOIN exam_questions q ON q.exam_id = e.id
       GROUP BY e.id, e.course_id, e.title, e.title_bn, e.description,
                e.exam_type, e.module_number, e.topic_name, e.source_label,
                e.duration_minutes, e.pass_mark_percent, e.active, e.created_at
       ORDER BY e.created_at DESC`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ exams: rows.map((row) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      title: String(row.title),
      titleBn: row.title_bn ? String(row.title_bn) : '',
      description: row.description ? String(row.description) : '',
      examType: String(row.exam_type || 'practice'),
      moduleNumber: row.module_number === null || row.module_number === undefined ? null : Number(row.module_number),
      topicName: String(row.topic_name || ''),
      sourceLabel: String(row.source_label || ''),
      durationMinutes: Number(row.duration_minutes ?? 20),
      passMarkPercent: Number(row.pass_mark_percent ?? 60),
      active: Number(row.active ?? 1) === 1,
      questionCount: Number(row.question_count ?? 0),
      createdAt: String(row.created_at),
    })) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load Admin exam directory.' });
  }
});

// List exams for a course (requires active enrollment or staff role)
examsRouter.get('/courses/:courseId/exams', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { courseId } = req.params;
    const staff = isStaff(req);
    if (req.user!.role === 'teacher' && !(await canManageCourse(req, courseId))) {
      res.status(403).json({ error: 'Teachers can only access exams for their assigned courses.' });
      return;
    }
    if (!staff) {
      const enrolled = await hasActiveEnrollment(req.user!.uid, courseId);
      if (!enrolled) {
        res.status(403).json({
          error: 'Access denied. Enroll in this course to view course exams.',
        });
        return;
      }
    }

    const db = getDb();
    const rows = staff
      ? await db.all<Record<string, unknown>>(
          'SELECT * FROM exams WHERE course_id = ? ORDER BY created_at DESC',
          [courseId]
        )
      : await db.all<Record<string, unknown>>(
          'SELECT * FROM exams WHERE course_id = ? AND active = 1 ORDER BY created_at DESC',
          [courseId]
        );

    const exams = [];
    for (const r of rows) {
      const qCount = await db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM exam_questions WHERE exam_id = ?',
        [String(r.id)]
      );
      exams.push({
        id: String(r.id),
        courseId: String(r.course_id),
        title: String(r.title),
        titleBn: r.title_bn ? String(r.title_bn) : '',
        description: r.description ? String(r.description) : '',
        examType: String(r.exam_type || 'practice'),
        moduleNumber: r.module_number === null || r.module_number === undefined ? null : Number(r.module_number),
        topicName: String(r.topic_name || ''),
        sourceLabel: String(r.source_label || ''),
        durationMinutes: Number(r.duration_minutes ?? 20),
        passMarkPercent: Number(r.pass_mark_percent ?? 60),
        active: Number(r.active ?? 1) === 1,
        questionCount: Number(qCount?.cnt ?? 0),
        createdAt: String(r.created_at),
      });
    }
    res.json({ exams });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load exams.' });
  }
});

// Get exam runner payload — hides correctIndex from students
examsRouter.get('/exams/:examId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { examId } = req.params;
    const db = getDb();
    const exam = await db.get<Record<string, unknown>>(
      'SELECT * FROM exams WHERE id = ?',
      [examId]
    );
    if (!exam) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }

    const staff = isStaff(req);
    if (req.user!.role === 'teacher' && !(await canManageCourse(req, String(exam.course_id)))) {
      res.status(403).json({ error: 'Teachers can only access exams for their assigned courses.' });
      return;
    }
    if (!staff) {
      if (Number(exam.active ?? 0) !== 1) {
        res.status(403).json({ error: 'This exam is currently closed or inactive.' });
        return;
      }
      const enrolled = await hasActiveEnrollment(req.user!.uid, String(exam.course_id));
      if (!enrolled) {
        res.status(403).json({
          error: 'Access denied. Active course enrollment is required for this exam.',
        });
        return;
      }
    }

    const qRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY order_index ASC',
      [examId]
    );

    const questions = qRows.map((q) => ({
      id: String(q.id),
      examId: String(q.exam_id),
      prompt: String(q.prompt),
      options: JSON.parse(String(q.options_json || '[]')) as string[],
      correctIndex: staff ? Number(q.correct_index) : -1,
      explanation: staff ? String(q.explanation || '') : '',
      marks: Number(q.marks ?? 1),
      orderIndex: Number(q.order_index ?? 1),
    }));

    const attempts = await db.all<Record<string, unknown>>(
      'SELECT * FROM exam_attempts WHERE exam_id = ? AND user_id = ? ORDER BY submitted_at DESC',
      [examId, req.user!.uid]
    );

    res.json({
      exam: {
        id: String(exam.id),
        courseId: String(exam.course_id),
        title: String(exam.title),
        titleBn: exam.title_bn ? String(exam.title_bn) : '',
        description: exam.description ? String(exam.description) : '',
        examType: String(exam.exam_type || 'practice'),
        moduleNumber: exam.module_number === null || exam.module_number === undefined ? null : Number(exam.module_number),
        topicName: String(exam.topic_name || ''),
        sourceLabel: String(exam.source_label || ''),
        durationMinutes: Number(exam.duration_minutes ?? 20),
        passMarkPercent: Number(exam.pass_mark_percent ?? 60),
        active: Number(exam.active ?? 1) === 1,
        questions,
      },
      attempts: attempts.map((a) => ({
        id: String(a.id),
        examId: String(a.exam_id),
        userId: String(a.user_id),
        scorePercent: Number(a.score_percent),
        passed: Number(a.passed) === 1,
        earnedMarks: Number(a.earned_marks),
        totalMarks: Number(a.total_marks),
        submittedAt: String(a.submitted_at),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to open exam.' });
  }
});

// Submit exam answers (server-side graded)
examsRouter.post('/exams/:examId/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { examId } = req.params;
    const user = req.user!;
    const db = getDb();
    const exam = await db.get<Record<string, unknown>>(
      'SELECT * FROM exams WHERE id = ?',
      [examId]
    );
    if (!exam) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }

    const staff = isStaff(req);
    if (req.user!.role === 'teacher' && !(await canManageCourse(req, String(exam.course_id)))) {
      res.status(403).json({ error: 'Teachers can only access exams for their assigned courses.' });
      return;
    }
    if (!staff) {
      if (Number(exam.active ?? 0) !== 1) {
        res.status(403).json({ error: 'This exam is closed.' });
        return;
      }
      const enrolled = await hasActiveEnrollment(user.uid, String(exam.course_id));
      if (!enrolled) {
        res.status(403).json({ error: 'Enrollment verification failed for this exam.' });
        return;
      }
    }

    const rawAnswers = (req.body as { answers?: unknown } | undefined)?.answers;
    if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
      res.status(400).json({ error: 'Answers must be provided as a question-to-option map.' });
      return;
    }
    const answers = rawAnswers as Record<string, unknown>;
    const qRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY order_index ASC',
      [examId]
    );
    if (qRows.length === 0) {
      res.status(400).json({ error: 'Exam has no questions configured.' });
      return;
    }

    const allowedQuestionIds = new Set(qRows.map((question) => String(question.id)));
    for (const [questionId, selectedIndex] of Object.entries(answers)) {
      const question = qRows.find((row) => String(row.id) === questionId);
      if (!question) {
        res.status(400).json({ error: 'Answers contain a question that does not belong to this exam.' });
        return;
      }
      const options = JSON.parse(String(question.options_json || '[]')) as unknown;
      if (!Array.isArray(options) || !Number.isInteger(selectedIndex) || (selectedIndex as number) < 0 || (selectedIndex as number) >= options.length) {
        res.status(400).json({ error: 'An answer contains an invalid option for its question.' });
        return;
      }
    }
    if (Object.keys(answers).length > allowedQuestionIds.size) {
      res.status(400).json({ error: 'Too many answers were submitted.' });
      return;
    }

    let totalMarks = 0;
    let earnedMarks = 0;
    const breakdown = qRows.map((q) => {
      const qid = String(q.id);
      const marks = Math.max(1, Number(q.marks ?? 1));
      const correctIndex = Number(q.correct_index);
      const selectedIndex = typeof answers[qid] === 'number' ? answers[qid] : -1;
      const isCorrect = selectedIndex === correctIndex;
      totalMarks += marks;
      if (isCorrect) earnedMarks += marks;
      return {
        questionId: qid,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: String(q.explanation || ''),
        marks,
      };
    });

    const scorePercent = totalMarks > 0 ? Math.round((earnedMarks / totalMarks) * 100) : 0;
    const passMark = Number(exam.pass_mark_percent ?? 60);
    const passed = scorePercent >= passMark;
    const attemptId = `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    await db.run(
      'INSERT INTO exam_attempts (id, exam_id, user_id, answers_json, score_percent, passed, earned_marks, total_marks, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [attemptId, examId, user.uid, JSON.stringify(answers), scorePercent, passed ? 1 : 0, earnedMarks, totalMarks, now]
    );

    res.status(201).json({
      attempt: {
        id: attemptId,
        examId,
        userId: user.uid,
        scorePercent,
        passed,
        earnedMarks,
        totalMarks,
        submittedAt: now,
      },
      breakdown,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit exam.' });
  }
});

async function ensureTeacherOwnsCourse(
  req: AuthenticatedRequest,
  res: { status: (code: number) => { json: (body: unknown) => void } },
  courseId: string
): Promise<boolean> {
  const db = getDb();
  const course = await db.get<{ instructor_id: string }>(
    'SELECT instructor_id FROM courses WHERE id = ? AND trashed = 0',
    [courseId]
  );
  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return false;
  }
  if (req.user?.role === 'teacher' && course.instructor_id !== req.user.uid) {
    res.status(403).json({ error: 'Teachers can only manage assessments for their assigned courses.' });
    return false;
  }
  return true;
}

async function ensureExamQuestionsEditable(
  res: { status: (code: number) => { json: (body: unknown) => void } },
  examId: string
): Promise<boolean> {
  const attempts = await getDb().get<{ total: number | string }>(
    'SELECT COUNT(*) AS total FROM exam_attempts WHERE exam_id = ?',
    [examId]
  );
  if (Number(attempts?.total || 0) > 0) {
    res.status(409).json({
      error: 'এই পরীক্ষায় শিক্ষার্থীর submission রয়েছে। ফলাফলের নির্ভরযোগ্যতা বজায় রাখতে প্রশ্ন যোগ, সম্পাদনা বা মুছে ফেলা বন্ধ। নতুন সংস্করণের জন্য আলাদা পরীক্ষা তৈরি করুন।',
      code: 'EXAM_QUESTIONS_LOCKED_AFTER_ATTEMPTS',
    });
    return false;
  }
  return true;
}

// Teacher/Admin exam CRUD
examsRouter.post(
  '/exams',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        courseId?: string;
        title?: string;
        titleBn?: string;
        description?: string;
        examType?: 'practice' | 'module_test' | 'model_test' | 'previous_question';
        moduleNumber?: number | null;
        topicName?: string;
        sourceLabel?: string;
        durationMinutes?: number;
        passMarkPercent?: number;
        active?: boolean;
        questions?: Array<{
          prompt: string;
          options: string[];
          correctIndex: number;
          explanation?: string;
          marks?: number;
        }>;
      };

      const courseId = (body.courseId || '').trim();
      const title = (body.title || '').trim();
      const examType = ['practice', 'module_test', 'model_test', 'previous_question'].includes(String(body.examType))
        ? String(body.examType) : 'practice';
      const moduleNumber = body.moduleNumber === null || body.moduleNumber === undefined || body.moduleNumber === 0
        ? null : Number(body.moduleNumber);
      const topicName = String(body.topicName || '').trim().slice(0, 160);
      const sourceLabel = String(body.sourceLabel || '').trim().slice(0, 160);
      if (!courseId || title.length < 3 || (moduleNumber !== null && (!Number.isInteger(moduleNumber) || moduleNumber < 1 || moduleNumber > 3))) {
        res.status(400).json({ error: 'courseId and exam title (min 3 chars) are required.' });
        return;
      }

      if (!(await ensureTeacherOwnsCourse(req, res, courseId))) return;

      const db = getDb();
      const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      if (!(await canManageCourse(req, courseId))) {
        res.status(403).json({ error: 'Teachers can only create exams for their assigned courses.' });
        return;
      }
      const examId = `exm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();

      await db.transaction(async (tx) => {
        await tx.run(
          'INSERT INTO exams (id, course_id, title, title_bn, description, exam_type, module_number, topic_name, source_label, duration_minutes, pass_mark_percent, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            examId,
            courseId,
            title,
            (body.titleBn || '').trim(),
            (body.description || '').trim(),
            examType,
            moduleNumber,
            topicName,
            sourceLabel,
            Math.max(5, Number(body.durationMinutes ?? 20)),
            Math.min(100, Math.max(10, Number(body.passMarkPercent ?? 60))),
            body.active === false ? 0 : 1,
            req.user!.email,
            now,
          ]
        );

        const qList = Array.isArray(body.questions) ? body.questions : [];
        for (let i = 0; i < qList.length; i += 1) {
          const q = qList[i];
          if (!q.prompt || !Array.isArray(q.options) || q.options.length < 2) continue;
          await tx.run(
            'INSERT INTO exam_questions (id, exam_id, prompt, options_json, correct_index, explanation, marks, order_index) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
              `eq-${Date.now()}-${i + 1}-${crypto.randomBytes(2).toString('hex')}`,
              examId,
              q.prompt.trim(),
              JSON.stringify(q.options),
              Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex ?? 0))),
              (q.explanation || '').trim(),
              Math.max(1, Number(q.marks ?? 1)),
              i + 1,
            ]
          );
        }
      });

      res.status(201).json({ id: examId, title, courseId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create exam.' });
    }
  }
);

examsRouter.put(
  '/exams/:examId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { examId } = req.params;
      const body = req.body as {
        title?: string;
        titleBn?: string;
        description?: string;
        durationMinutes?: number;
        passMarkPercent?: number;
        examType?: 'practice' | 'module_test' | 'model_test' | 'previous_question';
        moduleNumber?: number | null;
        topicName?: string;
        sourceLabel?: string;
      };
      const title = String(body.title || '').trim();
      const durationMinutes = Number(body.durationMinutes ?? 30);
      const passMarkPercent = Number(body.passMarkPercent ?? 40);
      if (title.length < 3 || title.length > 160 || !Number.isFinite(durationMinutes) ||
          durationMinutes < 1 || durationMinutes > 600 || !Number.isFinite(passMarkPercent) ||
          passMarkPercent < 0 || passMarkPercent > 100) {
        res.status(400).json({ error: 'Valid exam title, duration (1–600 minutes), and pass mark (0–100%) are required.' });
        return;
      }
      const db = getDb();
      const existing = await db.get<{ course_id: string }>('SELECT course_id FROM exams WHERE id = ?', [examId]);
      if (!existing) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, existing.course_id))) return;
      const examType = ['practice', 'module_test', 'model_test', 'previous_question'].includes(String(body.examType))
        ? String(body.examType) : 'practice';
      const moduleNumber = body.moduleNumber === null || body.moduleNumber === undefined || body.moduleNumber === 0
        ? null : Number(body.moduleNumber);
      if (moduleNumber !== null && (!Number.isInteger(moduleNumber) || moduleNumber < 1 || moduleNumber > 3)) {
        res.status(400).json({ error: 'Module number must be 1, 2, or 3.' });
        return;
      }
      await db.run(
        'UPDATE exams SET title = ?, title_bn = ?, description = ?, exam_type = ?, module_number = ?, topic_name = ?, source_label = ?, duration_minutes = ?, pass_mark_percent = ? WHERE id = ?',
        [title, String(body.titleBn || '').trim(), String(body.description || '').trim(),
          examType, moduleNumber, String(body.topicName || '').trim().slice(0, 160),
          String(body.sourceLabel || '').trim().slice(0, 160),
          Math.round(durationMinutes), Math.round(passMarkPercent), examId]
      );
      res.json({ id: examId, title });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update exam.' });
    }
  }
);

examsRouter.patch(
  '/exams/:examId/toggle',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { examId } = req.params;
      const db = getDb();
      const row = await db.get<{ active: number; course_id: string }>(
        'SELECT active, course_id FROM exams WHERE id = ?',
        [examId]
      );
      if (!row) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, row.course_id))) return;
      const next = Number(row.active) === 1 ? 0 : 1;
      await db.run('UPDATE exams SET active = ? WHERE id = ?', [next, examId]);
      res.json({ id: examId, active: next === 1 });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to toggle exam.' });
    }
  }
);

examsRouter.post(
  '/exams/:examId/questions',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { examId } = req.params;
      const body = req.body as {
        prompt?: string;
        options?: string[];
        correctIndex?: number;
        explanation?: string;
        marks?: number;
      };
      if (!body.prompt || !Array.isArray(body.options) || body.options.length < 2) {
        res.status(400).json({ error: 'Question prompt and at least 2 options are required.' });
        return;
      }
      const db = getDb();
      const examRow = await db.get<{ course_id: string }>('SELECT course_id FROM exams WHERE id = ?', [
        examId,
      ]);
      if (!examRow) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, examRow.course_id))) return;
      if (!(await ensureExamQuestionsEditable(res, examId))) return;


      const countRow = await db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM exam_questions WHERE exam_id = ?',
        [examId]
      );
      const qId = `eq-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      await db.run(
        'INSERT INTO exam_questions (id, exam_id, prompt, options_json, correct_index, explanation, marks, order_index) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          qId,
          examId,
          body.prompt.trim(),
          JSON.stringify(body.options),
          Math.max(0, Math.min(body.options.length - 1, Number(body.correctIndex ?? 0))),
          (body.explanation || '').trim(),
          Math.max(1, Number(body.marks ?? 1)),
          Number(countRow?.cnt ?? 0) + 1,
        ]
      );
      res.status(201).json({ id: qId, examId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add question.' });
    }
  }
);

examsRouter.put(
  '/exams/:examId/questions/:questionId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { examId, questionId } = req.params;
      const body = req.body as {
        prompt?: string;
        options?: string[];
        correctIndex?: number;
        explanation?: string;
        marks?: number;
      };
      const prompt = String(body.prompt || '').trim();
      const options = Array.isArray(body.options) ? body.options.map((option) => String(option).trim()) : [];
      const correctIndex = Number(body.correctIndex ?? 0);
      const marks = Number(body.marks ?? 1);
      if (prompt.length < 3 || options.length < 2 || options.length > 6 || options.some((option) => !option) ||
          !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length ||
          !Number.isFinite(marks) || marks < 1 || marks > 100) {
        res.status(400).json({ error: 'Provide a question, 2–6 non-empty options, a valid correct answer, and marks from 1–100.' });
        return;
      }
      const db = getDb();
      const exam = await db.get<{ course_id: string }>('SELECT course_id FROM exams WHERE id = ?', [examId]);
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, exam.course_id))) return;
      if (!(await ensureExamQuestionsEditable(res, examId))) return;
      const question = await db.get<{ id: string }>(
        'SELECT id FROM exam_questions WHERE id = ? AND exam_id = ?',
        [questionId, examId]
      );
      if (!question) {
        res.status(404).json({ error: 'Question not found in this exam.' });
        return;
      }
      await db.run(
        'UPDATE exam_questions SET prompt = ?, options_json = ?, correct_index = ?, explanation = ?, marks = ? WHERE id = ? AND exam_id = ?',
        [prompt, JSON.stringify(options), correctIndex, String(body.explanation || '').trim(), Math.round(marks), questionId, examId]
      );
      res.json({ id: questionId, examId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update question.' });
    }
  }
);

examsRouter.delete(
  '/exams/:examId/questions/:questionId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { examId, questionId } = req.params;
      const db = getDb();
      const exam = await db.get<{ course_id: string }>('SELECT course_id FROM exams WHERE id = ?', [examId]);
      if (!exam) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, exam.course_id))) return;
      if (!(await ensureExamQuestionsEditable(res, examId))) return;
      const question = await db.get<{ id: string }>(
        'SELECT id FROM exam_questions WHERE id = ? AND exam_id = ?',
        [questionId, examId]
      );
      if (!question) {
        res.status(404).json({ error: 'Question not found in this exam.' });
        return;
      }
      const count = await db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM exam_questions WHERE exam_id = ?',
        [examId]
      );
      if (Number(count?.cnt ?? 0) <= 1) {
        res.status(409).json({ error: 'An exam must keep at least one question. Add another question before deleting this one.' });
        return;
      }
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM exam_questions WHERE id = ? AND exam_id = ?', [questionId, examId]);
        const remaining = await tx.all<{ id: string }>(
          'SELECT id FROM exam_questions WHERE exam_id = ? ORDER BY order_index ASC, id ASC',
          [examId]
        );
        for (let index = 0; index < remaining.length; index += 1) {
          await tx.run('UPDATE exam_questions SET order_index = ? WHERE id = ?', [index + 1, remaining[index].id]);
        }
      });
      res.json({ id: questionId, examId, deleted: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete question.' });
    }
  }
);

// Assignments
examsRouter.get('/courses/:courseId/assignments', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { courseId } = req.params;
    const staff = isStaff(req);
    if (req.user!.role === 'teacher' && !(await canManageCourse(req, courseId))) {
      res.status(403).json({ error: 'Teachers can only access assignments for their assigned courses.' });
      return;
    }
    if (!staff) {
      const enrolled = await hasActiveEnrollment(req.user!.uid, courseId);
      if (!enrolled) {
        res.status(403).json({ error: 'Enrollment required to access course assignments.' });
        return;
      }
    }
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT a.*, l.title AS lesson_title FROM assignments a LEFT JOIN lessons l ON l.id = a.lesson_id WHERE a.course_id = ? AND a.active = 1 ORDER BY a.created_at DESC`,
      [courseId]
    );
    const subs = await db.all<Record<string, unknown>>(
      'SELECT * FROM assignment_submissions WHERE user_id = ?',
      [req.user!.uid]
    );
    const subsByAsg = new Map(subs.map((s) => [String(s.assignment_id), s]));

    res.json({
      assignments: rows.map((r) => {
        const sub = subsByAsg.get(String(r.id));
        return {
          id: String(r.id),
          courseId: String(r.course_id),
          lessonId: r.lesson_id ? String(r.lesson_id) : null,
          lessonTitle: r.lesson_title ? String(r.lesson_title) : '',
          title: String(r.title),
          instructions: String(r.instructions),
          dueDate: String(r.due_date || ''),
          maxMarks: Number(r.max_marks ?? 100),
          active: Number(r.active ?? 1) === 1,
          mySubmission: sub
            ? {
                id: String(sub.id),
                submissionText: String(sub.submission_text),
                attachmentUrl: String(sub.attachment_url || ''),
                grade: sub.grade === null || sub.grade === undefined ? null : Number(sub.grade),
                feedback: String(sub.feedback || ''),
                status: String(sub.status),
                submittedAt: String(sub.submitted_at),
              }
            : null,
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load assignments.' });
  }
});

examsRouter.post('/assignments/:assignmentId/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { assignmentId } = req.params;
    const user = req.user!;
    const db = getDb();
    const asg = await db.get<Record<string, unknown>>(
      'SELECT * FROM assignments WHERE id = ? AND active = 1',
      [assignmentId]
    );
    if (!asg) {
      res.status(404).json({ error: 'Assignment not found or closed.' });
      return;
    }

    if (!isStaff(req)) {
      const enrolled = await hasActiveEnrollment(user.uid, String(asg.course_id));
      if (!enrolled) {
        res.status(403).json({ error: 'Active course enrollment required to submit assignment.' });
        return;
      }
    }

    const body = req.body as { submissionText?: string; attachmentUrl?: string };
    const text = (body.submissionText || '').trim();
    if (text.length < 10) {
      res.status(400).json({ error: 'Submission response must be at least 10 characters.' });
      return;
    }

    const attachmentUrl = (body.attachmentUrl || '').trim();
    if (attachmentUrl && !/^(\/(?!\/)|https?:\/\/)/i.test(attachmentUrl)) {
      res.status(400).json({ error: 'Attachment URL must start with https://, http://, or /' });
      return;
    }

    const id = `sub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO assignment_submissions (id, assignment_id, user_id, submission_text, attachment_url, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, assignmentId, user.uid, text, attachmentUrl, 'submitted', now]
    );

    res.status(201).json({ id, assignmentId, status: 'submitted', submittedAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit assignment.' });
  }
});


examsRouter.get('/question-bank', requireAuth, requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const courseId = String(req.query.courseId || '').trim();
    if (!courseId) {
      res.status(400).json({ error: 'courseId is required.' });
      return;
    }
    if (!(await ensureTeacherOwnsCourse(req, res, courseId))) return;
    const rows = await getDb().all<Record<string, unknown>>(
      'SELECT id, course_id, topic_name, prompt, options_json, correct_index, explanation, marks, created_at FROM question_bank WHERE course_id = ? ORDER BY topic_name, created_at DESC',
      [courseId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ questions: rows.map((row) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      topicName: String(row.topic_name || ''),
      prompt: String(row.prompt),
      options: JSON.parse(String(row.options_json || '[]')),
      correctIndex: Number(row.correct_index),
      explanation: String(row.explanation || ''),
      marks: Number(row.marks || 1),
      createdAt: String(row.created_at),
    })) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load question bank.' });
  }
});

examsRouter.post('/question-bank', requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      courseId?: string; topicName?: string; prompt?: string; options?: string[];
      correctIndex?: number; explanation?: string; marks?: number;
    };
    const courseId = String(body.courseId || '').trim();
    const prompt = String(body.prompt || '').trim();
    const options = Array.isArray(body.options) ? body.options.map((item) => String(item).trim()) : [];
    const correctIndex = Number(body.correctIndex ?? 0);
    const marks = Number(body.marks ?? 1);
    if (!courseId || prompt.length < 3 || options.length < 2 || options.length > 6 ||
        options.some((item) => !item) || !Number.isInteger(correctIndex) ||
        correctIndex < 0 || correctIndex >= options.length ||
        !Number.isInteger(marks) || marks < 1 || marks > 100) {
      res.status(400).json({ error: 'Provide a course, question, 2–6 options, a valid correct answer, and marks from 1–100.' });
      return;
    }
    const db = getDb();
    const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    if (!(await ensureTeacherOwnsCourse(req, res, courseId))) return;
    const id = `qb-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO question_bank (id, course_id, topic_name, prompt, options_json, correct_index, explanation, marks, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, courseId, String(body.topicName || '').trim().slice(0, 160), prompt, JSON.stringify(options),
        correctIndex, String(body.explanation || '').trim().slice(0, 5000), marks, req.user!.email, now]
    );
    res.status(201).json({ id, courseId, prompt, createdAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save question to bank.' });
  }
});

examsRouter.post('/exams/:examId/questions/from-bank', requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const ids = Array.isArray((req.body as { questionIds?: unknown[] }).questionIds)
      ? [...new Set((req.body as { questionIds: unknown[] }).questionIds.map((id) => String(id).trim()).filter(Boolean))]
      : [];
    if (ids.length < 1 || ids.length > 100) {
      res.status(400).json({ error: 'Select between 1 and 100 question-bank items.' });
      return;
    }
    const db = getDb();
    const examId = req.params.examId;
    const exam = await db.get<{ course_id: string }>('SELECT course_id FROM exams WHERE id = ?', [examId]);
    if (!exam) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }
    if (!(await ensureTeacherOwnsCourse(req, res, exam.course_id))) return;
    if (!(await ensureExamQuestionsEditable(res, examId))) return;
    const rows = await db.all<Record<string, unknown>>(
      `SELECT id, prompt, options_json, correct_index, explanation, marks
       FROM question_bank WHERE course_id = ? AND id IN (${ids.map(() => '?').join(', ')})`,
      [exam.course_id, ...ids]
    );
    if (rows.length !== ids.length) {
      res.status(400).json({ error: 'Every selected question must belong to this exam course.' });
      return;
    }
    const count = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM exam_questions WHERE exam_id = ?', [examId]);
    const firstOrder = Number(count?.cnt || 0);
    await db.transaction(async (tx) => {
      for (const [index, row] of rows.entries()) {
        await tx.run(
          'INSERT INTO exam_questions (id, exam_id, prompt, options_json, correct_index, explanation, marks, order_index) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [`eq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${index}`, examId,
            String(row.prompt), String(row.options_json), Number(row.correct_index),
            String(row.explanation || ''), Number(row.marks || 1), firstOrder + index + 1]
        );
      }
    });
    res.status(201).json({ examId, added: rows.length });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add selected questions.' });
  }
});

examsRouter.post(
  '/assignments',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        courseId?: string;
        title?: string;
        instructions?: string;
        dueDate?: string;
        maxMarks?: number;
        lessonId?: string | null;
      };
      if (!body.courseId || !body.title || !body.instructions) {
        res.status(400).json({ error: 'courseId, title, and instructions are required.' });
        return;
      }
      const db = getDb();
      const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [body.courseId.trim()]);
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, body.courseId.trim()))) return;
      const lessonId = String(body.lessonId || '').trim() || null;
      if (lessonId) {
        const lesson = await db.get<{ id: string }>('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, body.courseId.trim()]);
        if (!lesson) {
          res.status(400).json({ error: 'Selected lesson must belong to the chosen course.' });
          return;
        }
      }

      const id = `asg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      await db.run(
        'INSERT INTO assignments (id, course_id, lesson_id, title, instructions, due_date, max_marks, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        [
          id,
          body.courseId.trim(),
          lessonId,
          body.title.trim(),
          body.instructions.trim(),
          (body.dueDate || '').trim(),
          Math.max(10, Number(body.maxMarks ?? 100)),
          req.user!.email,
          now,
        ]
      );
      res.status(201).json({ id, title: body.title.trim() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create assignment.' });
    }
  }
);

examsRouter.put(
  '/assignments/:assignmentId',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as { courseId?: string; lessonId?: string | null; title?: string; instructions?: string; dueDate?: string; maxMarks?: number };
      const courseId = String(body.courseId || '').trim();
      const title = String(body.title || '').trim();
      const instructions = String(body.instructions || '').trim();
      const maxMarks = Number(body.maxMarks ?? 100);
      if (!courseId || title.length < 3 || instructions.length < 5 || !Number.isFinite(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
        res.status(400).json({ error: 'Valid course, title, instructions and maximum marks are required.' });
        return;
      }
      const db = getDb();
      const existing = await db.get<{ id: string; course_id: string; lesson_id: string | null }>('SELECT id, course_id, lesson_id FROM assignments WHERE id = ?', [req.params.assignmentId]);
      if (!existing) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, existing.course_id))) return;
      if (!(await ensureTeacherOwnsCourse(req, res, courseId))) return;
      const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      const lessonId = body.lessonId === undefined
        ? (existing.course_id === courseId ? existing.lesson_id : null)
        : (String(body.lessonId || '').trim() || null);
      if (lessonId) {
        const lesson = await db.get<{ id: string }>('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]);
        if (!lesson) {
          res.status(400).json({ error: 'Selected lesson must belong to the chosen course.' });
          return;
        }
      }
      await db.run(
        'UPDATE assignments SET course_id = ?, lesson_id = ?, title = ?, instructions = ?, due_date = ?, max_marks = ? WHERE id = ?',
        [courseId, lessonId, title, instructions, String(body.dueDate || '').trim(), Math.round(maxMarks), req.params.assignmentId]
      );
      res.json({ id: req.params.assignmentId, title });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update assignment.' });
    }
  }
);

examsRouter.patch(
  '/submissions/:submissionId/grade',
  requireRole('teacher', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { submissionId } = req.params;
      const body = req.body as { grade?: number; feedback?: string };
      const grade = Number(body.grade ?? 0);
      const feedback = String(body.feedback || '').trim();
      if (!Number.isFinite(grade) || grade < 0 || grade > 1000 || feedback.length > 5000) {
        res.status(400).json({ error: 'Invalid numeric grade.' });
        return;
      }

      const db = getDb();
      const subRow = await db.get<{ course_id: string; max_marks: number }>(
        `SELECT a.course_id, a.max_marks
         FROM assignment_submissions s
         INNER JOIN assignments a ON s.assignment_id = a.id
         WHERE s.id = ?`,
        [submissionId]
      );
      if (!subRow) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }
      if (grade > Number(subRow.max_marks ?? 100)) {
        res.status(400).json({ error: `Grade cannot exceed the assignment maximum of ${Number(subRow.max_marks ?? 100)}.` });
        return;
      }
      if (!(await ensureTeacherOwnsCourse(req, res, subRow.course_id))) return;

      const now = new Date().toISOString();
      await db.run(
        "UPDATE assignment_submissions SET grade = ?, feedback = ?, status = 'graded', graded_at = ? WHERE id = ?",
        [grade, feedback, now, submissionId]
      );
      res.json({ id: submissionId, grade, status: 'graded', gradedAt: now });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to grade submission.' });
    }
  }
);
