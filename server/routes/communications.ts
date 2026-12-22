import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';

export const communicationsAdminRouter = Router();
communicationsAdminRouter.use(requireRole('admin'), requireAdminPin);

type Channel = 'sms' | 'email' | 'both';
type Audience = 'all_students' | 'course' | 'batch' | 'branch' | 'selected';

function cleanCampaign(body: Record<string, unknown>) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const channel = body.channel as Channel;
  const audienceType = body.audienceType as Audience;
  const audienceFilter = typeof body.audienceFilter === 'string' ? body.audienceFilter.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const messageBody = typeof body.messageBody === 'string' ? body.messageBody.trim() : '';
  const htmlBody = typeof body.htmlBody === 'string' ? body.htmlBody : '';
  const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : '';
  if (title.length < 3 || title.length > 160 ||
      !['sms', 'email', 'both'].includes(channel) ||
      !['all_students', 'course', 'batch', 'branch', 'selected'].includes(audienceType) ||
      audienceFilter.length > 191 || subject.length > 191 ||
      messageBody.length < 1 || messageBody.length > 10000 || htmlBody.length > 50000 ||
      (channel !== 'sms' && subject.length < 1) ||
      (scheduledAt && Number.isNaN(Date.parse(scheduledAt)))) return null;
  if (audienceType !== 'all_students' && !audienceFilter) return null;
  return { title, channel, audienceType, audienceFilter, subject, messageBody, htmlBody, scheduledAt };
}

communicationsAdminRouter.get('/campaigns', async (_req, res) => {
  try {
    const db = getDb();
    const campaigns = await db.all(
      'SELECT id, title, channel, audience_type AS audienceType, audience_filter AS audienceFilter, subject, message_body AS messageBody, status, scheduled_at AS scheduledAt, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt FROM communication_campaigns ORDER BY created_at DESC LIMIT 100'
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ campaigns });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Campaigns could not be loaded.' });
  }
});

communicationsAdminRouter.post('/campaigns', async (req: AuthenticatedRequest, res) => {
  const clean = cleanCampaign((req.body || {}) as Record<string, unknown>);
  if (!clean) {
    res.status(400).json({ error: 'Check the campaign title, channel, audience, subject, message and schedule.' });
    return;
  }
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const id = 'com-' + crypto.randomUUID();
    await db.run(
      'INSERT INTO communication_campaigns (id, title, channel, audience_type, audience_filter, subject, message_body, html_body, status, scheduled_at, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, clean.title, clean.channel, clean.audienceType, clean.audienceFilter, clean.subject, clean.messageBody, clean.htmlBody, 'draft', clean.scheduledAt, req.user?.email || '', now, now]
    );
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), req.user?.email || '', req.user?.role || 'admin', 'communication_campaign_created', 'Saved a communication campaign draft: ' + clean.title.slice(0, 100), now]
    );
    res.status(201).json({ campaign: { id, ...clean, status: 'draft', createdBy: req.user?.email || '', createdAt: now, updatedAt: now }, sendingEnabled: false });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Campaign draft could not be saved.' });
  }
});
