import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ENV, PLATFORM_VERSION } from '../config/env.js';
import { getDb, type DatabaseAdapter } from '../db/adapter.js';

const BACKUP_TABLES = [
  'users',
  'branches',
  'categories',
  'courses',
  'lessons',
  'live_classes',
  'live_class_bookings',
  'coupons',
  'enrollments',
  'exams',
  'exam_questions',
  'exam_attempts',
  'assignments',
  'assignment_submissions',
  'attendance_records',
  'attendance_dedup_keys',
  'payment_transactions',
  'certificates',
  'guardian_reports',
  'branch_managers',
  'site_settings',
  'activity_logs',
] as const;

export interface UpdatePackageManifest {
  version: string;
  changelog: string;
  minVersion?: string;
  payload: {
    siteSettingsPatch?: Record<string, unknown>;
    noticesToAdd?: Array<{
      id: string;
      branchName?: string;
      titleBn: string;
      titleEn: string;
      bodyBn: string;
      bodyEn: string;
      dateLabel: string;
      active: boolean;
    }>;
    couponsToUpsert?: Array<{
      id: string;
      code: string;
      discountPercent: number;
      active: boolean;
    }>;
  };
  payloadSha256: string;
  signature: string;
  simulateFailure?: boolean;
}

export function computePayloadSha256(payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
}

export function signUpdateManifest(manifest: Omit<UpdatePackageManifest, 'payloadSha256' | 'signature'>): {
  payloadSha256: string;
  signature: string;
} {
  const payloadSha256 = computePayloadSha256(manifest.payload);
  const canonical = `${manifest.version}|${manifest.changelog}|${payloadSha256}`;
  const signature = crypto
    .createHmac('sha256', ENV.updateSigningSecret)
    .update(canonical)
    .digest('hex');
  return { payloadSha256, signature };
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export function verifyUpdateManifest(manifest: UpdatePackageManifest): {
  valid: boolean;
  reason?: string;
  sha256?: string;
} {
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, reason: 'Malformed update manifest.' };
  }
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || '')) {
    return { valid: false, reason: 'Invalid semantic version (expected x.y.z).' };
  }
  if (!manifest.changelog || typeof manifest.changelog !== 'string') {
    return { valid: false, reason: 'Changelog description is required.' };
  }
  if (!manifest.payload || typeof manifest.payload !== 'object') {
    return { valid: false, reason: 'Update payload is missing.' };
  }
  if (!manifest.payloadSha256 || !manifest.signature) {
    return { valid: false, reason: 'Unverified update rejected: missing SHA-256 checksum or HMAC signature.' };
  }
  const actualSha = computePayloadSha256(manifest.payload);
  if (actualSha !== manifest.payloadSha256) {
    return { valid: false, reason: 'Checksum mismatch: update payload may be corrupted or tampered.' };
  }
  const canonical = `${manifest.version}|${manifest.changelog}|${actualSha}`;
  const expectedSig = crypto
    .createHmac('sha256', ENV.updateSigningSecret)
    .update(canonical)
    .digest('hex');
  const sigBuf = Buffer.from(manifest.signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Digital signature verification failed. Execution blocked.' };
  }
  return { valid: true, sha256: actualSha };
}

export async function getCurrentPlatformVersion(db: DatabaseAdapter = getDb()): Promise<string> {
  const row = await db.get<Record<string, unknown>>(
    "SELECT setting_json FROM site_settings WHERE setting_key = 'platform_version'"
  );
  if (row?.setting_json) {
    try {
      const parsed = JSON.parse(String(row.setting_json)) as { version?: string };
      if (parsed.version) return parsed.version;
    } catch {
      // ignore
    }
  }
  return PLATFORM_VERSION;
}

