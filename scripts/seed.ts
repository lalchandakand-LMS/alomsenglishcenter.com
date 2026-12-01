import { ENV } from '../server/config/env.js';
import { getDb } from '../server/db/adapter.js';
import { seedDatabase } from '../server/db/seed.js';

async function main() {
  const db = getDb();
  const res = await seedDatabase({
    db,
    adminEmail: ENV.adminInitialEmail,
    adminPassword: ENV.adminInitialPassword || undefined,
    adminPin: ENV.adminInitialPin || undefined,
    includeSampleCatalog: true,
  });

  console.log(`[seed] Catalog seeded successfully (DB: ${ENV.dbClient}).`);
  if (ENV.adminInitialPassword && ENV.adminInitialPin) {
    console.log(`[seed] Super Admin configured for: ${res.adminEmail}`);
  } else {
    console.log(
      '[seed] Super Admin password/PIN deferred to the first-run Web Installer (recommended).'
    );
  }
  await db.close();
}

main().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
