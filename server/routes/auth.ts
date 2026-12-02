import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import {
  checkRateLimit,
  clearSessionCookie,
  hashSecret,
  mapDbUserToProfile,
  requireAuth,
  resetRateLimit,
  setSessionCookie,
  signSessionToken,
  verifySecret,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { isSafeImageSrc } from '../../src/utils/lmsLogic.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  try {
    const body = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      phone?: string;
      branchId?: string;
    };

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const displayName = (body.displayName || '').trim();
    const phone = (body.phone || '').trim();
    const rawBranch = (body.branchId || '').trim();
    const branchId = rawBranch === 'branch-uttara' ? 'camp-uttara' : rawBranch;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const db = getDb();
    const existing = await db.get<{ uid: string }>(
      'SELECT uid FROM users WHERE email = ?',
      [email]
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const uid = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const passHash = await hashSecret(password);
    const now = new Date().toISOString();

    // Self-registration ALWAYS forces 'student' role
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [uid, uid, email, passHash, displayName, phone, 'student', branchId, now]
    );

    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        email,
        'student',
        'student_register',
        `New student registered: ${displayName} (${email})`,
        now,
      ]
    );

    const token = signSessionToken(uid, 'student');
    setSessionCookie(res, token, req);

    res.status(201).json({
      token,
      user: {
        id: uid,
        uid,
        email,
        displayName,
        phone,
        role: 'student',
        branchId,
        active: true,
        createdAt: now,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Registration failed.',
    });
  }
});

authRouter.post('/register-teacher', async (req, res) => {
  try {
    const body = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      phone?: string;
      branchId?: string;
      qualification?: string;
      experience?: string;
      bio?: string;
      portfolioUrl?: string;
    };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const displayName = (body.displayName || '').trim();
    const phone = (body.phone || '').trim();
    const branchId = (body.branchId || '').trim();
    const qualification = (body.qualification || '').trim();
    const experience = (body.experience || '').trim();
    const bio = (body.bio || '').trim();
    const portfolioUrl = (body.portfolioUrl || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!phone) {
      res.status(400).json({ error: 'Phone number is required for teacher applications.' });
      return;
    }

    const db = getDb();
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const uid = `usr-tch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const appId = `app-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const passHash = await hashSecret(password);
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)',
        [uid, uid, email, passHash, displayName, phone, 'teacher', branchId, now]
      );
      await tx.run(
        `INSERT INTO role_applications (id, user_id, display_name, email, phone, requested_role, branch_id, qualification, experience, bio, portfolio_url, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'teacher', ?, ?, ?, ?, ?, 'pending', ?)`,
        [appId, uid, displayName, email, phone, branchId, qualification, experience, bio, portfolioUrl, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          email,
          'teacher',
          'teacher_application_submitted',
          `Teacher application received from ${displayName} (${email}) — awaiting Admin approval`,
          now,
        ]
      );
    });

    res.status(201).json({
      pendingApproval: true,
      applicationId: appId,
      message: 'Your Teacher application has been submitted! Once approved by Admin, you can sign in to access your Teacher Panel.',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Teacher application failed.' });
  }
});

authRouter.post('/register-guardian', async (req, res) => {
  try {
    const body = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      phone?: string;
      studentEmail?: string;
      relation?: string;
      branchId?: string;
    };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const displayName = (body.displayName || '').trim();
    const phone = (body.phone || '').trim();
    const studentEmail = (body.studentEmail || '').trim().toLowerCase();
    const relation = (body.relation || 'Parent / Guardian').trim();
    const branchId = (body.branchId || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid guardian email address.' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!studentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
      res.status(400).json({ error: 'Please provide your child/student registered email address.' });
      return;
    }

    const db = getDb();
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const uid = `usr-grd-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const appId = `app-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const passHash = await hashSecret(password);
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)',
        [uid, uid, email, passHash, displayName, phone, 'guardian', branchId, now]
      );
      await tx.run(
        `INSERT INTO role_applications (id, user_id, display_name, email, phone, requested_role, branch_id, student_email, relation, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'guardian', ?, ?, ?, 'pending', ?)`,
        [appId, uid, displayName, email, phone, branchId, studentEmail, relation, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          email,
          'guardian',
          'guardian_registration_pending',
          `Guardian registration from ${displayName} (${email}) linked to student ${studentEmail} — pending Admin approval`,
          now,
        ]
      );
    });

    res.status(201).json({
      pendingApproval: true,
      applicationId: appId,
      message: 'Guardian registration submitted! An Admin will verify and approve your account before Guardian Portal access is enabled.',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Guardian registration failed.' });
  }
});

