import crypto from 'node:crypto';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb } from '../db/adapter.js';
import {
  checkPersistentRateLimit,
  resetPersistentRateLimit,
  clearSessionCookie,
  hashSecret,
  mapDbUserToProfile,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifySecret,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { isSafeImageSrc } from '../../src/utils/lmsLogic.js';
import { hashVerificationCode, sendPasswordResetCode, sendVerificationCode } from '../services/emailVerification.js';

/** Native app sessions are limited to learner and teacher accounts; Website Admin remains web-only. */
export function isAllowedNativeAppRole(role: unknown): boolean {
  const normalizedRole = String(role || '').trim().toLowerCase();
  return normalizedRole === 'student' || normalizedRole === 'teacher';
}

const DEFAULT_VERIFICATION_SETTINGS = {
  emailEnabled: true, smsEnabled: false, smsRouteConfigured: false,
  otpExpiryMinutes: 10, maxAttempts: 5, resendCooldownSeconds: 60, resendLimitPerWindow: 3,
};
type VerificationSettings = typeof DEFAULT_VERIFICATION_SETTINGS;
async function getVerificationSettings(): Promise<VerificationSettings> {
  let row: { setting_json: string } | undefined;
  try { row = await getDb().get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'"); } catch { row = undefined; }
  let saved: Record<string, unknown> = {};
  try { saved = JSON.parse(String(row?.setting_json || '{}')) as Record<string, unknown>; } catch { saved = {}; }
  const value = (saved.verificationSettings || {}) as Record<string, unknown>;
  const bounded = (key: keyof VerificationSettings, fallback: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Number(value[key] ?? fallback) || fallback));
  return {
    emailEnabled: value.emailEnabled !== false,
    // SMS cannot be enabled until an authorized route is actually integrated.
    smsEnabled: value.smsEnabled === true && value.smsRouteConfigured === true,
    smsRouteConfigured: false,
    otpExpiryMinutes: bounded('otpExpiryMinutes', 10, 2, 30),
    maxAttempts: bounded('maxAttempts', 5, 3, 10),
    resendCooldownSeconds: bounded('resendCooldownSeconds', 60, 30, 600),
    resendLimitPerWindow: bounded('resendLimitPerWindow', 3, 1, 10),
  };
}

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const body = (req.body || {}) as {
    email?: unknown; password?: unknown; displayName?: unknown; phone?: unknown; branchId?: unknown;
  };
  let authSiteSettings: Record<string, unknown> = {};
  try {
    const settingsRow = await getDb().get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
    authSiteSettings = JSON.parse(String(settingsRow?.setting_json || '{}')) as Record<string, unknown>;
  } catch { authSiteSettings = {}; }
  const authPageSettings = (authSiteSettings.authPageSettings || {}) as Record<string, unknown>;
  if (authPageSettings.registrationEnabled === false) {
    res.status(403).json({ error: 'Student registration is currently closed. Please contact Alom’s English Center.' });
    return;
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const rawBranch = typeof body.branchId === 'string' ? body.branchId.trim() : '';
  const branchId = rawBranch === 'branch-uttara' ? 'camp-uttara' : rawBranch;

  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' }); return;
  }
  if (displayName.length < 2 || displayName.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' }); return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' }); return;
  }

  const normalizedPhone = phone.replace(/[\s()+-]/g, '');
  if (phone && !/^\d{8,15}$/.test(normalizedPhone)) {
    res.status(400).json({ error: 'Please enter a valid mobile number.' }); return;
  }

  const verificationSettings = await getVerificationSettings();
  if (!verificationSettings.emailEnabled) {
    res.status(503).json({ error: 'Email verification is currently disabled. Please contact the site administrator.' }); return;
  }

  // Throttle both network source and normalized email before any account write or mail send.
  const ipLimit = await checkPersistentRateLimit(`register-ip:${req.ip || 'local'}`, 30, 15 * 60 * 1000);
  const emailLimit = await checkPersistentRateLimit(`register-email:${email}`, 3, 15 * 60 * 1000);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const wait = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
    res.status(429).json({ error: `Too many registration attempts. Please wait ${wait}s and try again.` });
    return;
  }

  try {
    const db = getDb();
    const existing = await db.get<{ uid: string; email_verified?: number }>(
      'SELECT uid, email_verified FROM users WHERE email = ?', [email]
    );
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists or is awaiting verification. Please sign in or request a verification code.',
      });
      return;
    }
    if (normalizedPhone) {
      const existingPhone = await db.get<{ uid: string }>(
        `SELECT uid FROM users
         WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ?
         LIMIT 1`,
        [normalizedPhone],
      );
      if (existingPhone) {
        res.status(409).json({ error: 'This mobile number is already linked to an account. Please sign in with it or use another number.' });
        return;
      }
    }

    const uid = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const passHash = await hashSecret(password);
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)',
      [uid, uid, email, passHash, displayName, phone, 'student', branchId, now]
    );

    const code = String(crypto.randomInt(100000, 1000000));
    const codeId = `ev-${crypto.randomBytes(12).toString('hex')}`;
    await db.run(
      'INSERT INTO email_verification_codes (id, user_uid, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [codeId, uid, email, hashVerificationCode(code), Date.now() + verificationSettings.otpExpiryMinutes * 60 * 1000, now]
    );
    try {
      await sendVerificationCode(email, code, verificationSettings.otpExpiryMinutes);
    } catch {
      await db.run('DELETE FROM email_verification_codes WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM users WHERE uid = ? AND email_verified = 0', [uid]);
      res.status(503).json({ error: 'We could not send the verification email. Please try again later.' });
      return;
    }

    // Store privacy-preserving registration signals only. Raw IP and user-agent are never persisted.
    try {
      const ip = String(req.ip || '').trim();
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 512);
      const fingerprint = (value: string) => value
        ? crypto.createHmac('sha256', ENV.sessionSecret).update(value).digest('hex')
        : '';
      const signal = {
        ipFingerprint: fingerprint(ip),
        clientSignature: fingerprint(ip && userAgent ? `${ip}|${userAgent}` : ''),
      };
      await db.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, email, 'student', 'student_registration', JSON.stringify(signal), now]
      );
    } catch {
      // Risk signals are best-effort and must never block a legitimate registration.
    }

    res.status(201).json({
      verificationRequired: true,
      email,
      message: 'A 6-digit verification code has been sent to your email.',
    });
  } catch {
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/verify-email', async (req, res) => {
  try {
    const body = (req.body || {}) as { email?: unknown; code?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter the email address and 6-digit verification code.' }); return;
    }
    const ipLimit = await checkPersistentRateLimit(`verify-email-ip:${req.ip || 'local'}`, 20, 15 * 60 * 1000);
    const emailLimit = await checkPersistentRateLimit(`verify-email:${email}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const wait = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
      res.status(429).json({ error: `Too many verification attempts. Please wait ${wait}s.` }); return;
    }

    const verificationSettings = await getVerificationSettings();
    if (!verificationSettings.emailEnabled) {
      res.status(503).json({ error: 'Email verification is currently disabled. Please contact the site administrator.' }); return;
    }
    const db = getDb();
    const userRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE email = ? AND active = 1', [email]
    );
    if (!userRow) { res.status(400).json({ error: 'Invalid or expired verification code.' }); return; }
    // Reject native-app Admin verification before consuming the OTP or activating the account.
    // Admin access remains exclusive to the Website Admin control center.
    if (req.get('X-AEC-Client') === 'mobile' && !isAllowedNativeAppRole(userRow.role)) {
      res.status(403).json({ error: 'Admin account পরিচালনার জন্য Website Admin ব্যবহার করুন। এই App-এ Student ও Teacher account ব্যবহার করা যাবে।' });
      return;
    }
    if (Number(userRow.email_verified ?? 1) === 1) {
      res.status(409).json({ error: 'This email is already verified. Please sign in.' }); return;
    }
    const record = await db.get<{ id: string; code_hash: string; expires_at: number; attempts: number }>(
      'SELECT id, code_hash, expires_at, attempts FROM email_verification_codes WHERE user_uid = ? ORDER BY created_at DESC LIMIT 1',
      [String(userRow.uid)]
    );
    if (!record || Number(record.expires_at) < Date.now() || Number(record.attempts) >= verificationSettings.maxAttempts) {
      res.status(400).json({ error: 'Verification code expired or locked. Request a new code.' }); return;
    }

    const submittedHash = hashVerificationCode(code);
    const submittedDigest = Buffer.from(submittedHash, 'hex');
    const savedDigest = Buffer.from(record.code_hash, 'hex');
    const matches = submittedDigest.length === savedDigest.length
      && submittedDigest.length > 0
      && crypto.timingSafeEqual(submittedDigest, savedDigest);
    if (!matches) {
      // A conditional update makes failed-attempt consumption safe under concurrent guesses.
      const failedAttempt = await db.run(
        'UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = ? AND expires_at > ? AND attempts < ?',
        [record.id, Date.now(), verificationSettings.maxAttempts]
      );
      res.status(400).json({
        error: failedAttempt.changes === 1
          ? 'Incorrect verification code. Please try again.'
          : 'Verification code expired or locked. Request a new code.',
      });
      return;
    }

    // Consume the OTP and activate the account in one transaction. If the
    // account update or activity log fails, the OTP deletion is rolled back.
    // The conditional DELETE also guarantees only one concurrent request wins.
    const activation = await db.transaction(async (tx) => {
      const consumed = await tx.run(
        'DELETE FROM email_verification_codes WHERE id = ? AND user_uid = ? AND code_hash = ? AND expires_at > ? AND attempts < ?',
        [record.id, String(userRow.uid), submittedHash, Date.now(), verificationSettings.maxAttempts]
      );
      if (consumed.changes !== 1) return 'invalid' as const;

      const updated = await tx.run(
        'UPDATE users SET email_verified = 1 WHERE uid = ? AND email_verified = 0',
        [String(userRow.uid)]
      );
      if (updated.changes !== 1) throw new Error('EMAIL_ALREADY_VERIFIED');

      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          email,
          'student',
          'student_register',
          `New student registered: ${String(userRow.display_name || '')} (${email})`,
          new Date().toISOString(),
        ]
      );
      return 'activated' as const;
    }).catch((error: unknown) => {
      if (error instanceof Error && error.message === 'EMAIL_ALREADY_VERIFIED') return 'already-verified' as const;
      throw error;
    });
    if (activation === 'invalid') {
      res.status(400).json({ error: 'Verification code expired, locked, or already used.' });
      return;
    }
    if (activation === 'already-verified') {
      res.status(409).json({ error: 'This email is already verified. Please sign in.' });
      return;
    }
    await resetPersistentRateLimit(`verify-email:${email}`);
    await resetPersistentRateLimit(`verify-email-ip:${req.ip || 'local'}`);
    const user = mapDbUserToProfile({ ...userRow, email_verified: 1 });
    const token = signSessionToken(user.uid, user.role);
    setSessionCookie(res, token, req);
    res.json({ verified: true, token, user });
  } catch {
    res.status(500).json({ error: 'Email verification failed. Please try again.' });
  }
});

authRouter.post('/resend-verification', async (req, res) => {
  const resendBody = (req.body || {}) as { email?: unknown };
  const email = typeof resendBody.email === 'string' ? resendBody.email.trim().toLowerCase() : '';
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' }); return;
  }
  const verificationSettings = await getVerificationSettings();
  if (!verificationSettings.emailEnabled) {
    res.status(503).json({ error: 'Email verification is currently disabled. Please contact the site administrator.' }); return;
  }
  const cooldownLimit = await checkPersistentRateLimit(`resend-email-cooldown:${email}`, 1, verificationSettings.resendCooldownSeconds * 1000);
  const ipLimit = await checkPersistentRateLimit(`resend-email-ip:${req.ip || 'local'}`, 10, 15 * 60 * 1000);
  const emailLimit = await checkPersistentRateLimit(`resend-email:${email}`, verificationSettings.resendLimitPerWindow, 15 * 60 * 1000);
  if (!cooldownLimit.allowed || !ipLimit.allowed || !emailLimit.allowed) {
    const wait = Math.max(cooldownLimit.retryAfterSeconds, ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
    res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` }); return;
  }

  try {
    const db = getDb();
    const user = await db.get<{ uid: string; email_verified?: number; active?: number }>(
      'SELECT uid, email_verified, active FROM users WHERE email = ?', [email]
    );
    if (!user || Number(user.active ?? 1) !== 1 || Number(user.email_verified ?? 1) === 1) {
      res.json({ sent: true, message: 'If the account needs verification, a new code has been sent.' });
      return;
    }
    const code = String(crypto.randomInt(100000, 1000000));
    const now = new Date().toISOString();
    const codeId = `ev-${crypto.randomBytes(12).toString('hex')}`;
    await db.run('DELETE FROM email_verification_codes WHERE user_uid = ?', [user.uid]);
    await db.run(
      'INSERT INTO email_verification_codes (id, user_uid, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [codeId, user.uid, email, hashVerificationCode(code), Date.now() + verificationSettings.otpExpiryMinutes * 60 * 1000, now]
    );
    try {
      await sendVerificationCode(email, code, verificationSettings.otpExpiryMinutes);
    } catch {
      await db.run('DELETE FROM email_verification_codes WHERE id = ?', [codeId]);
      res.status(503).json({ error: 'We could not send the verification email. Please try again later.' });
      return;
    }
    res.json({ sent: true, message: 'If the account needs verification, a new code has been sent.' });
  } catch {
    res.status(500).json({ error: 'Unable to resend verification code. Please try again.' });
  }
});

