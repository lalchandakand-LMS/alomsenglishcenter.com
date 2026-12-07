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
    if (!row || Number(row.active ?? 1) !== 1) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifySecret(password, String(row.password_hash || ''));
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    resetRateLimit(rateKey);
    const user = mapDbUserToProfile(row);
    const token = signSessionToken(user.uid, user.role, undefined, Number(row.session_version ?? 0));
    setSessionCookie(res, token, req);

    res.json({ token, user });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Login failed.',
    });
  }
});

authRouter.post('/logout', async (req: AuthenticatedRequest, res) => {
  try {
    // Revoke every token issued for this account, including copied Bearer tokens.
    if (req.user?.uid) {
      await getDb().run(
        'UPDATE users SET session_version = session_version + 1 WHERE uid = ?',
        [req.user.uid]
      );
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to safely end the session. Please try again.' });
  }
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
        'UPDATE users SET display_name = ?, phone = ?, avatar_url = ?, branch_id = ?, password_hash = ?, session_version = session_version + 1 WHERE uid = ?',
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
    if (body.newPassword && updated) {
      // Keep this device signed in with the new version while revoking all older sessions.
      const token = signSessionToken(user.uid, user.role, undefined, Number(updated.session_version ?? 0));
      setSessionCookie(res, token, req);
      res.json({ user: mapDbUserToProfile(updated), token });
      return;
    }
    res.json({ user: updated ? mapDbUserToProfile(updated) : user });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to update profile.',
    });
  }
});
