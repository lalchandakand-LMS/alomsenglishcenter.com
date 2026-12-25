import crypto from 'node:crypto';
import { Router, type Response, type NextFunction } from 'express';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import { checkPersistentRateLimit } from '../middleware/auth.js';
import { generateCustomerSupportReply, isCustomerSupportAiConfigured } from '../services/customerSupportAi.js';

export const publicChatRouter = Router();
export const publicChatAdminRouter = Router();

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const cleanText = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const nowIso = () => new Date().toISOString();

async function rateLimit(req: AuthenticatedRequest, res: Response, next: NextFunction, action: string) {
  try {
    const key = 'website-chat:' + action + ':' + String(req.ip || req.socket.remoteAddress || 'unknown');
    const result = await checkPersistentRateLimit(key, action === 'start' ? 8 : 30, 15 * 60 * 1000);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({ error: 'Too many chat requests. Please try again later.' });
      return;
    }
    next();
  } catch {
    res.status(503).json({ error: 'Chat is temporarily unavailable. Please retry.' });
  }
}

function requireVisitorToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = cleanText(req.get('x-chat-visitor-token'), 160);
  if (token.length < 32 || token.length > 160) {
    res.status(401).json({ error: 'A valid chat visitor token is required.' });
    return;
  }
  (req as AuthenticatedRequest & { chatVisitorTokenHash?: string }).chatVisitorTokenHash = hashToken(token);
  next();
}

async function maybeSendAiReply(conversationId: string, visitorMessageId: string, message: string): Promise<boolean> {
  try {
    const db = getDb();
    const settings = await db.get<{ enabled: number }>('SELECT enabled FROM website_chat_ai_settings WHERE id = 1');
    if (Number(settings?.enabled) !== 1 || !isCustomerSupportAiConfigured()) return false;
    const conversation = await db.get<{ status: string; ai_paused: number; ai_consent: number }>(
      'SELECT status, ai_paused, ai_consent FROM website_chat_conversations WHERE id = ?',
      [conversationId],
    );
    if (!conversation || conversation.status === 'closed' || Number(conversation.ai_paused) === 1 || Number(conversation.ai_consent) !== 1) return false;

    const generated = await generateCustomerSupportReply(message, 'en', db);
    if ((generated.status !== 'replied' && generated.status !== 'handoff') || !generated.reply) return false;
    const now = nowIso();
    return await db.transaction(async tx => {
      const latestSettings = await tx.get<{ enabled: number }>('SELECT enabled FROM website_chat_ai_settings WHERE id = 1');
      if (Number(latestSettings?.enabled) !== 1) return false;
      const current = await tx.get<{ status: string; ai_paused: number; ai_consent: number }>(
        'SELECT status, ai_paused, ai_consent FROM website_chat_conversations WHERE id = ?',
        [conversationId],
      );
      if (!current || current.status === 'closed' || Number(current.ai_paused) === 1 || Number(current.ai_consent) !== 1) return false;
      const alreadyReplied = await tx.get<{ id: string }>(
        'SELECT id FROM website_chat_messages WHERE reply_to_message_id = ?',
        [visitorMessageId],
      );
      if (alreadyReplied) return false;
      await tx.run(
        'INSERT INTO website_chat_messages (id, conversation_id, author_role, body, created_at, reply_to_message_id) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), conversationId, 'ai', generated.reply, now, visitorMessageId],
      );
      await tx.run('UPDATE website_chat_conversations SET updated_at = ? WHERE id = ?', [now, conversationId]);
      return true;
    });
  } catch {
    return false;
  }
}

async function loadMessages(conversationId: string) {
  return getDb().all(
    'SELECT id, author_role AS authorRole, body, created_at AS createdAt FROM website_chat_messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 200',
    [conversationId],
  );
}

publicChatRouter.get('/settings', async (_req, res) => {
  try {
    const settings = await getDb().get<{ enabled: number }>('SELECT enabled FROM website_chat_ai_settings WHERE id = 1');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ aiProcessingEnabled: Number(settings?.enabled) === 1 && isCustomerSupportAiConfigured() });
  } catch {
    res.json({ aiProcessingEnabled: false });
  }
});

