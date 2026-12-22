import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export const adminAssignmentsRouter = Router();

// Admin assignment CRUD. Existing submissions are preserved; assignments with history
// can be deactivated but cannot be permanently deleted.
adminAssignmentsRouter.post('/assignments', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { courseId?: string; lessonId?: string | null; title?: string; instructions?: string; dueDate?: string; maxMarks?: number; active?: boolean };
    const courseId = String(body.courseId || '').trim();
    const title = String(body.title || '').trim();
    const instructions = String(body.instructions || '').trim();
    const dueDate = String(body.dueDate || '').trim();
    const maxMarks = Number(body.maxMarks ?? 100);
    if (!courseId || !title || title.length > 255 || !instructions || instructions.length > 20000 ||
        dueDate.length > 64 || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
      res.status(400).json({ error: 'Course, title, instructions and valid marks (1–1000) are required.' }); return;
    }
    const db = getDb();
    const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
    if (!course) { res.status(400).json({ error: 'Selected course does not exist or is archived.' }); return; }
    const lessonId = String(body.lessonId || '').trim();
    if (lessonId && !(await db.get('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]))) {
      res.status(400).json({ error: 'Selected lesson does not belong to this course.' }); return;
    }
    const id = `asgn-${Date.now()}-${randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO assignments (id, course_id, lesson_id, title, instructions, due_date, max_marks, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, courseId, lessonId || null, title, instructions, dueDate, maxMarks, body.active === false ? 0 : 1, req.user!.uid, now]
    );
    await db.run('INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${randomBytes(3).toString('hex')}`, req.user!.email, req.user!.role, 'assignment_created', `Created assignment: ${title}`, now]);
    res.status(201).json({ id });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create assignment.' }); }
});

adminAssignmentsRouter.put('/assignments/:assignmentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { courseId?: string; lessonId?: string | null; title?: string; instructions?: string; dueDate?: string; maxMarks?: number; active?: boolean };
    const courseId = String(body.courseId || '').trim();
    const title = String(body.title || '').trim();
    const instructions = String(body.instructions || '').trim();
    const dueDate = String(body.dueDate || '').trim();
    const maxMarks = Number(body.maxMarks ?? 100);
    if (!courseId || !title || title.length > 255 || !instructions || instructions.length > 20000 ||
        dueDate.length > 64 || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
      res.status(400).json({ error: 'Course, title, instructions and valid marks (1–1000) are required.' }); return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string }>('SELECT id FROM assignments WHERE id = ?', [req.params.assignmentId]);
    if (!existing) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    if (!(await db.get('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]))) {
      res.status(400).json({ error: 'Selected course does not exist or is archived.' }); return;
    }
    const lessonId = String(body.lessonId || '').trim();
    if (lessonId && !(await db.get('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]))) {
      res.status(400).json({ error: 'Selected lesson does not belong to this course.' }); return;
    }
    const highestGrade = await db.get<{ highest: number | null }>(
      'SELECT MAX(grade) AS highest FROM assignment_submissions WHERE assignment_id = ?', [req.params.assignmentId]
    );
    if (highestGrade?.highest !== null && highestGrade?.highest !== undefined && maxMarks < Number(highestGrade.highest)) {
      res.status(409).json({ error: 'পূর্ণ নম্বর ইতিমধ্যে দেওয়া সর্বোচ্চ নম্বরের চেয়ে কম হতে পারবে না।' }); return;
    }
    await db.run('UPDATE assignments SET course_id = ?, lesson_id = ?, title = ?, instructions = ?, due_date = ?, max_marks = ?, active = ? WHERE id = ?',
      [courseId, lessonId || null, title, instructions, dueDate, maxMarks, body.active === false ? 0 : 1, req.params.assignmentId]);
    res.json({ id: req.params.assignmentId });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update assignment.' }); }
});

adminAssignmentsRouter.patch('/assignments/:assignmentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { active?: boolean };
    if (typeof body.active !== 'boolean') { res.status(400).json({ error: 'active must be true or false.' }); return; }
    const result = await getDb().run('UPDATE assignments SET active = ? WHERE id = ?', [body.active ? 1 : 0, req.params.assignmentId]);
    if (result.changes !== 1) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    res.json({ id: req.params.assignmentId, active: body.active });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to change assignment status.' }); }
});

adminAssignmentsRouter.delete('/assignments/:assignmentId', requireAdminPin, async (req, res) => {
  try {
    const db = getDb();
    const existing = await db.get<{ id: string }>('SELECT id FROM assignments WHERE id = ?', [req.params.assignmentId]);
    if (!existing) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    const submissions = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM assignment_submissions WHERE assignment_id = ?', [req.params.assignmentId]);
    if (Number(submissions?.count || 0) > 0) {
      res.status(409).json({ error: 'এই অ্যাসাইনমেন্টে শিক্ষার্থীর জমা আছে। ইতিহাস রক্ষায় এটি মুছে ফেলা যাবে না; নিষ্ক্রিয় করুন।' }); return;
    }
    await db.run('DELETE FROM assignments WHERE id = ?', [req.params.assignmentId]);
    res.json({ deleted: req.params.assignmentId });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete assignment.' }); }
});


/** Database-backed Admin Analytics Overview trend series. */
