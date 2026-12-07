import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const liveClassroomRouter = Router();

const SIGNAL_TYPES = new Set(['offer', 'answer', 'ice-candidate', 'chat', 'mute-state', 'leave']);
const MAX_SIGNAL_BYTES = 16 * 1024;

async function getClassAccess(classId: string, req: AuthenticatedRequest) {
  const db = getDb();
  const liveClass = await db.get<Record<string, unknown>>(
    'SELECT * FROM live_classes WHERE id = ?',
    [classId]
  );
  if (!liveClass) return { error: 'not_found' as const };
  const user = req.user!;
  // Staff authorization must use the immutable account UID only. Display names
  // are editable and may collide, so legacy classes without instructor_id fail closed.
  const isStaff = user.role === 'admin' || (
    user.role === 'teacher' && String(liveClass.instructor_id || '') === user.uid
  );
  if (isStaff) return { liveClass, staff: true as const };
  if (user.role !== 'student') return { error: 'forbidden' as const };
  const batchId = String(liveClass.batch_id || '');
  const courseId = String(liveClass.course_id || '');
  if (!batchId || !courseId) return { error: 'not_assigned' as const };
  const activeBatch = await db.get<{ id: string }>(
    'SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.published = 1 AND c.trashed = 0',
    [batchId, courseId]
  );
  if (!activeBatch) return { error: 'not_assigned' as const };
  const enrollment = await db.get<{ id: string }>(
    "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND batch_id = ? AND status IN ('active', 'completed')",
    [user.uid, courseId, batchId]
  );
  if (!enrollment) return { error: 'forbidden' as const };
  return { liveClass, staff: false as const };
}

liveClassroomRouter.post('/:classId/start', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'You cannot start this classroom.' });
      return;
    }
    if (!access.staff) {
      res.status(403).json({ error: 'Only the assigned teacher or an admin can start a classroom.' });
      return;
    }
    if (!access.liveClass.course_id || !access.liveClass.batch_id) {
      res.status(409).json({ error: 'Assign this live class to a course and batch before starting it.' });
      return;
    }
    const now = new Date().toISOString();
    await getDb().run(
      "UPDATE live_classes SET active = 1, class_mode = 'p2p' WHERE id = ?",
      [req.params.classId]
    );
    res.json({ classId: req.params.classId, status: 'live', startedAt: now, mode: 'p2p' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to start classroom.' });
  }
});

