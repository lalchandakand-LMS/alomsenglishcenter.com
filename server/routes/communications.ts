import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import { hasConsentEvidence } from '../services/communicationConsent.js';
import { buildRecipientEligibility, type RecipientCandidate } from '../services/recipientEligibility.js';

export const communicationsAdminRouter = Router();
communicationsAdminRouter.use(requireRole('admin'), requireAdminPin);

type Channel = 'sms' | 'email' | 'both';
type Audience = 'all_students' | 'course' | 'batch' | 'branch' | 'selected';

export function cleanCampaign(body: Record<string, unknown>) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const channel = body.channel as Channel;
  const audienceType = body.audienceType as Audience;
  let audienceFilter = typeof body.audienceFilter === 'string' ? body.audienceFilter.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const messageBody = typeof body.messageBody === 'string' ? body.messageBody.trim() : '';
  const htmlBody = typeof body.htmlBody === 'string' ? body.htmlBody : '';
  const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : '';
  const scheduleTimestamp = scheduledAt ? Date.parse(scheduledAt) : Number.NaN;
  // A saved schedule must still be in the future when the server receives it.
  // Campaigns remain drafts until an approved delivery provider and scheduler exist.
  const scheduleTimestamp = scheduledAt ? Date.parse(scheduledAt) : Number.NaN;
  // A saved schedule must still be in the future when the server receives it.
  // Campaigns remain drafts until an approved delivery provider and scheduler exist.
  const validSchedule = !scheduledAt ||
    (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) &&
      Number.isFinite(scheduleTimestamp) && scheduleTimestamp > Date.now());
  const smsLengthValid = channel === 'email' || messageBody.length <= 1600;
  if (audienceType === 'selected') {
    const identifiers = [...new Set(audienceFilter.split(',').map((value) => value.trim()).filter(Boolean))];
    if (!identifiers.length || identifiers.length > 100 || identifiers.some((value) => value.length > 64)) return null;
    audienceFilter = identifiers.join(',');
  }
  const audienceFilterTooLong = audienceFilter.length > (audienceType === 'selected' ? 6500 : 191);
  if (title.length < 3 || title.length > 160 ||
      !['sms', 'email', 'both'].includes(channel) ||
      !['all_students', 'course', 'batch', 'branch', 'selected'].includes(audienceType) ||
      audienceFilterTooLong || subject.length > 191 ||
      messageBody.length < 1 || messageBody.length > 10000 || htmlBody.length > 50000 ||
      !smsLengthValid || (channel !== 'sms' && subject.length < 1) || !validSchedule) return null;
  if (audienceType !== 'all_students' && !audienceFilter) return null;
  return { title, channel, audienceType, audienceFilter, subject, messageBody, htmlBody, scheduledAt };
}

// Preview resolves the saved audience against live student and consent records.
// It returns counts only: contact addresses are never exposed by this endpoint.
communicationsAdminRouter.post('/campaigns/preview', async (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const channel = body.channel;
  const audienceType = body.audienceType;
  const audienceFilter = typeof body.audienceFilter === 'string' ? body.audienceFilter.trim() : '';
  if ((channel !== 'sms' && channel !== 'email' && channel !== 'both') ||
      !['all_students', 'course', 'batch', 'branch', 'selected'].includes(String(audienceType)) ||
      (audienceType !== 'all_students' && !audienceFilter) || audienceFilter.length > 6500) {
    res.status(400).json({ error: 'Choose a valid channel and audience filter before previewing recipients.' });
    return;
  }

  try {
    const db = getDb();
    const conditions = ["u.role = 'student'", 'u.active = 1'];
    const params: Array<string> = [];
    if (audienceType === 'course') {
      conditions.push('EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = u.id AND e.course_id = ? AND e.status = ?)');
      params.push(audienceFilter, 'active');
    } else if (audienceType === 'batch') {
      conditions.push('EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = u.id AND e.batch_id = ? AND e.status = ?)');
      params.push(audienceFilter, 'active');
    } else if (audienceType === 'branch') {
      conditions.push('u.branch_id = ?');
      params.push(audienceFilter);
    } else if (audienceType === 'selected') {
      const identifiers = [...new Set(audienceFilter.split(',').map((value) => value.trim()).filter(Boolean))];
      if (!identifiers.length || identifiers.length > 100 || identifiers.some((value) => value.length > 64)) {
        res.status(400).json({ error: 'Selected contacts must contain 1–100 student UIDs.' });
        return;
      }
      conditions.push('u.uid IN (' + identifiers.map(() => '?').join(', ') + ')');
      params.push(...identifiers);
    }

    const candidates = await db.all<RecipientCandidate & {
      smsStatus: string | null; smsEvidence: string | null;
      emailStatus: string | null; emailEvidence: string | null;
    }>(
      'SELECT u.uid, u.active, u.phone, u.email, ' +
      'sms.consent_status AS smsStatus, sms.evidence_note AS smsEvidence, ' +
      'em.consent_status AS emailStatus, em.evidence_note AS emailEvidence ' +
      'FROM users u ' +
      "LEFT JOIN communication_consents sms ON sms.user_uid = u.uid AND sms.channel = 'sms' " +
      "LEFT JOIN communication_consents em ON em.user_uid = u.uid AND em.channel = 'email' " +
      'WHERE ' + conditions.join(' AND ') + ' ORDER BY u.uid LIMIT 10001',
      params
    );
    const truncated = candidates.length > 10000;
    const evaluated = buildRecipientEligibility(candidates.slice(0, 10000), channel);
    const excludedByReason = evaluated.excluded.reduce<Record<string, number>>((totals, item) => {
      totals[item.reason] = (totals[item.reason] || 0) + 1;
      return totals;
    }, {});
    const eligibleByChannel = evaluated.eligible.reduce<Record<string, number>>((totals, item) => {
      totals[item.channel] = (totals[item.channel] || 0) + 1;
      return totals;
    }, { sms: 0, email: 0 });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      audienceType, channel,
      candidateCount: Math.min(candidates.length, 10000),
      eligibleCount: evaluated.counts.eligible,
      excludedCount: evaluated.counts.excluded,
      eligibleByChannel, excludedByReason,
      truncated,
      sendingEnabled: false,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Recipient eligibility preview failed.' });
  }
});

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


