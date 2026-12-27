import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { buildStudentConsentUpdate } from '../services/communicationConsent.js';

export const communicationsStudentRouter = Router();

communicationsStudentRouter.get('/consents', requireRole('student'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await getDb().all<{ channel: string; consentStatus: string; updatedAt: string }>(
      'SELECT channel, consent_status AS consentStatus, updated_at AS updatedAt FROM communication_consents WHERE user_uid = ?',
      [req.user!.uid],
    );
    const byChannel = new Map(rows.map((row) => [row.channel, row]));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      consents: {
        sms: { status: byChannel.get('sms')?.consentStatus || null, updatedAt: byChannel.get('sms')?.updatedAt || null },
        email: { status: byChannel.get('email')?.consentStatus || null, updatedAt: byChannel.get('email')?.updatedAt || null },
      },
    });
  } catch {
    res.status(500).json({ error: 'Communication preferences could not be loaded.' });
  }
});

communicationsStudentRouter.put('/consents', requireRole('student'), async (req: AuthenticatedRequest, res) => {
  const update = buildStudentConsentUpdate(req.body?.channel, req.body?.consentStatus, req.body?.confirmed);
  if (!update) {
    res.status(400).json({ error: 'Choose SMS or email, select a preference and confirm the change.' });
    return;
  }
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const id = 'consent-' + crypto.randomUUID();
    const uid = req.user!.uid;
    const actor = req.user!.email || uid;
    const previous = await db.get<{ consentStatus: string }>(
      'SELECT consent_status AS consentStatus FROM communication_consents WHERE user_uid = ? AND channel = ?',
      [uid, update.channel],
    );
    await db.transaction(async (tx) => {
      if (tx.client === 'mysql') {
        await tx.run(
          'INSERT INTO communication_consents (id, user_uid, channel, consent_status, consent_source, evidence_note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE consent_status = VALUES(consent_status), consent_source = VALUES(consent_source), evidence_note = VALUES(evidence_note), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
          [id, uid, update.channel, update.consentStatus, update.consentSource, update.evidenceNote, actor, now],
        );
      } else {
        await tx.run(
          'INSERT INTO communication_consents (id, user_uid, channel, consent_status, consent_source, evidence_note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_uid, channel) DO UPDATE SET consent_status = excluded.consent_status, consent_source = excluded.consent_source, evidence_note = excluded.evidence_note, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
          [id, uid, update.channel, update.consentStatus, update.consentSource, update.evidenceNote, actor, now],
        );
      }
      await tx.run(
        'INSERT INTO communication_consent_audit (id, user_uid, channel, previous_status, consent_status, consent_source, evidence_note, actor_email, actor_role, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), uid, update.channel, previous?.consentStatus || null, update.consentStatus, update.consentSource, update.evidenceNote, actor, 'student', now],
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), actor, 'student', 'communication_consent_updated', 'Student updated own ' + update.channel + ' consent: ' + update.consentStatus, now],
      );
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ consent: { channel: update.channel, consentStatus: update.consentStatus, updatedAt: now } });
  } catch {
    res.status(500).json({ error: 'Communication preference could not be saved.' });
  }
});
