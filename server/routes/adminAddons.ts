import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { checkPersistentRateLimit, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import { transitionAddonLifecycle } from '../services/addonLifecycle.js';
import type { AddonLifecycleState } from '../services/addonTypes.js';
import { saveLiveKitProviderConfig, testLiveKitProviderConnection } from '../services/addonProviders.js';

export const adminAddonsRouter = Router();

// Advanced Addon Manager: only the sole Admin, with a fresh PIN grant, can
// inspect safe lifecycle metadata or change an installed addon's lifecycle.
const ADDON_LIFECYCLE_STATES = new Set<AddonLifecycleState>([
  'installed', 'configured', 'tested', 'enabled', 'degraded', 'disabled',
]);

adminAddonsRouter.get('/addons', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT r.addon_id, r.lifecycle_state, r.last_test_status, r.last_test_at,
              r.last_error_summary, r.installed_at, r.updated_at, r.updated_by,
              CASE WHEN c.addon_id IS NULL THEN 0 ELSE 1 END AS configured,
              CASE WHEN c.encrypted_credentials_json IS NULL THEN 0 ELSE 1 END AS secret_present,
              c.provider_id, c.endpoint_origin
       FROM addon_registry r
       LEFT JOIN addon_provider_configs c ON c.addon_id = r.addon_id
       ORDER BY r.addon_id ASC`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ addons: rows.map((row) => ({
      addonId: String(row.addon_id),
      lifecycleState: String(row.lifecycle_state),
      testStatus: String(row.last_test_status),
      lastTestAt: row.last_test_at ? String(row.last_test_at) : null,
      safeErrorSummary: String(row.last_error_summary || ''),
      installedAt: String(row.installed_at),
      updatedAt: String(row.updated_at),
      updatedBy: String(row.updated_by),
      configured: Number(row.configured) === 1,
      secretPresent: Number(row.secret_present) === 1,
      providerId: row.provider_id ? String(row.provider_id) : null,
      endpoint: row.endpoint_origin ? String(row.endpoint_origin) : null,
    })) });
  } catch {
    res.status(500).json({ error: 'Addon registry could not be loaded.' });
  }
});

adminAddonsRouter.get('/addons/:addonId/audit', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const addonId = String(req.params.addonId || '');
  if (!/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(addonId) || addonId.length > 96) {
    res.status(400).json({ error: 'Invalid addon identifier.' });
    return;
  }
  try {
    const rows = await getDb().all<{
      id: string; actor_uid: string; action: string; outcome: string;
      safe_details_json: string; created_at: string;
    }>(
      'SELECT id, actor_uid, action, outcome, safe_details_json, created_at FROM addon_audit_events WHERE addon_id = ? ORDER BY created_at DESC, id DESC LIMIT 50',
      [addonId],
    );
    const allowedKeys = new Set(['reason', 'provider', 'version', 'testStatus']);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ events: rows.map((row) => {
      let parsed: Record<string, unknown> = {};
      try {
        const value = JSON.parse(row.safe_details_json || '{}') as unknown;
        if (value && typeof value === 'object' && !Array.isArray(value)) parsed = value as Record<string, unknown>;
      } catch { /* malformed audit metadata is returned as an empty safe object */ }
      const details = Object.fromEntries(Object.entries(parsed).filter(([key, value]) =>
        allowedKeys.has(key) && ['string', 'number', 'boolean'].includes(typeof value)
        && (typeof value !== 'string' || value.length <= 160),
      ));
      return {
        id: row.id,
        actorUid: row.actor_uid,
        action: row.action,
        outcome: row.outcome,
        details,
        createdAt: row.created_at,
      };
    }) });
  } catch {
    res.status(500).json({ error: 'Addon audit history could not be loaded.' });
  }
});

adminAddonsRouter.patch('/addons/:addonId/lifecycle', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const body = req.body as { lifecycleState?: string; reason?: string };
  const nextState = String(body.lifecycleState || '') as AddonLifecycleState;
  if (!ADDON_LIFECYCLE_STATES.has(nextState)) {
    res.status(400).json({ error: 'A valid addon lifecycle state is required.' });
    return;
  }
  const reason = String(body.reason || '').trim();
  if (reason.length > 160) {
    res.status(400).json({ error: 'Reason must be 160 characters or fewer.' });
    return;
  }
  try {
    const db = getDb();
    const lifecycleState = await transitionAddonLifecycle(db, {
      addonId: String(req.params.addonId || ''),
      nextState,
      actorUid: req.user!.uid,
      action: 'lifecycle_change',
      safeDetails: reason ? { reason } : {},
    });
    res.json({ ok: true, addonId: String(req.params.addonId), lifecycleState });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'Addon is not installed.') {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Invalid addon lifecycle transition:')) {
      res.status(409).json({ error: message });
      return;
    }
    if (message === 'Invalid addon identifier.' || message === 'A valid Admin actor is required.') {
      res.status(400).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Addon lifecycle change failed.' });
  }
});

// Provider credentials are write-only: they are encrypted before persistence and
// never returned to the browser. Only compiled, trusted provider adapters are accepted.
adminAddonsRouter.put('/addons/:addonId/provider-config', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const body = req.body as { providerId?: string; endpoint?: string; apiKey?: string; apiSecret?: string };
  try {
    await saveLiveKitProviderConfig(getDb(), {
      addonId: String(req.params.addonId || ''),
      providerId: String(body.providerId || ''),
      config: { endpoint: body.endpoint, apiKey: body.apiKey, apiSecret: body.apiSecret },
      actorUid: req.user!.uid,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, addonId: String(req.params.addonId), providerId: 'livekit', secretPresent: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('not available in the trusted addon catalog')
      || message.includes('format is invalid')
      || message.includes('must contain')
      || message.includes('not allowed')
      || message.includes('must be a clean')
      || message.includes('valid provider URL')
      || message.includes('Disable the Live Class addon')) {
      res.status(400).json({ error: message });
      return;
    }
    if (message === 'Live Class addon is not installed.') {
      res.status(404).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Provider configuration could not be saved.' });
  }
});

adminAddonsRouter.post('/addons/:addonId/test-connection', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const addonId = String(req.params.addonId || '');
    const rateLimit = await checkPersistentRateLimit(`addon-provider-test:${req.user!.uid}:${addonId}`, 6, 60 * 1000);
    if (!rateLimit.allowed) {
      res.status(429).json({ error: `Too many provider connection tests. Try again in ${rateLimit.retryAfterSeconds}s.` });
      return;
    }
    const result = await testLiveKitProviderConnection(getDb(), {
      addonId,
      actorUid: req.user!.uid,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result.ok ? result : { ...result, error: result.message });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('not available in the trusted provider catalog')
      || message.includes('Save a LiveKit provider configuration')) {
      res.status(400).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Provider connection test could not be completed.' });
  }
});





