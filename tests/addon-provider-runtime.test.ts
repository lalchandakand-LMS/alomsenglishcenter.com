import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations } from '../server/db/adapter.js';
import { encryptProviderSecret } from '../server/services/addonCredentials.js';
import { getLiveKitServiceConfig, liveKitApiRequest } from '../server/services/addonProviders.js';

test('LiveKit classroom runtime reads encrypted credentials only after Admin enables the addon', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const secret = 'runtime-test-secret-'.padEnd(48, 'x');
    const encrypted = encryptProviderSecret(JSON.stringify({
      apiKey: 'runtime-test-key',
      apiSecret: secret,
    }));
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO addon_provider_configs (addon_id, provider_id, endpoint_origin, encrypted_credentials_json, credential_version, configured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['aec.live-class', 'livekit', 'wss://media.example.com', JSON.stringify(encrypted), encrypted.version, now, now],
    );

    await db.run("UPDATE addon_registry SET lifecycle_state = 'tested' WHERE addon_id = ?", ['aec.live-class']);
    assert.equal(await getLiveKitServiceConfig(db), undefined);

    await db.run("UPDATE addon_registry SET lifecycle_state = 'enabled', last_test_status = 'passed' WHERE addon_id = ?", ['aec.live-class']);
    assert.deepEqual(await getLiveKitServiceConfig(db), {
      liveKitUrl: 'wss://media.example.com',
      apiKey: 'runtime-test-key',
      apiSecret: secret,
    });

    await db.run("UPDATE addon_registry SET lifecycle_state = 'degraded', last_test_status = 'failed' WHERE addon_id = ?", ['aec.live-class']);
    assert.equal(await getLiveKitServiceConfig(db), undefined);
    assert.deepEqual(await getLiveKitServiceConfig(db, true), {
      liveKitUrl: 'wss://media.example.com',
      apiKey: 'runtime-test-key',
      apiSecret: secret,
    });

    await db.run("UPDATE addon_registry SET lifecycle_state = 'disabled' WHERE addon_id = ?", ['aec.live-class']);
    assert.equal(await getLiveKitServiceConfig(db, true), undefined);
  } finally {
    await db.close();
  }
});

test('LiveKit API requests reject private endpoints before opening a network connection', async () => {
  await assert.rejects(liveKitApiRequest({
    liveKitUrl: 'wss://127.0.0.1',
    apiKey: 'runtime-test-key',
    apiSecret: 'runtime-test-secret-'.padEnd(48, 'x'),
  }, 'ListRooms', {}, 'not-a-real-token'), /Private, loopback, and link-local provider addresses are not allowed/);
});
