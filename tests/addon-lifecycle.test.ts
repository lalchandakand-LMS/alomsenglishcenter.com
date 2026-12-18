import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations } from '../server/db/adapter.js';
import { transitionAddonLifecycle } from '../server/services/addonLifecycle.js';

async function setup() {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  await runMigrations(db);
  await db.run(
    'INSERT INTO addon_registry (addon_id, lifecycle_state, last_test_status, installed_at, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
    ['aec.test-provider', 'installed', 'never', 'now', 'now', 'admin-1'],
  );
  return db;
}

test('addon lifecycle transitions and audit event commit atomically', async () => {
  const db = await setup();
  try {
    assert.equal(await transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'configured', actorUid: 'admin-1', action: 'configure',
      safeDetails: { provider: 'livekit' },
    }), 'configured');
    const row = await db.get<{ lifecycle_state: string }>(
      'SELECT lifecycle_state FROM addon_registry WHERE addon_id = ?', ['aec.test-provider'],
    );
    const audit = await db.get<{ action: string; safe_details_json: string }>(
      'SELECT action, safe_details_json FROM addon_audit_events WHERE addon_id = ?', ['aec.test-provider'],
    );
    assert.equal(row?.lifecycle_state, 'configured');
    assert.equal(audit?.action, 'configure');
    assert.deepEqual(JSON.parse(audit?.safe_details_json || '{}'), { provider: 'livekit' });
  } finally {
    await db.close();
  }
});

test('addon lifecycle rejects skipped transitions and does not write audit records', async () => {
  const db = await setup();
  try {
    await assert.rejects(transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'enabled', actorUid: 'admin-1', action: 'enable',
    }), /Invalid addon lifecycle transition/);
    const count = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM addon_audit_events');
    assert.equal(Number(count?.count), 0);
  } finally {
    await db.close();
  }
});


test('addon lifecycle cannot mark a provider tested or enabled without a passed test and saved config', async () => {
  const db = await setup();
  try {
    await db.run("UPDATE addon_registry SET lifecycle_state = 'tested' WHERE addon_id = ?", ['aec.test-provider']);
    await assert.rejects(transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'enabled', actorUid: 'admin-1', action: 'enable',
    }), /successful provider connection test is required/);

    await db.run("UPDATE addon_registry SET last_test_status = 'passed' WHERE addon_id = ?", ['aec.test-provider']);
    await assert.rejects(transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'enabled', actorUid: 'admin-1', action: 'enable',
    }), /saved provider configuration is required/);

    await db.run(
      'INSERT INTO addon_provider_configs (addon_id, provider_id, endpoint_origin, encrypted_credentials_json, credential_version, configured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['aec.test-provider', 'test-provider', 'https://provider.example.com', '{"version":"v1","iv":"a","tag":"b","ciphertext":"c"}', 'v1', 'now', 'now'],
    );
    assert.equal(await transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'enabled', actorUid: 'admin-1', action: 'enable',
    }), 'enabled');
  } finally {
    await db.close();
  }
});

test('addon audit metadata rejects secret-like and unapproved fields', async () => {
  const db = await setup();
  try {
    await assert.rejects(transitionAddonLifecycle(db, {
      addonId: 'aec.test-provider', nextState: 'configured', actorUid: 'admin-1', action: 'configure',
      safeDetails: { apiSecret: 'must-not-be-stored' },
    }), /unsupported or unsafe field/);
    const count = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM addon_audit_events');
    assert.equal(Number(count?.count), 0);
  } finally {
    await db.close();
  }
});
