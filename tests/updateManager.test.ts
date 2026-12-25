import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ENV } from '../server/config/env.js';
import type { DatabaseAdapter, SqlParam } from '../server/db/adapter.js';
import { createBackupSnapshot } from '../server/services/updateManager.js';

class TransactionAwareBackupDb implements DatabaseAdapter {
  readonly client = 'sqlite' as const;
  inTransaction = false;
  tableReads = 0;
  backupInserted = false;

  async exec(_sql: string): Promise<void> {}
  async get<T = Record<string, unknown>>(_sql: string, _params: SqlParam[] = []): Promise<T | undefined> {
    return undefined;
  }
  async all<T = Record<string, unknown>>(_sql: string, _params: SqlParam[] = []): Promise<T[]> {
    assert.equal(this.inTransaction, true, 'all backup tables must be read inside one transaction');
    this.tableReads += 1;
    return [] as T[];
  }
  async run(_sql: string, _params: SqlParam[] = []): Promise<{ changes: number }> {
    assert.equal(this.inTransaction, false, 'the completed snapshot should be persisted after the read transaction');
    this.backupInserted = true;
    return { changes: 1 };
  }
  async transaction<T>(fn: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    assert.equal(this.inTransaction, false, 'backup snapshot must not nest a transaction');
    this.inTransaction = true;
    try {
      return await fn(this);
    } finally {
      this.inTransaction = false;
    }
  }
  async close(): Promise<void> {}
}

test('backup snapshot reads every table in one transaction before persisting the snapshot', async () => {
  const db = new TransactionAwareBackupDb();
  const backup = await createBackupSnapshot({
    label: 'Consistent snapshot transaction regression',
    backupType: 'manual',
    createdBy: 'test@alomsenglishcenter.com',
    db,
  });

  try {
    assert.ok(db.tableReads > 0, 'backup should read the configured backup tables');
    assert.equal(db.backupInserted, true, 'backup row should be persisted after the snapshot read transaction');
    assert.equal(db.inTransaction, false);
  } finally {
    try {
      fs.unlinkSync(path.join(ENV.backupDir, `${backup.id}.json`));
    } catch {
      // The database snapshot remains isolated to the fake adapter; file cleanup is best-effort.
    }
  }
});