liveClassroomRouter.post('/:classId/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      const status = access.error === 'not_found' ? 404 : access.error === 'not_assigned' ? 409 : 403;
      res.status(status).json({ error: access.error === 'not_assigned' ? 'This class has no assigned course batch.' : 'You are not allowed to join this classroom.' });
      return;
    }
    if (Number(access.liveClass.active ?? 0) !== 1 || String(access.liveClass.class_mode || '') !== 'p2p') {
      res.status(409).json({ error: 'This classroom is not live yet.' });
      return;
    }
    const db = getDb();
    const uid = req.user!.uid;
    const now = new Date().toISOString();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    // Claim the student's single active-room slot and create membership atomically.
    // The primary key on user_id makes simultaneous joins to two rooms race-safe on MySQL and SQLite.
    const joinResult = await db.transaction(async (tx) => {
      await tx.run(
        'UPDATE live_classroom_members SET left_at = ? WHERE user_id = ? AND left_at IS NULL AND last_seen_at < ?',
        [now, uid, staleBefore]
      );
      let claimedLock = false;
      if (req.user!.role === 'student') {
        // Membership is the authoritative fallback if an older deployment or
        // interrupted request left the lock table out of sync.
        const activeOtherRoom = await tx.get<{ live_class_id: string }>(
          'SELECT m.live_class_id FROM live_classroom_members m INNER JOIN live_classes lc ON lc.id = m.live_class_id WHERE m.user_id = ? AND m.live_class_id <> ? AND m.left_at IS NULL AND m.last_seen_at >= ? AND lc.active = 1 LIMIT 1',
          [uid, req.params.classId, staleBefore]
        );
        if (activeOtherRoom) {
          return { blocked: true as const, full: false as const };
        }
        await tx.run(
          'DELETE FROM live_classroom_student_locks WHERE user_id = ? AND NOT EXISTS (SELECT 1 FROM live_classroom_members m INNER JOIN live_classes lc ON lc.id = m.live_class_id WHERE m.user_id = live_classroom_student_locks.user_id AND m.live_class_id = live_classroom_student_locks.live_class_id AND m.left_at IS NULL AND m.last_seen_at >= ? AND lc.active = 1)',
          [uid, staleBefore]
        );
        let lock = await tx.get<{ live_class_id: string }>(
          'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ?',
          [uid]
        );
        if (lock && lock.live_class_id !== req.params.classId) {
          return { blocked: true as const, full: false as const };
        }
        if (!lock) {
          try {
            await tx.run(
              'INSERT INTO live_classroom_student_locks (user_id, live_class_id, created_at) VALUES (?, ?, ?)',
              [uid, req.params.classId, now]
            );
            claimedLock = true;
          } catch (insertError) {
            // A concurrent request may have won the unique user_id claim.
            const currentLock = await tx.get<{ live_class_id: string }>(
              db.client === 'mysql'
                ? 'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ? FOR UPDATE'
                : 'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ?',
              [uid]
            );
            if (!currentLock) throw insertError;
            if (currentLock.live_class_id !== req.params.classId) {
              return { blocked: true as const, full: false as const };
            }
          }
        }
      }
      const existing = await tx.get<{ uid: string; left_at: string | null }>(
        'SELECT uid, left_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ?',
        [req.params.classId, uid]
      );
      if (!existing) {
        // Reclaim seats from disconnected participants before enforcing the room limit.
        await tx.run(
          'UPDATE live_classroom_members SET left_at = ? WHERE live_class_id = ? AND left_at IS NULL AND last_seen_at < ?',
          [now, req.params.classId, staleBefore]
        );
        await tx.run(
          'DELETE FROM live_classroom_student_locks WHERE live_class_id = ? AND NOT EXISTS (SELECT 1 FROM live_classroom_members m WHERE m.user_id = live_classroom_student_locks.user_id AND m.live_class_id = live_classroom_student_locks.live_class_id AND m.left_at IS NULL)',
          [req.params.classId]
        );
        const activeCount = await tx.get<{ total: number }>(
          'SELECT COUNT(*) AS total FROM live_classroom_members WHERE live_class_id = ? AND left_at IS NULL',
          [req.params.classId]
        );
        if (Number(activeCount?.total || 0) >= 6) {
          if (claimedLock) {
            await tx.run('DELETE FROM live_classroom_student_locks WHERE user_id = ? AND live_class_id = ?', [uid, req.params.classId]);
          }
          return { blocked: false as const, full: true as const };
        }
      }
      if (existing) {
        await tx.run(
          'UPDATE live_classroom_members SET joined_at = ?, left_at = NULL, last_seen_at = ? WHERE live_class_id = ? AND user_id = ?',
          [now, now, req.params.classId, uid]
        );
      } else {
        await tx.run(
          'INSERT INTO live_classroom_members (uid, live_class_id, user_id, display_name, role, joined_at, last_seen_at, left_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
          [`lcm-${crypto.randomUUID()}`, req.params.classId, uid, req.user!.displayName, req.user!.role, now, now]
        );
      }
      if (!existing || existing.left_at !== null) {
        // Notify existing participants on both first join and a genuine rejoin.
        await tx.run(
          'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
          [`lcs-${crypto.randomUUID()}`, req.params.classId, uid, 'peer-joined', JSON.stringify({ userId: uid, displayName: req.user!.displayName, role: req.user!.role }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
        );
      }
      return { blocked: false as const, full: false as const };
    });
    if (joinResult.blocked) {
      res.status(409).json({ error: 'আপনি ইতিমধ্যে অন্য একটি লাইভ ক্লাসে যুক্ত আছেন। আগে সেই ক্লাস থেকে Leave করুন, তারপর এই ক্লাসে যোগ দিন।' });
      return;
    }
    if (joinResult.full) {
      res.status(409).json({ error: 'This cPanel peer-to-peer classroom supports up to 6 connected participants. Use the institution media server for larger classes.' });
      return;
    }
    const peers = await db.all<{ user_id: string; display_name: string; role: string }>(
      'SELECT user_id, display_name, role FROM live_classroom_members WHERE live_class_id = ? AND user_id <> ? AND left_at IS NULL ORDER BY joined_at ASC',
      [req.params.classId, uid]
    );
    res.json({
      classId: req.params.classId,
      self: { userId: uid, displayName: req.user!.displayName, role: req.user!.role },
      peers,
      mode: 'p2p',
      signaling: 'https-polling',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to join classroom.' });
  }
});

liveClassroomRouter.post('/:classId/signals', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const body = req.body as { type?: string; toUserId?: string; payload?: unknown };
    const type = String(body.type || '');
    if (!SIGNAL_TYPES.has(type)) {
      res.status(400).json({ error: 'Unsupported classroom signal type.' });
      return;
    }
    const payloadJson = JSON.stringify(body.payload ?? {});
    if (Buffer.byteLength(payloadJson, 'utf8') > MAX_SIGNAL_BYTES) {
      res.status(413).json({ error: 'Classroom signal payload is too large.' });
      return;
    }
    const db = getDb();
    const sender = await db.get<{ uid: string }>(
      'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
      [req.params.classId, req.user!.uid]
    );
    if (!sender) {
      res.status(403).json({ error: 'Join the classroom before sending signals.' });
      return;
    }
    const toUserId = body.toUserId ? String(body.toUserId) : null;
    if (toUserId) {
      const recipient = await db.get<{ uid: string }>(
        'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
        [req.params.classId, toUserId]
      );
      if (!recipient) {
        res.status(404).json({ error: 'Classroom recipient is not connected.' });
        return;
      }
    }
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, toUserId, type, payloadJson, now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
    );
    res.status(202).json({ accepted: true, createdAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to send classroom signal.' });
  }
});