export async function createBackupSnapshot(options: {
  label: string;
  backupType: 'manual' | 'pre_update' | 'pre_rollback';
  createdBy: string;
  db?: DatabaseAdapter;
}): Promise<{ id: string; version: string; checksumSha256: string; createdAt: string }> {
  const db = options.db ?? getDb();
  // Read the version marker and every backup table from one transaction so
  // concurrent writes cannot produce a snapshot assembled from different times.
  const { version, tables } = await db.transaction(async (tx) => {
    const snapshotVersion = await getCurrentPlatformVersion(tx);
    const snapshotTables: Record<string, Record<string, unknown>[]> = {};
    for (const table of BACKUP_TABLES) {
      snapshotTables[table] = await tx.all<Record<string, unknown>>(`SELECT * FROM ${table}`);
    }
    return { version: snapshotVersion, tables: snapshotTables };
  });
  const payloadJson = JSON.stringify({ version, exportedAt: new Date().toISOString(), tables });
  const checksumSha256 = crypto.createHash('sha256').update(payloadJson).digest('hex');
  const id = `bkp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();

  await db.run(
    'INSERT INTO system_backups (id, version, label, backup_type, checksum_sha256, payload_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, version, options.label, options.backupType, checksumSha256, payloadJson, options.createdBy, createdAt]
  );

  try {
    fs.mkdirSync(ENV.backupDir, { recursive: true });
    fs.writeFileSync(path.join(ENV.backupDir, `${id}.json`), payloadJson, 'utf8');
  } catch {
    // Non-fatal if filesystem backup dir is read-only; DB holds full payload
  }

  return { id, version, checksumSha256, createdAt };
}

export async function restoreBackupSnapshot(
  backupId: string,
  restoredBy: string,
  db: DatabaseAdapter = getDb(),
  skipPreRestoreBackup = false
): Promise<{ restoredVersion: string; tablesRestored: number }> {
  const row = await db.get<Record<string, unknown>>(
    'SELECT * FROM system_backups WHERE id = ?',
    [backupId]
  );
  if (!row) {
    throw new Error('Backup snapshot not found.');
  }
  const payloadJson = String(row.payload_json);
  const actualSha = crypto.createHash('sha256').update(payloadJson).digest('hex');
  if (actualSha !== String(row.checksum_sha256)) {
    throw new Error('Backup integrity check failed (checksum mismatch).');
  }

  // Validate the complete snapshot before creating a safety copy or deleting any
  // live rows. A checksum alone proves byte integrity, not payload completeness.
  let parsed: { version: string; tables: Record<string, Record<string, unknown>[]> };
  try {
    const candidate = JSON.parse(payloadJson) as unknown;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('Backup payload must be an object.');
    }
    const snapshot = candidate as Record<string, unknown>;
    if (typeof snapshot.version !== 'string' || !snapshot.version.trim()) {
      throw new Error('Backup payload version is missing.');
    }
    if (!snapshot.tables || typeof snapshot.tables !== 'object' || Array.isArray(snapshot.tables)) {
      throw new Error('Backup payload tables are missing or invalid.');
    }
    const tableData = snapshot.tables as Record<string, unknown>;
    for (const table of BACKUP_TABLES) {
      const rows = tableData[table];
      if (!Array.isArray(rows)) {
        throw new Error(`Backup payload is missing a valid row list for table "${table}".`);
      }
      for (const [index, record] of rows.entries()) {
        if (!record || typeof record !== 'object' || Array.isArray(record)) {
          throw new Error(`Backup payload contains an invalid row in table "${table}" at index ${index}.`);
        }
        if (Object.keys(record).some((column) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(column))) {
          throw new Error(`Backup payload contains an invalid column name in table "${table}".`);
        }
      }
    }
    parsed = {
      version: snapshot.version,
      tables: tableData as Record<string, Record<string, unknown>[]>,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid backup payload.';
    throw new Error(`Backup payload validation failed: ${message}`);
  }

  if (!skipPreRestoreBackup) {
    await createBackupSnapshot({
      label: `Auto-safety before restoring ${backupId}`,
      backupType: 'pre_rollback',
      createdBy: restoredBy,
      db,
    });
  }

  let tablesRestored = 0;
  await db.transaction(async (tx) => {
    // Delete dependent tables first, then restore in parent-first backup order.
    for (const table of [...BACKUP_TABLES].reverse()) {
      await tx.run(`DELETE FROM ${table}`);
    }
    for (const table of BACKUP_TABLES) {
      const rows = parsed.tables?.[table];
      if (!Array.isArray(rows)) continue;
      for (const rec of rows) {
        const cols = Object.keys(rec);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => {
          const val = rec[c];
          if (val === undefined || val === null) return null;
          if (typeof val === 'boolean') return val ? 1 : 0;
          return typeof val === 'number' || typeof val === 'string' ? val : JSON.stringify(val);
        });
        await tx.run(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
          values
        );
      }
      tablesRestored += 1;
    }

    if (!Array.isArray(parsed.tables?.attendance_dedup_keys) && Array.isArray(parsed.tables?.attendance_records)) {
      await tx.run('DELETE FROM attendance_dedup_keys');
      for (const att of parsed.tables.attendance_records) {
        const stuId = String(att.student_id || '');
        const cKey = String(att.course_id || att.course_title || '');
        const sDate = String(att.session_date || '');
        const mMode = String(att.mode || 'offline');
        const rId = String(att.id || '');
        if (!stuId || !cKey || !sDate || !rId) continue;
        await tx.run(
          'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
          [stuId, cKey, sDate, mMode, rId]
        );
      }
    }
  });

  await db.run(
    'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      restoredBy,
      'admin',
      'backup_restore',
      `Restored system backup ${backupId} (v${parsed.version}) across ${tablesRestored} tables`,
      new Date().toISOString(),
    ]
  );

  return { restoredVersion: parsed.version, tablesRestored };
}

export async function applyVerifiedUpdate(
  manifest: UpdatePackageManifest,
  actorEmail: string,
  db: DatabaseAdapter = getDb()
): Promise<{
  releaseId: string;
  version: string;
  backupId: string;
  status: 'applied' | 'failed';
  rolledBackAutomatically: boolean;
  errorMessage?: string;
}> {
  const check = verifyUpdateManifest(manifest);
  if (!check.valid) {
    throw new Error(check.reason || 'Update verification failed.');
  }

  const currentVersion = await getCurrentPlatformVersion(db);
  if (compareSemver(manifest.version, currentVersion) <= 0) {
    throw new Error(
      `Version ${manifest.version} must be higher than current version ${currentVersion}.`
    );
  }

  // Step 1: Mandatory Pre-Update Backup
  const backup = await createBackupSnapshot({
    label: `Pre-update snapshot before v${manifest.version}`,
    backupType: 'pre_update',
    createdBy: actorEmail,
    db,
  });

  const releaseId = `rel-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const now = new Date().toISOString();

  try {
    await db.transaction(async (tx) => {
      const mainRow = await tx.get<Record<string, unknown>>(
        "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
      );
      const currentSettings = mainRow?.setting_json
        ? (JSON.parse(String(mainRow.setting_json)) as Record<string, unknown>)
        : {};

      const nextSettings: Record<string, unknown> = {
        ...currentSettings,
        ...(manifest.payload.siteSettingsPatch || {}),
      };

      if (Array.isArray(manifest.payload.noticesToAdd) && manifest.payload.noticesToAdd.length > 0) {
        const existingNotices = Array.isArray(nextSettings.notices)
          ? (nextSettings.notices as Array<Record<string, unknown>>)
          : [];
        nextSettings.notices = [...manifest.payload.noticesToAdd, ...existingNotices];
      }

      if (mainRow) {
        await tx.run(
          "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
          [JSON.stringify(nextSettings), now]
        );
      }

      if (Array.isArray(manifest.payload.couponsToUpsert)) {
        for (const c of manifest.payload.couponsToUpsert) {
          const exists = await tx.get<{ id: string }>(
            'SELECT id FROM coupons WHERE id = ? OR UPPER(code) = UPPER(?)',
            [c.id, c.code]
          );
          if (exists) {
            await tx.run(
              'UPDATE coupons SET discount_percent = ?, active = ? WHERE id = ?',
              [c.discountPercent, c.active ? 1 : 0, exists.id]
            );
          } else {
            await tx.run(
              'INSERT INTO coupons (id, code, discount_percent, active, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
              [c.id, c.code.toUpperCase(), c.discountPercent, c.active ? 1 : 0, '', now]
            );
          }
        }
      }

      if (manifest.simulateFailure) {
        throw new Error('Simulated package post-install health check failure.');
      }

      const verRow = await tx.get<Record<string, unknown>>(
        "SELECT setting_key FROM site_settings WHERE setting_key = 'platform_version'"
      );
      const verJson = JSON.stringify({ version: manifest.version, updatedAt: now });
      if (verRow) {
        await tx.run(
          "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'platform_version'",
          [verJson, now]
        );
      } else {
        await tx.run(
          "INSERT INTO site_settings (setting_key, setting_json, updated_at) VALUES ('platform_version', ?, ?)",
          [verJson, now]
        );
      }
    });

    await db.run(
      'INSERT INTO platform_releases (id, version, changelog, package_sha256, package_signature, status, backup_id, applied_by, applied_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        releaseId,
        manifest.version,
        manifest.changelog,
        manifest.payloadSha256,
        manifest.signature,
        'applied',
        backup.id,
        actorEmail,
        now,
      ]
    );

    return {
      releaseId,
      version: manifest.version,
      backupId: backup.id,
      status: 'applied',
      rolledBackAutomatically: false,
    };
  } catch (err) {
    // Automatic failure detection + rollback to pre-update backup
    await restoreBackupSnapshot(backup.id, actorEmail, db, true);
    await db.run(
      'INSERT INTO platform_releases (id, version, changelog, package_sha256, package_signature, status, backup_id, applied_by, applied_at, rolled_back_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        releaseId,
        manifest.version,
        manifest.changelog,
        manifest.payloadSha256,
        manifest.signature,
        'failed',
        backup.id,
        actorEmail,
        now,
        new Date().toISOString(),
      ]
    );
    return {
      releaseId,
      version: currentVersion,
      backupId: backup.id,
      status: 'failed',
      rolledBackAutomatically: true,
      errorMessage: err instanceof Error ? err.message : 'Update failed and auto-rolled back.',
    };
  }
}

export async function rollbackReleaseById(
  releaseId: string,
  actorEmail: string,
  db: DatabaseAdapter = getDb()
): Promise<{ restoredVersion: string; releaseId: string }> {
  const rel = await db.get<Record<string, unknown>>(
    'SELECT * FROM platform_releases WHERE id = ?',
    [releaseId]
  );
  if (!rel) {
    throw new Error('Release record not found.');
  }
  const res = await restoreBackupSnapshot(String(rel.backup_id), actorEmail, db, true);
  await db.run(
    "UPDATE platform_releases SET status = 'rolled_back', rolled_back_at = ? WHERE id = ?",
    [new Date().toISOString(), releaseId]
  );
  return { restoredVersion: res.restoredVersion, releaseId };
}
