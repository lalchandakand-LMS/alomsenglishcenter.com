import { getDb } from '../server/db/adapter.js';
import { restoreBackupSnapshot } from '../server/services/updateManager.js';

async function main() {
  const backupId = process.argv[2];
  if (!backupId) {
    console.error('Usage: npm run restore -- <backup-id>');
    process.exit(1);
  }
  const db = getDb();
  const res = await restoreBackupSnapshot(backupId, 'cli@alomsenglishcenter.com', db);
  console.log(
    `[restore] Restored snapshot ${backupId} (version ${res.restoredVersion}, ${res.tablesRestored} tables).`
  );
  await db.close();
}

main().catch((err) => {
  console.error('[restore] Failed:', err);
  process.exit(1);
});
