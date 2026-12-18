import crypto from 'node:crypto';
import type { DatabaseAdapter } from '../db/adapter.js';
import type { AddonLifecycleState } from './addonTypes.js';

const LIVE_CLASS_ADDON_ID = 'aec.live-class';

const TRANSITIONS: Record<AddonLifecycleState, ReadonlySet<AddonLifecycleState>> = {
  installed: new Set(['configured', 'disabled']),
  configured: new Set(['tested', 'disabled']),
  tested: new Set(['enabled', 'configured', 'disabled']),
  enabled: new Set(['degraded', 'disabled']),
  degraded: new Set(['tested', 'disabled']),
  disabled: new Set(['configured', 'tested']),
};

export interface AddonLifecycleTransition {
  addonId: string;
  nextState: AddonLifecycleState;
  actorUid: string;
  action: string;
  safeDetails?: Record<string, string | number | boolean>;
}

/** Persist a validated lifecycle transition and its audit event atomically. */
export async function transitionAddonLifecycle(
  db: DatabaseAdapter,
  input: AddonLifecycleTransition,
): Promise<AddonLifecycleState> {
  if (!/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(input.addonId) || input.addonId.length > 96) {
    throw new Error('Invalid addon identifier.');
  }
  if (!input.actorUid.trim() || input.actorUid.length > 64) throw new Error('A valid Admin actor is required.');
  if (!/^[a-z][a-z0-9_.-]{1,47}$/.test(input.action)) throw new Error('Invalid addon audit action.');
  const allowedDetailKeys = new Set(['reason', 'provider', 'version', 'testStatus']);
  const details = input.safeDetails || {};
  for (const [key, value] of Object.entries(details)) {
    if (!allowedDetailKeys.has(key) || !['string', 'number', 'boolean'].includes(typeof value)
      || (typeof value === 'string' && value.length > 160)) {
      throw new Error('Addon audit details contain an unsupported or unsafe field.');
    }
  }

  return db.transaction(async (tx) => {
    const current = await tx.get<{ lifecycle_state: string; last_test_status: string }>(
      'SELECT lifecycle_state, last_test_status FROM addon_registry WHERE addon_id = ?',
      [input.addonId],
    );
    if (!current) throw new Error('Addon is not installed.');
    const currentState = current.lifecycle_state as AddonLifecycleState;
    if (!Object.hasOwn(TRANSITIONS, currentState)
      || !TRANSITIONS[currentState].has(input.nextState)) {
      throw new Error(`Invalid addon lifecycle transition: ${currentState} -> ${input.nextState}.`);
    }
    if (input.addonId === LIVE_CLASS_ADDON_ID && input.nextState === 'disabled') {
      const activeClasses = await tx.get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM live_classes WHERE active = 1 AND class_mode = 'livekit'",
      );
      if (Number(activeClasses?.count || 0) > 0) {
        throw new Error('End all active LiveKit classes before disabling the Live Class addon.');
      }
    }
    if (input.nextState === 'tested' || input.nextState === 'enabled') {
      if (current.last_test_status !== 'passed') {
        throw new Error('A successful provider connection test is required before marking an addon tested or enabling it.');
      }
      const provider = await tx.get<{ provider_id: string }>(
        'SELECT provider_id FROM addon_provider_configs WHERE addon_id = ?',
        [input.addonId],
      );
      if (!provider?.provider_id) {
        throw new Error('A saved provider configuration is required before marking an addon tested or enabling it.');
      }
    }
    const now = new Date().toISOString();
    await tx.run(
      'UPDATE addon_registry SET lifecycle_state = ?, updated_at = ?, updated_by = ? WHERE addon_id = ?',
      [input.nextState, now, input.actorUid, input.addonId],
    );
    await tx.run(
      'INSERT INTO addon_audit_events (id, addon_id, actor_uid, action, outcome, safe_details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), input.addonId, input.actorUid, input.action, 'success', JSON.stringify(details), now],
    );
    return input.nextState;
  });
}