authRouter.post('/register-affiliate', async (req, res) => {
  try {
    const body = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      phone?: string;
      payoutMethod?: string;
      payoutAccount?: string;
      bio?: string;
      portfolioUrl?: string;
      preferredCode?: string;
    };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const displayName = (body.displayName || '').trim();
    const phone = (body.phone || '').trim();
    const payoutMethod = (body.payoutMethod || 'bKash').trim();
    const payoutAccount = (body.payoutAccount || phone).trim();
    const bio = (body.bio || '').trim();
    const portfolioUrl = (body.portfolioUrl || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!phone || !payoutAccount) {
      res.status(400).json({ error: 'Phone number and payout account are required.' });
      return;
    }

    const db = getDb();
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const rawPrefix = (body.preferredCode || displayName.split(/\s+/)[0] || 'AFF')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) || 'PARTNER';
    const referralCode = `${rawPrefix}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const uid = `usr-aff-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const appId = `app-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const passHash = await hashSecret(password);
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)',
        [uid, uid, email, passHash, displayName, phone, 'affiliate', '', now]
      );
      await tx.run(
        `INSERT INTO role_applications (id, user_id, display_name, email, phone, requested_role, bio, portfolio_url, payout_method, payout_account, referral_code, commission_percent, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'affiliate', ?, ?, ?, ?, ?, 15, 'pending', ?)`,
        [appId, uid, displayName, email, phone, bio, portfolioUrl, payoutMethod, payoutAccount, referralCode, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          email,
          'affiliate',
          'affiliate_registration_pending',
          `Affiliate partner registration from ${displayName} (${email}) code ${referralCode} — pending Admin approval`,
          now,
        ]
      );
    });

    res.status(201).json({
      pendingApproval: true,
      applicationId: appId,
      referralCode,
      message: 'Affiliate registration submitted! Admin approval will activate your Affiliate Portal and referral coupon code.',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Affiliate registration failed.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const body = req.body as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const rateKey = `login:${req.ip || 'local'}:${email}`;
    const limit = checkRateLimit(rateKey, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Please wait ${limit.retryAfterSeconds}s and try again.`,
      });
      return;
    }

    const db = getDb();
    const row = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    if (!row) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifySecret(password, String(row.password_hash || ''));
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (Number(row.active ?? 1) !== 1) {
      const appRow = await db.get<{ status: string; requested_role: string }>(
        'SELECT status, requested_role FROM role_applications WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
        [String(row.uid)]
      );
      if (appRow?.status === 'pending') {
        res.status(403).json({
          error: `Your ${appRow.requested_role} account is currently pending Admin approval. Please check back once approved.`,
        });
        return;
      }
      if (appRow?.status === 'rejected') {
        res.status(403).json({
          error: 'Your registration application was declined by the administrator.',
        });
        return;
      }
      res.status(403).json({ error: 'This account is inactive or suspended. Please contact Admin.' });
      return;
    }

    resetRateLimit(rateKey);
    const user = mapDbUserToProfile(row);
    const token = signSessionToken(user.uid, user.role);
    setSessionCookie(res, token, req);

    res.json({ token, user });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Login failed.',
    });
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/session', (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user: req.user });
});

authRouter.get('/me', (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Not signed in.' });
    return;
  }
  res.json({ user: req.user });
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const body = req.body as {
      displayName?: string;
      phone?: string;
      avatarUrl?: string;
      branchId?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    // Teacher display names are used by legacy live-class ownership records.
    // Keep them immutable in self-service until ownership is keyed by user ID.
    const nextName = user.role === 'teacher'
      ? user.displayName
      : (body.displayName ?? user.displayName).trim();
    const nextPhone = (body.phone ?? user.phone ?? '').trim();
    const rawAvatar = body.avatarUrl !== undefined ? body.avatarUrl.trim() : (user.avatarUrl || '');
    if (rawAvatar && !isSafeImageSrc(rawAvatar)) {
      res.status(400).json({ error: 'Invalid profile image URL.' });
      return;
    }
    const nextAvatar = rawAvatar;
    const db = getDb();

    let nextBranch = String(user.branchId || '').trim();
    if (user.role === 'admin') {
      const requestedBranch = (body.branchId ?? user.branchId ?? '').trim();
      const normalizedBranch = requestedBranch === 'branch-uttara' ? 'camp-uttara' : requestedBranch;
      if (normalizedBranch && normalizedBranch !== 'online') {
        const validBranch = await db.get<{ id: string }>('SELECT id FROM branches WHERE id = ?', [
          normalizedBranch,
        ]);
        if (!validBranch) {
          res.status(400).json({ error: 'Invalid campus branch selected.' });
          return;
        }
      }
      nextBranch = normalizedBranch;
    }

    if (nextName.length < 2 || nextName.length > 100) {
      res.status(400).json({ error: 'Display name must be between 2 and 100 characters.' });
      return;
    }

    if (body.newPassword && body.newPassword.length > 0) {
      if (body.newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      if (!body.currentPassword) {
        res.status(400).json({ error: 'Current password is required to set a new password.' });
        return;
      }
      const existingUser = await db.get<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE uid = ?',
        [user.uid]
      );
      const validCurrent = await verifySecret(
        body.currentPassword,
        String(existingUser?.password_hash || '')
      );
      if (!validCurrent) {
        res.status(403).json({ error: 'Current password is incorrect.' });
        return;
      }
      const nextHash = await hashSecret(body.newPassword);
      await db.run(
        'UPDATE users SET display_name = ?, phone = ?, avatar_url = ?, branch_id = ?, password_hash = ? WHERE uid = ?',
        [nextName, nextPhone, nextAvatar, nextBranch, nextHash, user.uid]
      );
    } else {
      await db.run(
        'UPDATE users SET display_name = ?, phone = ?, avatar_url = ?, branch_id = ? WHERE uid = ?',
        [nextName, nextPhone, nextAvatar, nextBranch, user.uid]
      );
    }

    const updated = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE uid = ?',
      [user.uid]
    );
    res.json({ user: updated ? mapDbUserToProfile(updated) : user });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to update profile.',
    });
  }
});
