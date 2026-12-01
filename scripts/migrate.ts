import { ENV } from '../server/config/env.js';
import { getDb, runMigrations } from '../server/db/adapter.js';

async function main() {
  const db = getDb();
  await runMigrations(db);
  console.log(`[migrate] Completed ${ENV.dbClient.toUpperCase()} schema migrations successfully.`);
  await db.close();
}

main().catch((err) => {
  console.error('[migrate] Failed:', err);
  process.exit(1);
});