liveClassroomRouter.get('/:classId/signals', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const db = getDb();
    const member = await db.get<{ uid: string }>(
      'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
      [req.params.classId, req.user!.uid]
    );
    if (!member) {
      res.status(403).json({ error: 'Join the classroom before receiving signals.' });
      return;
    }
    const after = typeof req.query.after === 'string' && !Number.isNaN(Date.parse(req.query.after))
      ? new Date(req.query.after).toISOString()
      : new Date(Date.now() - 60 * 1000).toISOString();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT uid, from_user_id, to_user_id, signal_type, payload_json, created_at FROM live_classroom_signals WHERE live_class_id = ? AND from_user_id <> ? AND (to_user_id IS NULL OR to_user_id = ?) AND created_at >= ? AND expires_at > ? ORDER BY created_at ASC LIMIT 100',
      [req.params.classId, req.user!.uid, req.user!.uid, after, new Date().toISOString()]
    );
    const now = new Date().toISOString();
    await db.run(
      'UPDATE live_classroom_members SET last_seen_at = ? WHERE live_class_id = ? AND user_id = ?',
      [now, req.params.classId, req.user!.uid]
    );
    res.json({
      signals: rows.map((row) => {
        let payload: unknown = {};
        try { payload = JSON.parse(String(row.payload_json || '{}')); } catch { payload = {}; }
        return { id: String(row.uid), fromUserId: String(row.from_user_id), toUserId: row.to_user_id ? String(row.to_user_id) : null, type: String(row.signal_type), payload, createdAt: String(row.created_at) };
      }),
      serverTime: now,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to retrieve classroom signals.' });
  }
});

liveClassroomRouter.post('/:classId/leave', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const now = new Date().toISOString();
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.run(
        'UPDATE live_classroom_members SET left_at = ?, last_seen_at = ? WHERE live_class_id = ? AND user_id = ?',
        [now, now, req.params.classId, req.user!.uid]
      );
      await tx.run(
        'DELETE FROM live_classroom_student_locks WHERE user_id = ? AND live_class_id = ?',
        [req.user!.uid, req.params.classId]
      );
      await tx.run(
        'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
        [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, 'peer-left', JSON.stringify({ userId: req.user!.uid }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
      );
    });
    res.json({ left: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to leave classroom.' });
  }
});

liveClassroomRouter.post('/:classId/end', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    if (!access.staff) {
      res.status(403).json({ error: 'Only the assigned teacher or admin can end this classroom.' });
      return;
    }
    const now = new Date().toISOString();
    const db = getDb();
    await db.run(
      'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
      [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, 'class-ended', JSON.stringify({ endedBy: req.user!.uid, endedAt: now }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
    );
    await db.transaction(async (tx) => {
      await tx.run("UPDATE live_classes SET active = 0 WHERE id = ?", [req.params.classId]);
      // Release student room claims while keeping membership pollable for class-ended.
      await tx.run('DELETE FROM live_classroom_student_locks WHERE live_class_id = ?', [req.params.classId]);
    });
    // Keep members pollable so clients can receive class-ended, then leave normally.
    res.json({ classId: req.params.classId, status: 'ended', endedAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to end classroom.' });
  }
});