publicChatRouter.post('/conversations', (req, res, next) => { void rateLimit(req as AuthenticatedRequest, res, next, 'start'); }, async (req, res) => {
  const body = cleanText(req.body?.message, 2000);
  const name = cleanText(req.body?.name, 100);
  const email = cleanText(req.body?.email, 191).toLowerCase();
  if (body.length < 2 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    res.status(400).json({ error: 'Enter a message and a valid optional email address.' });
    return;
  }
  try {
    const db = getDb();
    const id = crypto.randomUUID();
    const visitorToken = crypto.randomBytes(32).toString('base64url');
    const now = nowIso();
    const visitorMessageId = crypto.randomUUID();
    const aiConsent = req.body?.aiConsent === true;
    await db.transaction(async tx => {
      await tx.run(
        'INSERT INTO website_chat_conversations (id, visitor_token_hash, visitor_name, visitor_email, status, assigned_employee_uid, created_at, updated_at, last_visitor_message_at, ai_consent, ai_consent_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)',
        [id, hashToken(visitorToken), name, email, 'open', now, now, now, aiConsent ? 1 : 0, aiConsent ? now : null],
      );
      await tx.run(
        'INSERT INTO website_chat_messages (id, conversation_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?)',
        [visitorMessageId, id, 'visitor', body, now],
      );
    });
    const aiReplied = await maybeSendAiReply(id, visitorMessageId, body);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ conversationId: id, visitorToken, status: 'open', createdAt: now, aiConsent, aiReplied });
  } catch {
    res.status(500).json({ error: 'Unable to start a chat. Please retry.' });
  }
});

publicChatRouter.get('/conversations/:conversationId', requireVisitorToken, async (req, res) => {
  try {
    const tokenHash = (req as AuthenticatedRequest & { chatVisitorTokenHash?: string }).chatVisitorTokenHash!;
    const conversation = await getDb().get(
      'SELECT id, visitor_name AS visitorName, status, ai_consent AS aiConsent, ai_consent_at AS aiConsentAt, created_at AS createdAt, updated_at AS updatedAt FROM website_chat_conversations WHERE id = ? AND visitor_token_hash = ?',
      [req.params.conversationId, tokenHash],
    );
    if (!conversation) { res.status(404).json({ error: 'Chat conversation not found.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ conversation, messages: await loadMessages(req.params.conversationId) });
  } catch {
    res.status(500).json({ error: 'Unable to load this conversation.' });
  }
});

publicChatRouter.post('/conversations/:conversationId/messages', requireVisitorToken, (req, res, next) => { void rateLimit(req as AuthenticatedRequest, res, next, 'message'); }, async (req, res) => {
  const body = cleanText(req.body?.message, 2000);
  if (body.length < 2) { res.status(400).json({ error: 'Message must contain 2–2000 characters.' }); return; }
  const tokenHash = (req as AuthenticatedRequest & { chatVisitorTokenHash?: string }).chatVisitorTokenHash!;
  try {
    const now = nowIso();
    const visitorMessageId = crypto.randomUUID();
    const aiConsent = req.body?.aiConsent === true;
    const result = await getDb().transaction(async tx => {
      const conversation = await tx.get<{ id: string; status: string; ai_consent: number; ai_consent_at: string | null }>(
        'SELECT id, status, ai_consent, ai_consent_at FROM website_chat_conversations WHERE id = ? AND visitor_token_hash = ?',
        [req.params.conversationId, tokenHash],
      );
      if (!conversation) return 'missing';
      if (conversation.status === 'closed') return 'closed';
      await tx.run('INSERT INTO website_chat_messages (id, conversation_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?)', [visitorMessageId, conversation.id, 'visitor', body, now]);
      const aiConsentAt = aiConsent ? (Number(conversation.ai_consent) === 1 ? conversation.ai_consent_at || now : now) : null;
      await tx.run('UPDATE website_chat_conversations SET updated_at = ?, last_visitor_message_at = ?, ai_consent = ?, ai_consent_at = ? WHERE id = ?', [now, now, aiConsent ? 1 : 0, aiConsentAt, conversation.id]);
      return 'sent';
    });
    if (result === 'missing') { res.status(404).json({ error: 'Chat conversation not found.' }); return; }
    if (result === 'closed') { res.status(409).json({ error: 'This conversation is closed.' }); return; }
    const aiReplied = await maybeSendAiReply(req.params.conversationId, visitorMessageId, body);
    res.status(201).json({ sent: true, createdAt: now, aiReplied });
  } catch {
    res.status(500).json({ error: 'Unable to send your message.' });
  }
});

publicChatAdminRouter.use(requireRole('admin'), requireAdminPin);

publicChatAdminRouter.get('/ai-settings', async (_req, res) => {
  try {
    const settings = await getDb().get<{ enabled: number }>('SELECT enabled FROM website_chat_ai_settings WHERE id = 1');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ enabled: Number(settings?.enabled) === 1, providerConfigured: isCustomerSupportAiConfigured() });
  } catch {
    res.status(500).json({ error: 'Unable to load AI support settings.' });
  }
});

publicChatAdminRouter.put('/ai-settings', async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') { res.status(400).json({ error: 'Choose whether AI auto replies are enabled.' }); return; }
  if (req.body.enabled && !isCustomerSupportAiConfigured()) {
    res.status(409).json({ error: 'Configure the external Study Coach AI provider before enabling automatic customer replies.' });
    return;
  }
  try {
    const actorUid = (req as AuthenticatedRequest).user?.uid || 'admin';
    await getDb().run(
      'UPDATE website_chat_ai_settings SET enabled = ?, updated_by = ?, updated_at = ? WHERE id = 1',
      [req.body.enabled ? 1 : 0, actorUid, nowIso()],
    );
    res.json({ updated: true, enabled: req.body.enabled, providerConfigured: isCustomerSupportAiConfigured() });
  } catch {
    res.status(500).json({ error: 'Unable to update AI support settings.' });
  }
});

