import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptProviderSecret, encryptProviderSecret, validateProviderEndpoint } from '../server/services/addonCredentials.js';

test('provider credentials encrypt and decrypt with authenticated encryption', () => {
  const secret = 'livekit-secret-value-that-must-not-leak';
  const encrypted = encryptProviderSecret(secret);
  assert.notEqual(encrypted.ciphertext, secret);
  assert.equal(decryptProviderSecret(encrypted), secret);
  assert.equal(JSON.stringify(encrypted).includes(secret), false);
});

test('provider credential authentication rejects tampering', () => {
  const encrypted = encryptProviderSecret('secret-value');
  encrypted.ciphertext = Buffer.from('tampered').toString('base64');
  assert.throws(() => decryptProviderSecret(encrypted));
});

test('provider endpoint validation accepts secure public origins', () => {
  assert.equal(validateProviderEndpoint('wss://media.example.com').hostname, 'media.example.com');
  assert.equal(validateProviderEndpoint('https://api.example.com', ['https:']).protocol, 'https:');
});

test('provider endpoint validation rejects insecure and private targets', () => {
  for (const value of ['http://media.example.com', 'ws://media.example.com', 'https://localhost', 'https://127.0.0.1', 'https://192.168.1.10', 'https://10.0.0.2', 'https://172.16.0.2', 'https://media.example.com/path']) {
    assert.throws(() => validateProviderEndpoint(value), value);
  }
});

import { createDatabaseAdapter, runMigrations } from '../server/db/adapter.js';

test('SQLite migrations create isolated addon state, encrypted config, and audit tables', async () => {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    for (const table of ['addon_registry', 'addon_provider_configs', 'addon_audit_events']) {
      const row = await db.get<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [table]
      );
      assert.equal(row?.name, table);
    }
  } finally {
    await db.close();
  }
});
