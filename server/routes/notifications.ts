import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';

export const notificationsRouter = Router();

const notificationRoles = ['student', 'guardian', 'teacher', 'branch_manager', 'employee', 'admin'] as const;

notificationsRouter.get(
  '/',
  requireRole(...notificationRoles),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const lang = String(req.query.lang || 'bn') === 'en' ? 'en' : 'bn';
      const nowIso = new Date().toISOString();
      const rows = await db.all<Record<string, unknown>>(
        `SELECT n.id, n.title_bn, n.title_en, n.message_bn, n.message_en, n.target_view, n.created_at
         FROM user_notifications n
         INNER JOIN live_classes lc ON lc.id = n.related_id
           AND lc.scheduled_iso = n.related_schedule AND lc.active = 1
         WHERE n.user_id = ? AND n.read_at IS NULL AND lc.scheduled_iso > ?
         ORDER BY n.created_at DESC, n.id DESC LIMIT 50`,
        [req.user!.uid, nowIso]
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        notifications: rows.map((row) => ({
          id: `live-reminder-${String(row.id)}`,
          title: String(lang === 'bn' ? row.title_bn || '' : row.title_en || ''),
          message: String(lang === 'bn' ? row.message_bn || '' : row.message_en || ''),
          createdAtLabel: new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
            dateStyle: 'medium', timeStyle: 'short',
          }).format(new Date(String(row.created_at || ''))),
          targetRoles: [req.user!.role],
          targetView: String(row.target_view || '') || undefined,
        })),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load notifications.' });
    }
  }
);

notificationsRouter.patch(
  '/:notificationId/read',
  requireRole(...notificationRoles),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const notificationId = String(req.params.notificationId || '').trim();
      const result = await db.run(
        'UPDATE user_notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL',
        [new Date().toISOString(), notificationId, req.user!.uid]
      );
      res.json({ id: notificationId, read: result.changes > 0 });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to mark notification as read.' });
    }
  }
);

notificationsRouter.post(
  '/read-all',
  requireRole(...notificationRoles),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const result = await db.run(
        'UPDATE user_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL',
        [new Date().toISOString(), req.user!.uid]
      );
      res.json({ read: result.changes });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to mark notifications as read.' });
    }
  }
);
