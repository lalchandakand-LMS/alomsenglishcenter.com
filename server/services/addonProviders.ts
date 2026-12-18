import crypto from 'node:crypto';
import { request as httpsRequest } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { encryptProviderSecret, decryptProviderSecret, validateProviderEndpoint, type EncryptedSecret } from './addonCredentials.js';
import { resolveSafeProviderEndpoint } from './addonNetwork.js';
import type { DatabaseAdapter } from '../db/adapter.js';

export interface LiveKitProviderConfig {
  endpoint: string;
  apiKey: string;
  apiSecret: string;
}

const LIVE_CLASS_ADDON_ID = 'aec.live-class';
const LIVEKIT_PROVIDER_ID = 'livekit';

function validateLiveKitConfig(input: unknown): LiveKitProviderConfig {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Live Class provider configuration must be an object.');
  }
  const value = input as Record<string, unknown>;
  const endpoint = String(value.endpoint || '').trim();
  const apiKey = String(value.apiKey || '').trim();
  const apiSecret = String(value.apiSecret || '').trim();
  validateProviderEndpoint(endpoint, ['wss:']);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(apiKey)) throw new Error('LiveKit API Key format is invalid.');
  if (apiSecret.length < 32 || apiSecret.length > 512) throw new Error('LiveKit API Secret must contain between 32 and 512 characters.');
  return { endpoint, apiKey, apiSecret };
}