// Consent is stored per student and channel. Recording consent never triggers delivery.
communicationsAdminRouter.get('/consents/summary', async (_req, res) => {
  try {
    const db = getDb();
    const rows = await db.all<{ channel: string; consentStatus: string; total: number }>(
      'SELECT channel, consent_status AS consentStatus, COUNT(*) AS total FROM communication_consents GROUP BY channel, consent_status'
    );
    const summary = {
      sms: { granted: 0, revoked: 0 },
      email: { granted: 0, revoked: 0 },
    };
    for (const row of rows) {
      if ((row.channel === 'sms' || row.channel === 'email') &&
          (row.consentStatus === 'granted' || row.consentStatus === 'revoked')) {
        summary[row.channel][row.consentStatus] = Number(row.total) || 0;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ summary, sendingEnabled: false });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Consent summary could not be loaded.' });
  }
});


communicationsAdminRouter.get('/consents', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
  const limitValue = Number(req.query.limit || 50);
  const offsetValue = Number(req.query.offset || 0);
  const limit = Number.isFinite(limitValue) ? Math.min(100, Math.max(1, Math.floor(limitValue))) : 50;
  const offset = Number.isFinite(offsetValue) ? Math.min(10000, Math.max(0, Math.floor(offsetValue))) : 0;
  const pattern = '%' + search.toLowerCase() + '%';
  const where = "u.role = 'student' AND u.active = 1" + (search ? " AND (LOWER(COALESCE(u.display_name, '')) LIKE ? OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(u.uid) LIKE ?)" : '');
  const params = search ? [pattern, pattern, pattern] : [];
  try {
    const db = getDb();
    const totalRow = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users u WHERE ' + where, params);
    const students = await db.all<{
      uid: string; displayName: string; email: string;
      smsStatus: string | null; smsNote: string | null; smsUpdatedAt: string | null;
      emailStatus: string | null; emailNote: string | null; emailUpdatedAt: string | null;
    }>(
      'SELECT u.uid, u.display_name AS displayName, u.email, ' +
      'sms.consent_status AS smsStatus, sms.evidence_note AS smsNote, sms.updated_at AS smsUpdatedAt, ' +
      'em.consent_status AS emailStatus, em.evidence_note AS emailNote, em.updated_at AS emailUpdatedAt ' +
      'FROM users u ' +
      "LEFT JOIN communication_consents sms ON sms.user_uid = u.uid AND sms.channel = 'sms' " +
      "LEFT JOIN communication_consents em ON em.user_uid = u.uid AND em.channel = 'email' " +
      'WHERE ' + where + ' ORDER BY LOWER(COALESCE(u.display_name, \'\')), LOWER(COALESCE(u.email, \'\')) LIMIT ? OFFSET ?',
      [...params, limit, offset]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ students, total: Number(totalRow?.total) || 0, limit, offset, sendingEnabled: false });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Student consent directory could not be loaded.' });
  }
});


