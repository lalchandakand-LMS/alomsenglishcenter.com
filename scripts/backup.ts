import { getDb } from '../server/db/adapter.js';
import { createBackupSnapshot } from '../server/services/updateManager.js';

async function main() {
  const label = process.argv.slice(2).join(' ') || 'CLI Scheduled Backup';
  const db = getDb();
  const res = await createBackupSnapshot({
    label,
    backupType: 'manual',
    createdBy: 'cli@alomsenglishcenter.com',
    db,
  });
  console.log(`[backup] Created snapshot ${res.id} (v${res.version}, SHA-256: ${res.checksumSha256})`);
  await db.close();
}

main().catch((err) => {
  console.error('[backup] Failed:', err);
  process.exit(1);
});
