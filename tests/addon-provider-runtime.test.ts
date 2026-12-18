import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations } from '../server/db/adapter.js';
import { encryptProviderSecret } from '../server/services/addonCredentials.js';
import { getLiveKitServiceConfig, liveKitApiRequest, saveLiveKitProviderConfig, setLiveKitApiRequestOverrideForTests, testLiveKitProviderConnection } from '../server/services/addonProviders.js';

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


test('LiveKit connection test updates addon lifecycle and audit state without creating a room', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const config = {
      endpoint: 'wss://media.example.com',
      apiKey: 'provider-test-key',
      apiSecret: 'provider-test-secret-'.padEnd(48, 'x'),
    };
    await saveLiveKitProviderConfig(db, {
      addonId: 'aec.live-class', providerId: 'livekit', config, actorUid: 'admin-1',
    });

    let requestedMethod = '';
    setLiveKitApiRequestOverrideForTests(async (_config, method) => {
      requestedMethod = method;
      const data = { rooms: [] };
      return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
    });
    const passed = await testLiveKitProviderConnection(db, { addonId: 'aec.live-class', actorUid: 'admin-1' });
    assert.equal(passed.ok, true);
    assert.equal(requestedMethod, 'ListRooms');
    const tested = await db.get<{ lifecycle_state: string; last_test_status: string }>(
      'SELECT lifecycle_state, last_test_status FROM addon_registry WHERE addon_id = ?', ['aec.live-class'],
    );
    assert.equal(tested?.lifecycle_state, 'tested');
    assert.equal(tested?.last_test_status, 'passed');

    await saveLiveKitProviderConfig(db, {
      addonId: 'aec.live-class', providerId: 'livekit', config, actorUid: 'admin-1',
    });
    setLiveKitApiRequestOverrideForTests(async () => ({
      status: 401, ok: false, json: async () => ({}), text: async () => 'unauthorized',
    }));
    const failed = await testLiveKitProviderConnection(db, { addonId: 'aec.live-class', actorUid: 'admin-1' });
    assert.equal(failed.ok, false);
    assert.match(failed.message, /rejected the API credentials/);
    const afterFailure = await db.get<{ lifecycle_state: string; last_test_status: string }>(
      'SELECT lifecycle_state, last_test_status FROM addon_registry WHERE addon_id = ?', ['aec.live-class'],
    );
    assert.equal(afterFailure?.lifecycle_state, 'configured');
    assert.equal(afterFailure?.last_test_status, 'failed');
    setLiveKitApiRequestOverrideForTests(async () => {
      await saveLiveKitProviderConfig(db, {
        addonId: 'aec.live-class',
        providerId: 'livekit',
        config: { ...config, endpoint: 'wss://new-media.example.com', apiKey: 'new-provider-test-key' },
        actorUid: 'admin-1',
      });
      const data = { rooms: [] };
      return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
    });
    const stale = await testLiveKitProviderConnection(db, { addonId: 'aec.live-class', actorUid: 'admin-1' });
    assert.equal(stale.ok, false);
    assert.match(stale.message, /configuration changed during the test/);
    const afterStale = await db.get<{ lifecycle_state: string; last_test_status: string }>(
      'SELECT lifecycle_state, last_test_status FROM addon_registry WHERE addon_id = ?', ['aec.live-class'],
    );
    assert.equal(afterStale?.lifecycle_state, 'configured');
    assert.equal(afterStale?.last_test_status, 'never');

    const audit = await db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM addon_audit_events WHERE addon_id = ? AND action = 'provider_connection_test'",
      ['aec.live-class'],
    );
    assert.equal(Number(audit?.count), 3);
  } finally {
    setLiveKitApiRequestOverrideForTests();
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