authRouter.post('/forgot-password', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' }); return;
  }
  const cooldownLimit = await checkPersistentRateLimit(`password-reset-cooldown:${email}`, 1, 60 * 1000);
  const ipLimit = await checkPersistentRateLimit(`password-reset-ip:${req.ip || 'local'}`, 10, 15 * 60 * 1000);
  const emailLimit = await checkPersistentRateLimit(`password-reset-email:${email}`, 3, 15 * 60 * 1000);
  if (!cooldownLimit.allowed || !ipLimit.allowed || !emailLimit.allowed) {
    res.status(429).json({ error: 'Too many requests. Please try again later.' }); return;
  }
  try {
    const db = getDb();
    const user = await db.get<{ uid: string; active?: number }>(
      'SELECT uid, active FROM users WHERE email = ?', [email]
    );
    // Return the same response whether or not an account exists.
    if (user && Number(user.active ?? 1) === 1) {
      const code = String(crypto.randomInt(100000, 1000000));
      const now = new Date().toISOString();
      const id = `pw-${crypto.randomBytes(12).toString('hex')}`;
      await db.run('DELETE FROM password_reset_codes WHERE user_uid = ?', [user.uid]);
      await db.run(
        'INSERT INTO password_reset_codes (id, user_uid, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
        [id, user.uid, email, hashVerificationCode(code), Date.now() + 10 * 60 * 1000, now]
      );
      try {
        await sendPasswordResetCode(email, code);
      } catch {
        // Keep provider failures indistinguishable from unknown accounts.
        await db.run('DELETE FROM password_reset_codes WHERE id = ?', [id]);
      }
    }
    res.json({ sent: true, message: 'If an active account exists for this email, a recovery code has been sent. It expires in 10 minutes.' });
  } catch {
    res.status(500).json({ error: 'Unable to process the recovery request. Please try again.' });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code) || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Enter a valid email, 6-digit code, and password of at least 8 characters.' }); return;
  }
  const ipLimit = await checkPersistentRateLimit(`password-reset-verify-ip:${req.ip || 'local'}`, 20, 15 * 60 * 1000);
  const emailLimit = await checkPersistentRateLimit(`password-reset-verify-email:${email}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    res.status(429).json({ error: 'Too many attempts. Please try again later.' }); return;
  }
  try {
    const db = getDb();
    const record = await db.get<{ id: string; user_uid: string; code_hash: string; expires_at: number; attempts: number }>(
      'SELECT id, user_uid, code_hash, expires_at, attempts FROM password_reset_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1',
      [email]
    );
    if (!record || Number(record.expires_at) < Date.now() || Number(record.attempts) >= 5) {
      res.status(400).json({ error: 'The recovery code is invalid, expired, or locked. Request a new code.' }); return;
    }
    const digest = Buffer.from(hashVerificationCode(code), 'hex');
    const saved = Buffer.from(record.code_hash, 'hex');
    if (digest.length !== saved.length || !digest.length || !crypto.timingSafeEqual(digest, saved)) {
      await db.run('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ? AND expires_at > ? AND attempts < 5', [record.id, Date.now()]);
      res.status(400).json({ error: 'The recovery code is incorrect.' }); return;
    }
    const passwordHash = await hashSecret(password);
    const changed = await db.transaction(async (tx) => {
      const consumed = await tx.run('DELETE FROM password_reset_codes WHERE id = ? AND user_uid = ? AND code_hash = ? AND expires_at > ? AND attempts < 5', [record.id, record.user_uid, hashVerificationCode(code), Date.now()]);
      if (consumed.changes !== 1) return false;
      const updated = await tx.run('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE uid = ? AND active = 1', [passwordHash, record.user_uid]);
      return updated.changes === 1;
    });
    if (!changed) { res.status(400).json({ error: 'The recovery code is invalid, expired, or already used.' }); return; }
    await resetPersistentRateLimit(`password-reset-verify-email:${email}`);
    res.json({ reset: true, message: 'Password updated. Please sign in with your new password.' });
  } catch {
    res.status(500).json({ error: 'Unable to reset password. Please try again.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    let authSiteSettings: Record<string, unknown> = {};
    try {
      const settingsRow = await getDb().get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
      authSiteSettings = JSON.parse(String(settingsRow?.setting_json || '{}')) as Record<string, unknown>;
    } catch { authSiteSettings = {}; }
    const authPageSettings = (authSiteSettings.authPageSettings || {}) as Record<string, unknown>;
    if (authPageSettings.loginEnabled === false) {
      res.status(403).json({ error: 'Login is temporarily unavailable. Please contact Alom’s English Center.' });
      return;
    }
    const body = (req.body || {}) as { email?: unknown; password?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const rateKey = `login:${req.ip || 'local'}:${email}`;
    const limit = await checkPersistentRateLimit(rateKey, 10, 15 * 60 * 1000);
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

    if (Number(row.email_verified ?? 1) !== 1) {
      res.status(403).json({ error: 'Please verify your email address before signing in.', verificationRequired: true });
      return;
    }

    const user = mapDbUserToProfile(row);
    if (req.get('X-AEC-Client') === 'mobile' && !isAllowedNativeAppRole(user.role)) {
      res.status(403).json({ error: 'Admin account পরিচালনার জন্য Website Admin ব্যবহার করুন। এই App-এ Student ও Teacher account ব্যবহার করা যাবে।' });
      return;
    }

    await resetPersistentRateLimit(rateKey);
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