communicationsAdminRouter.get('/consents/audit', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
  const channel = req.query.channel === 'sms' || req.query.channel === 'email' ? req.query.channel : '';
  const limitValue = Number(req.query.limit || 50);
  const offsetValue = Number(req.query.offset || 0);
  const limit = Number.isFinite(limitValue) ? Math.min(100, Math.max(1, Math.floor(limitValue))) : 50;
  const offset = Number.isFinite(offsetValue) ? Math.min(10000, Math.max(0, Math.floor(offsetValue))) : 0;
  const conditions: string[] = [];
  const params: Array<string | number | null> = [];
  if (search) {
    const pattern = '%' + search.toLowerCase() + '%';
    conditions.push("(LOWER(COALESCE(u.display_name, '')) LIKE ? OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(a.user_uid) LIKE ? OR LOWER(a.actor_email) LIKE ?)");
    params.push(pattern, pattern, pattern, pattern);
  }
  if (channel) { conditions.push('a.channel = ?'); params.push(channel); }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  try {
    const db = getDb();
    const totalRow = await db.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM communication_consent_audit a LEFT JOIN users u ON u.uid = a.user_uid' + where,
      params
    );
    const entries = await db.all(
      'SELECT a.id, a.user_uid AS userUid, u.display_name AS studentName, u.email AS studentEmail, a.channel, a.previous_status AS previousStatus, a.consent_status AS consentStatus, a.consent_source AS consentSource, a.evidence_note AS evidenceNote, a.actor_email AS actorEmail, a.actor_role AS actorRole, a.changed_at AS changedAt ' +
      'FROM communication_consent_audit a LEFT JOIN users u ON u.uid = a.user_uid' + where +
      ' ORDER BY a.changed_at DESC, a.id DESC LIMIT ? OFFSET ?',
      [...params, limit, offset]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ entries, total: Number(totalRow?.total) || 0, limit, offset });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Consent audit history could not be loaded.' });
  }
});

communicationsAdminRouter.put('/consents', async (req: AuthenticatedRequest, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const identifier = typeof body.userIdentifier === 'string' ? body.userIdentifier.trim() : '';
  const channel = body.channel;
  const consentStatus = body.consentStatus;
  const evidenceNote = typeof body.evidenceNote === 'string' ? body.evidenceNote.trim() : '';
  if (!identifier || identifier.length > 191 ||
      (channel !== 'sms' && channel !== 'email') ||
      (consentStatus !== 'granted' && consentStatus !== 'revoked') ||
      evidenceNote.length > 500 ||
      !hasConsentEvidence(consentStatus, evidenceNote)) {
    res.status(400).json({ error: 'Provide a student UID/email, SMS or email channel and a note up to 500 characters. A documented evidence note is required when granting consent.' });
    return;
  }
  try {
    const db = getDb();
    const student = await db.get<{ uid: string; email: string; display_name: string }>(
      "SELECT uid, email, display_name FROM users WHERE role = 'student' AND active = 1 AND (uid = ? OR email = ?) LIMIT 1",
      [identifier, identifier]
    );
    if (!student) {
      res.status(404).json({ error: 'No active student matches that UID or email.' });
      return;
    }
    const now = new Date().toISOString();
    const id = 'consent-' + crypto.randomUUID();
    const updatedBy = req.user?.email || 'admin';
    const previous = await db.get<{ consentStatus: string }>(
      'SELECT consent_status AS consentStatus FROM communication_consents WHERE user_uid = ? AND channel = ?',
      [student.uid, channel]
    );
    await db.transaction(async (tx) => {
      if (tx.client === 'mysql') {
        await tx.run(
          'INSERT INTO communication_consents (id, user_uid, channel, consent_status, consent_source, evidence_note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE consent_status = VALUES(consent_status), consent_source = VALUES(consent_source), evidence_note = VALUES(evidence_note), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
          [id, student.uid, channel, consentStatus, 'admin_recorded', evidenceNote, updatedBy, now]
        );
      } else {
        await tx.run(
          'INSERT INTO communication_consents (id, user_uid, channel, consent_status, consent_source, evidence_note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_uid, channel) DO UPDATE SET consent_status = excluded.consent_status, consent_source = excluded.consent_source, evidence_note = excluded.evidence_note, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
          [id, student.uid, channel, consentStatus, 'admin_recorded', evidenceNote, updatedBy, now]
        );
      }
      await tx.run(
        'INSERT INTO communication_consent_audit (id, user_uid, channel, previous_status, consent_status, consent_source, evidence_note, actor_email, actor_role, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), student.uid, channel, previous?.consentStatus || null, consentStatus, 'admin_recorded', evidenceNote, updatedBy, req.user?.role || 'admin', now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), updatedBy, req.user?.role || 'admin', 'communication_consent_updated', 'Updated ' + channel + ' consent for student ' + student.uid + ': ' + consentStatus, now]
      );
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      consent: { userUid: student.uid, studentName: student.display_name, channel, consentStatus, evidenceNote, updatedAt: now },
      sendingEnabled: false,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Consent preference could not be saved.' });
  }
});