function createRoomListToken(apiKey: string, apiSecret: string): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: Record<string, unknown>) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    iss: apiKey,
    sub: 'aec-addon-connection-test',
    nbf: now - 5,
    exp: now + 60,
    video: { roomList: true },
  })}`;
  return `${unsigned}.${crypto.createHmac('sha256', apiSecret).update(unsigned).digest('base64url')}`;
}

async function callLiveKitRoomList(config: LiveKitProviderConfig): Promise<void> {
  const secureEndpoint = `https://${new URL(config.endpoint).host}`;
  const resolved = await resolveSafeProviderEndpoint(secureEndpoint);
  const target = new URL('/twirp/livekit.RoomService/ListRooms', resolved.url);
  const selected = resolved.addresses[0];
  const body = Buffer.from('{}', 'utf8');

  await new Promise<void>((resolve, reject) => {
    const pinnedLookup = ((hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
      if (hostname.toLowerCase() !== target.hostname.toLowerCase()) {
        callback(new Error('Unexpected provider hostname.'), options?.all ? [] : undefined);
        return;
      }
      if (options?.all) callback(null, [{ address: selected.address, family: selected.family }]);
      else callback(null, selected.address, selected.family);
    }) as never;

    const request = httpsRequest(target, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${createRoomListToken(config.apiKey, config.apiSecret)}`,
        'Content-Type': 'application/json',
        'Content-Length': String(body.length),
      },
      lookup: pinnedLookup,
    }, (response: IncomingMessage) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += buffer.length;
        if (size > 65_536) {
          request.destroy(new Error('Provider response exceeded the safe size limit.'));
          return;
        }
        chunks.push(buffer);
      });
      response.on('end', () => {
        const status = response.statusCode || 0;
        if (status === 200) {
          try {
            JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            resolve();
          } catch {
            reject(new Error('LiveKit returned an invalid connection-test response.'));
          }
        } else if (status === 401 || status === 403) {
          reject(new Error('LiveKit rejected the API credentials. Check the API Key and Secret.'));
        } else if (status >= 300 && status < 400) {
          reject(new Error('LiveKit redirected the connection test; redirects are not followed for security.'));
        } else {
          reject(new Error(`LiveKit connection test failed with HTTP ${status || 'unknown'}.`));
        }
      });
    });
    request.setTimeout(8_000, () => request.destroy(new Error('LiveKit connection test timed out.')));
    request.on('error', () => reject(new Error('Could not securely connect to the configured LiveKit endpoint.')));
    request.end(body);
  });
}

export async function saveLiveKitProviderConfig(
  db: DatabaseAdapter,
  input: { addonId: string; providerId: string; config: unknown; actorUid: string },
): Promise<void> {
  if (input.addonId !== LIVE_CLASS_ADDON_ID || input.providerId !== LIVEKIT_PROVIDER_ID) {
    throw new Error('This provider is not available in the trusted addon catalog.');
  }
  if (!input.actorUid.trim() || input.actorUid.length > 64) throw new Error('A valid Admin actor is required.');
  const config = validateLiveKitConfig(input.config);
  const endpoint = validateProviderEndpoint(config.endpoint, ['wss:']).origin;
  const encrypted: EncryptedSecret = encryptProviderSecret(JSON.stringify({
    apiKey: config.apiKey,
    apiSecret: config.apiSecret,
  }));
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    const addon = await tx.get<{ lifecycle_state: string }>(
      'SELECT lifecycle_state FROM addon_registry WHERE addon_id = ?', [input.addonId],
    );
    if (!addon) throw new Error('Live Class addon is not installed.');
    if (['enabled', 'degraded'].includes(addon.lifecycle_state)) {
      throw new Error('Disable the Live Class addon before changing its provider configuration.');
    }
    const existing = await tx.get<{ addon_id: string }>(
      'SELECT addon_id FROM addon_provider_configs WHERE addon_id = ?', [input.addonId],
    );
    const encryptedJson = JSON.stringify(encrypted);
    if (existing) {
      await tx.run(
        'UPDATE addon_provider_configs SET provider_id = ?, endpoint_origin = ?, encrypted_credentials_json = ?, credential_version = ?, configured_at = ?, updated_at = ? WHERE addon_id = ?',
        [input.providerId, endpoint, encryptedJson, encrypted.version, now, now, input.addonId],
      );
    } else {
      await tx.run(
        'INSERT INTO addon_provider_configs (addon_id, provider_id, endpoint_origin, encrypted_credentials_json, credential_version, configured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [input.addonId, input.providerId, endpoint, encryptedJson, encrypted.version, now, now],
      );
    }
    await tx.run(
      "UPDATE addon_registry SET lifecycle_state = 'configured', last_test_status = 'never', last_test_at = NULL, last_error_summary = '', updated_at = ?, updated_by = ? WHERE addon_id = ?",
      [now, input.actorUid, input.addonId],
    );
    await tx.run(
      'INSERT INTO addon_audit_events (id, addon_id, actor_uid, action, outcome, safe_details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), input.addonId, input.actorUid, 'provider_config_saved', 'success', JSON.stringify({ provider: input.providerId }), now],
    );
  });
}

export async function testLiveKitProviderConnection(
  db: DatabaseAdapter,
  input: { addonId: string; actorUid: string },
): Promise<{ ok: true; message: string; checkedAt: string } | { ok: false; message: string; checkedAt: string }> {
  if (input.addonId !== LIVE_CLASS_ADDON_ID) throw new Error('This addon is not available in the trusted provider catalog.');
  const row = await db.get<{ provider_id: string; endpoint_origin: string; encrypted_credentials_json: string }>(
    'SELECT provider_id, endpoint_origin, encrypted_credentials_json FROM addon_provider_configs WHERE addon_id = ?',
    [input.addonId],
  );
  if (!row || row.provider_id !== LIVEKIT_PROVIDER_ID) throw new Error('Save a LiveKit provider configuration before testing the connection.');
  let safeMessage = 'LiveKit connection test passed.';
  let ok = false;
  try {
    const encrypted = JSON.parse(row.encrypted_credentials_json) as EncryptedSecret;
    const credentials = JSON.parse(decryptProviderSecret(encrypted)) as Record<string, unknown>;
    const config = validateLiveKitConfig({ endpoint: row.endpoint_origin, ...credentials });
    await callLiveKitRoomList(config);
    ok = true;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    safeMessage = message.startsWith('LiveKit ') || message.startsWith('Provider ')
      ? message.slice(0, 180)
      : 'LiveKit connection test failed. Check the endpoint and credentials.';
  }

  const checkedAt = new Date().toISOString();
  await db.transaction(async (tx) => {
    const addon = await tx.get<{ lifecycle_state: string }>(
      'SELECT lifecycle_state FROM addon_registry WHERE addon_id = ?', [input.addonId],
    );
    if (!addon) throw new Error('Live Class addon is not installed.');
    const nextState = ok
      ? (['configured', 'degraded'].includes(addon.lifecycle_state) ? 'tested' : addon.lifecycle_state)
      : (addon.lifecycle_state === 'enabled' ? 'degraded' : addon.lifecycle_state);
    await tx.run(
      'UPDATE addon_registry SET lifecycle_state = ?, last_test_status = ?, last_test_at = ?, last_error_summary = ?, updated_at = ?, updated_by = ? WHERE addon_id = ?',
      [nextState, ok ? 'passed' : 'failed', checkedAt, ok ? '' : safeMessage, checkedAt, input.actorUid, input.addonId],
    );
    await tx.run(
      'INSERT INTO addon_audit_events (id, addon_id, actor_uid, action, outcome, safe_details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), input.addonId, input.actorUid, 'provider_connection_test', ok ? 'success' : 'failure', JSON.stringify({ provider: LIVEKIT_PROVIDER_ID, testStatus: ok ? 'passed' : 'failed' }), checkedAt],
    );
  });
  return { ok, message: safeMessage, checkedAt };
}


export interface LiveKitServiceConfig {
  liveKitUrl: string;
  apiKey: string;
  apiSecret: string;
}

/**
 * Resolve the active LiveKit addon configuration. Existing environment-based
 * installations remain supported only until an Admin saves a DB provider config.
 * Once a DB config exists, the addon must be enabled before it can serve classes.
 */
export async function getLiveKitServiceConfig(db: DatabaseAdapter, allowDegradedCleanup = false): Promise<LiveKitServiceConfig | undefined> {
  const row = await db.get<{
    lifecycle_state: string;
    last_test_status: string;
    provider_id: string | null;
    endpoint_origin: string | null;
    encrypted_credentials_json: string | null;
  }>(
    `SELECT r.lifecycle_state, r.last_test_status, c.provider_id, c.endpoint_origin, c.encrypted_credentials_json
     FROM addon_registry r
     LEFT JOIN addon_provider_configs c ON c.addon_id = r.addon_id
     WHERE r.addon_id = ?`,
    [LIVE_CLASS_ADDON_ID],
  );

  if (row && !row.encrypted_credentials_json && row.lifecycle_state !== 'installed') return undefined;

  if (row?.encrypted_credentials_json) {
    if ((row.lifecycle_state !== 'enabled' && !(allowDegradedCleanup && row.lifecycle_state === 'degraded'))
      || (row.last_test_status !== 'passed' && !allowDegradedCleanup)
      || row.provider_id !== LIVEKIT_PROVIDER_ID || !row.endpoint_origin) {
      return undefined;
    }
    try {
      const credentials = JSON.parse(decryptProviderSecret(JSON.parse(row.encrypted_credentials_json) as EncryptedSecret)) as Record<string, unknown>;
      const config = validateLiveKitConfig({
        endpoint: row.endpoint_origin,
        apiKey: credentials.apiKey,
        apiSecret: credentials.apiSecret,
      });
      return { liveKitUrl: config.endpoint, apiKey: config.apiKey, apiSecret: config.apiSecret };
    } catch {
      return undefined;
    }
  }

  // Backward compatibility for sites that already configured LiveKit through
  // server environment variables before the optional Addon Manager existed.
  const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) return undefined;
  try {
    const config = validateLiveKitConfig({ endpoint: liveKitUrl, apiKey, apiSecret });
    return { liveKitUrl: config.endpoint, apiKey: config.apiKey, apiSecret: config.apiSecret };
  } catch {
    return undefined;
  }
}

export interface LiveKitApiResponse {
  status: number;
  ok: boolean;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}

type LiveKitApiRequester = (
  config: LiveKitServiceConfig,
  method: string,
  payload: Record<string, unknown>,
  bearerToken: string,
) => Promise<LiveKitApiResponse>;

let liveKitApiRequestOverrideForTests: LiveKitApiRequester | undefined;

/** Inject a deterministic RoomService response in automated tests; production uses pinned HTTPS. */
export function setLiveKitApiRequestOverrideForTests(override?: LiveKitApiRequester) {
  liveKitApiRequestOverrideForTests = override;
}

/** A pinned-DNS, redirect-disabled, bounded HTTPS call to LiveKit RoomService. */
export async function liveKitApiRequest(
  config: LiveKitServiceConfig,
  method: string,
  payload: Record<string, unknown>,
  bearerToken: string,
): Promise<LiveKitApiResponse> {
  if (liveKitApiRequestOverrideForTests) return liveKitApiRequestOverrideForTests(config, method, payload, bearerToken);
  const secureEndpoint = `https://${new URL(config.liveKitUrl).host}`;
  const resolved = await resolveSafeProviderEndpoint(secureEndpoint);
  const target = new URL(`/twirp/livekit.RoomService/${method}`, resolved.url);
  const selected = resolved.addresses[0];
  const body = Buffer.from(JSON.stringify(payload), 'utf8');

  return new Promise((resolve, reject) => {
    const pinnedLookup = ((hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
      if (hostname.toLowerCase() !== target.hostname.toLowerCase()) {
        callback(new Error('Unexpected provider hostname.'), options?.all ? [] : undefined);
        return;
      }
      if (options?.all) callback(null, [{ address: selected.address, family: selected.family }]);
      else callback(null, selected.address, selected.family);
    }) as never;

    const request = httpsRequest(target, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Content-Length': String(body.length),
      },
      lookup: pinnedLookup,
    }, (response: IncomingMessage) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += buffer.length;
        if (size > 1_048_576) {
          request.destroy(new Error('LiveKit response exceeded the safe size limit.'));
          return;
        }
        chunks.push(buffer);
      });
      response.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        const status = response.statusCode || 0;
        resolve({
          status,
          ok: status >= 200 && status < 300,
          text: async () => raw,
          json: async () => JSON.parse(raw || '{}') as unknown,
        });
      });
    });
    request.setTimeout(8_000, () => request.destroy(new Error('LiveKit request timed out.')));
    request.on('error', () => reject(new Error('Could not securely connect to the configured LiveKit endpoint.')));
    request.end(body);
  });
}