publicChatAdminRouter.patch('/conversations/:conversationId/ai', async (req, res) => {
  if (typeof req.body?.paused !== 'boolean') { res.status(400).json({ error: 'Choose whether AI replies are paused for this conversation.' }); return; }
  try {
    const result = await getDb().run(
      'UPDATE website_chat_conversations SET ai_paused = ?, updated_at = ? WHERE id = ?',
      [req.body.paused ? 1 : 0, nowIso(), req.params.conversationId],
    );
    if (!result.changes) { res.status(404).json({ error: 'Conversation not found.' }); return; }
    res.json({ updated: true, paused: req.body.paused });
  } catch {
    res.status(500).json({ error: 'Unable to update conversation AI settings.' });
  }
});

publicChatAdminRouter.get('/conversations', async (req, res) => {
  const status = cleanText(req.query.status, 20);
  const where = status && ['open', 'in_progress', 'closed'].includes(status) ? 'WHERE c.status = ?' : '';
  const params = where ? [status] : [];
  try {
    const rows = await getDb().all(
      'SELECT c.id, c.visitor_name AS visitorName, c.visitor_email AS visitorEmail, c.status, c.ai_paused AS aiPaused, c.ai_consent AS aiConsent, c.ai_consent_at AS aiConsentAt, c.assigned_employee_uid AS assignedEmployeeUid, c.created_at AS createdAt, c.updated_at AS updatedAt, (SELECT body FROM website_chat_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS lastMessage FROM website_chat_conversations c ' + where + ' ORDER BY c.updated_at DESC LIMIT 100',
      params,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ conversations: rows });
  } catch {
    res.status(500).json({ error: 'Unable to load website chat inbox.' });
  }
});

publicChatAdminRouter.get('/conversations/:conversationId', async (req, res) => {
  try {
    const conversation = await getDb().get(
      'SELECT id, visitor_name AS visitorName, visitor_email AS visitorEmail, status, ai_paused AS aiPaused, ai_consent AS aiConsent, ai_consent_at AS aiConsentAt, assigned_employee_uid AS assignedEmployeeUid, created_at AS createdAt, updated_at AS updatedAt FROM website_chat_conversations WHERE id = ?',
      [req.params.conversationId],
    );
    if (!conversation) { res.status(404).json({ error: 'Conversation not found.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ conversation, messages: await loadMessages(req.params.conversationId) });
  } catch {
    res.status(500).json({ error: 'Unable to load conversation.' });
  }
});

publicChatAdminRouter.post('/conversations/:conversationId/messages', async (req: AuthenticatedRequest, res) => {
  const body = cleanText(req.body?.message, 2000);
  if (body.length < 2) { res.status(400).json({ error: 'Reply must contain 2–2000 characters.' }); return; }
  try {
    const now = nowIso();
    const result = await getDb().transaction(async tx => {
      const conversation = await tx.get<{ id: string; status: string }>('SELECT id, status FROM website_chat_conversations WHERE id = ?', [req.params.conversationId]);
      if (!conversation) return 'missing';
      if (conversation.status === 'closed') return 'closed';
      await tx.run('INSERT INTO website_chat_messages (id, conversation_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?)', [crypto.randomUUID(), conversation.id, 'admin', body, now]);
      await tx.run('UPDATE website_chat_conversations SET updated_at = ?, status = ?, ai_paused = 1 WHERE id = ?', [now, 'in_progress', conversation.id]);
      return 'sent';
    });
    if (result === 'missing') { res.status(404).json({ error: 'Conversation not found.' }); return; }
    if (result === 'closed') { res.status(409).json({ error: 'This conversation is closed.' }); return; }
    res.status(201).json({ sent: true, createdAt: now });
  } catch {
    res.status(500).json({ error: 'Unable to send Admin reply.' });
  }
});

publicChatAdminRouter.patch('/conversations/:conversationId', async (req, res) => {
  const status = cleanText(req.body?.status, 20);
  if (!['open', 'in_progress', 'closed'].includes(status)) { res.status(400).json({ error: 'Choose open, in_progress or closed.' }); return; }
  try {
    const result = await getDb().run('UPDATE website_chat_conversations SET status = ?, ai_paused = CASE WHEN ? IN (\'in_progress\', \'closed\') THEN 1 ELSE ai_paused END, updated_at = ? WHERE id = ?', [status, status, nowIso(), req.params.conversationId]);
    if (!result.changes) { res.status(404).json({ error: 'Conversation not found.' }); return; }
    res.json({ updated: true, status });
  } catch {
    res.status(500).json({ error: 'Unable to update conversation status.' });
  }
});
