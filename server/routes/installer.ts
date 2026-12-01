import crypto from 'node:crypto';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb, runMigrations } from '../db/adapter.js';
import { seedDatabase } from '../db/seed.js';
import { issueAdminPinGrant, setSessionCookie, signSessionToken } from '../middleware/auth.js';

export const installerRouter = Router();

installerRouter.get('/status', async (_req, res) => {
  try {
    const db = getDb();
    await runMigrations(db);
    const admin = await db.get<{ uid: string }>(
      "SELECT uid FROM users WHERE role = 'super_admin' LIMIT 1"
    );
    const mainRow = await db.get<Record<string, unknown>>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
    );
    let brandName = "Alom's English Center";
    if (mainRow?.setting_json) {
      try {
        const parsed = JSON.parse(String(mainRow.setting_json)) as { brandName?: string };
        if (parsed.brandName) brandName = parsed.brandName;
      } catch {
        // ignore
      }
    }
    res.json({ needsSetup: !admin, dbClient: db.client, brandName });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to check installer status.',
    });
  }
});

installerRouter.post('/complete', async (req, res) => {
  try {
    const db = getDb();
    await runMigrations(db);
    const existingAdmin = await db.get<{ uid: string }>(
      "SELECT uid FROM users WHERE role = 'super_admin' LIMIT 1"
    );
    if (existingAdmin) {
      res.status(409).json({
        error: 'Installation is already complete. Sign in as Super Admin instead.',
      });
      return;
    }

    const body = req.body as {
      brandName?: string;
      adminEmail?: string;
      adminPassword?: string;
      adminPin?: string;
      includeSampleCatalog?: boolean;
    };
    const email = (body.adminEmail || '').trim().toLowerCase();
    const password = body.adminPassword || '';
    const pin = (body.adminPin || '').trim();
    const brandName = (body.brandName || "Alom's English Center").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid Super Admin email address.' });
      return;
    }
    if (password.length < 14) {
      res.status(400).json({ error: 'Super Admin password must be at least 14 characters.' });
      return;
    }
    if (!/^\d{6,12}$/.test(pin)) {
      res.status(400).json({ error: 'Admin Security PIN must be 6 to 12 digits.' });
      return;
    }

    const resSeed = await seedDatabase({
      db,
      adminEmail: email,
      adminPassword: password,
      adminPin: pin,
      brandName,
      includeSampleCatalog: body.includeSampleCatalog !== false,
    });

    // Keep starter catalog content if requested, but never leave predictable demo
    // identities and passwords enabled on a production installation.
    if (ENV.nodeEnv === 'production') {
      const demoEmails = [
        'teacher@alomsenglishcenter.com',
        'rafi.student@alomsenglishcenter.com',
        'farhana.guardian@alomsenglishcenter.com',
        'uttara.manager@alomsenglishcenter.com',
      ];
      await db.run(
        'DELETE FROM enrollments WHERE user_id IN (SELECT uid FROM users WHERE email IN (?, ?, ?, ?))',
        demoEmails
      );
      await db.run(
        'DELETE FROM users WHERE email IN (?, ?, ?, ?)',
        demoEmails
      );
    }

    const adminRow = await db.get<Record<string, unknown>>(
      'SELECT id, uid, email, display_name, phone, role, branch_id, active, created_at FROM users WHERE email = ?',
      [resSeed.adminEmail]
    );
    if (!adminRow) {
      res.status(500).json({ error: 'Failed to create Super Admin account.' });
      return;
    }

    const uid = String(adminRow.uid);
    const token = signSessionToken(uid, 'super_admin');
    setSessionCookie(res, token, req);
    const pinToken = issueAdminPinGrant(uid);

    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        email,
        'super_admin',
        'system_install',
        `Completed initial LMS installation for ${brandName}`,
        new Date().toISOString(),
      ]
    );

    res.status(201).json({
      installed: true,
      token,
      pinToken,
      user: {
        id: String(adminRow.id),
        uid,
        email: String(adminRow.email),
        displayName: String(adminRow.display_name),
        phone: String(adminRow.phone || ''),
        role: String(adminRow.role),
        branchId: String(adminRow.branch_id || ''),
        active: Number(adminRow.active ?? 1) === 1,
        createdAt: String(adminRow.created_at),
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Installation failed.',
    });
  }
});
