import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ENV } from '../config/env.js';
import { getDb } from '../db/adapter.js';
import type { UserProfile, UserRole } from '../../src/types/lms.js';

export const SESSION_COOKIE_NAME = 'aec_lms_session';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionId?: string;
}

export async function hashSecret(plain: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plain, salt, 64, { N: 16384, r: 8, p: 1 }, (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifySecret(plain: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const expected = Buffer.from(hexDigest, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plain, salt, expected.length, { N: 16384, r: 8, p: 1 }, (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  uid: string;
  role: UserRole;
  exp: number;
  sessionVersion?: number;
  sid?: string;
}

export function signSessionToken(
  uid: string,
  role: UserRole,
  ttlSeconds = 60 * 60 * 24 * 7,
  sessionVersion = 0,
  sessionId?: string
): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    sessionVersion,
    ...(sessionId ? { sid: sessionId } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ENV.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export async function createTrackedSession(
  uid: string,
  role: UserRole,
  sessionVersion: number,
  req: Request,
  ttlSeconds = 60 * 60 * 24 * 7
): Promise<{ token: string; sessionId: string }> {
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();
  // Keep a rolling 90-day device history without allowing the registry to grow forever.
  const retentionCutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
  await db.run('DELETE FROM user_sessions WHERE user_uid = ? AND created_at < ?', [uid, retentionCutoff]);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);
  const lowerAgent = userAgent.toLowerCase();
  const browser = lowerAgent.includes('edg/') ? 'Edge'
    : lowerAgent.includes('firefox/') ? 'Firefox'
    : lowerAgent.includes('chrome/') && !lowerAgent.includes('chromium') ? 'Chrome'
    : lowerAgent.includes('safari/') && !lowerAgent.includes('chrome/') ? 'Safari'
    : lowerAgent.includes('okhttp') ? 'Android App'
    : 'Unknown browser';
  const device = lowerAgent.includes('android') ? 'Android'
    : lowerAgent.includes('iphone') || lowerAgent.includes('ipad') ? 'iOS'
    : lowerAgent.includes('windows') ? 'Windows'
    : lowerAgent.includes('mac os') || lowerAgent.includes('macintosh') ? 'macOS'
    : lowerAgent.includes('linux') ? 'Linux'
    : 'Unknown device';
  const deviceLabel = userAgent ? `${browser} on ${device}` : 'Unknown device';
  await db.run(
    'INSERT INTO user_sessions (id, user_uid, device_label, user_agent, created_at, last_seen_at, expires_at, revoked_at, revoked_by, session_version) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)',
    [sessionId, uid, deviceLabel, userAgent, createdAt, createdAt, expiresAt, sessionVersion]
  );
  return { token: signSessionToken(uid, role, ttlSeconds, sessionVersion, sessionId), sessionId };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', ENV.sessionSecret)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  const isHttps = req
    ? req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim() === 'https'
    : ENV.appUrl.startsWith('https://');
  const secure = ENV.nodeEnv === 'production' && isHttps;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function mapDbUserToProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    uid: String(row.uid),
    email: String(row.email),
    displayName: String(row.display_name),
    phone: row.phone ? String(row.phone) : '',
    avatarUrl: row.avatar_url ? String(row.avatar_url) : '',
    // Existing installations may still contain the retired super_admin value.
    // Normalize it at the authentication boundary so legacy accounts retain access.
    role: (String(row.role) === 'super_admin' ? 'admin' : String(row.role)) as UserRole,
    branchId: row.branch_id ? String(row.branch_id) : '',
    active: Number(row.active ?? 1) === 1,
    createdAt: String(row.created_at),
    teacherVerificationStatus: (String(row.teacher_verification_status || 'not_submitted') as UserProfile['teacherVerificationStatus']),
    teacherDocumentUrl: row.teacher_document_url ? String(row.teacher_document_url) : '',
    teacherVerificationNote: row.teacher_verification_note ? String(row.teacher_verification_note) : '',
    teacherVerifiedBy: row.teacher_verified_by ? String(row.teacher_verified_by) : '',
    teacherVerifiedAt: row.teacher_verified_at ? String(row.teacher_verified_at) : '',
  };
}

export function extractRequestToken(req: Request): string {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

export async function attachUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractRequestToken(req);
    if (!token) {
      next();
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      next();
      return;
    }
    const row = await getDb().get<Record<string, unknown>>(
      'SELECT * FROM users WHERE uid = ? AND active = 1',
      [payload.uid]
    );
    let trackedSessionValid = true;
    if (row && payload.sid) {
      const session = await getDb().get<{ id: string }>(
        'SELECT id FROM user_sessions WHERE id = ? AND user_uid = ? AND revoked_at IS NULL AND expires_at > ? AND session_version = ?',
        [payload.sid, payload.uid, new Date().toISOString(), Number(payload.sessionVersion ?? 0)]
      );
      trackedSessionValid = Boolean(session);
      if (trackedSessionValid) {
        await getDb().run('UPDATE user_sessions SET last_seen_at = ? WHERE id = ?', [new Date().toISOString(), payload.sid]);
      }
      if (trackedSessionValid) req.sessionId = payload.sid;
    }
    if (row && trackedSessionValid && Number(payload.sessionVersion ?? 0) === Number(row.session_version ?? 0)) {
      if (String(row.role) === 'super_admin') {
        await getDb().run("UPDATE users SET role = 'admin' WHERE uid = ?", [payload.uid]);
        row.role = 'admin';
      }
      req.user = mapDbUserToProfile(row);
    }
    next();
  } catch {
    // Do not turn a database/session-registry outage into an anonymous session.
    // Returning 503 lets the client retry without redirecting a signed-in user.
    res.status(503).json({ error: 'Authentication is temporarily unavailable. Please retry.' });
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

// Rate limiter for sensitive PIN / Login actions
const attemptBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const entry = attemptBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    attemptBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetRateLimit(key: string): void {
  attemptBuckets.delete(key);
}

/**
 * Database-backed limiter used by registration and email OTP endpoints.
 * Unlike the legacy in-memory login limiter, windows survive process restarts
 * and are shared by all workers connected to the same MySQL/SQLite database.
 */
export async function checkPersistentRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  const db = getDb();
  const storageKey = crypto.createHmac('sha256', ENV.sessionSecret).update(key).digest('hex');
  try {
    const sql = db.client === 'mysql'
      ? `INSERT INTO auth_rate_limits (rate_key, attempts, window_started_at, expires_at)
         VALUES (?, 1, ?, ?)
         ON DUPLICATE KEY UPDATE
           attempts = IF(window_started_at + ? <= ?, 1, attempts + 1),
           expires_at = IF(window_started_at + ? <= ?, VALUES(expires_at), expires_at),
           window_started_at = IF(window_started_at + ? <= ?, VALUES(window_started_at), window_started_at)`
      : `INSERT INTO auth_rate_limits (rate_key, attempts, window_started_at, expires_at)
         VALUES (?, 1, ?, ?)
         ON CONFLICT(rate_key) DO UPDATE SET
           attempts = CASE WHEN auth_rate_limits.window_started_at + ? <= ? THEN 1 ELSE auth_rate_limits.attempts + 1 END,
           expires_at = CASE WHEN auth_rate_limits.window_started_at + ? <= ? THEN excluded.expires_at ELSE auth_rate_limits.expires_at END,
           window_started_at = CASE WHEN auth_rate_limits.window_started_at + ? <= ? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END`;
    await db.run(sql, [storageKey, now, now + windowMs, windowMs, now, windowMs, now, windowMs, now]);
    const row = await db.get<{ attempts: number; expires_at: number }>(
      'SELECT attempts, expires_at FROM auth_rate_limits WHERE rate_key = ?', [storageKey]
    );
    // Opportunistic TTL cleanup prevents unbounded growth from one-off email/IP keys.
    await db.run('DELETE FROM auth_rate_limits WHERE expires_at <= ? AND rate_key <> ?', [now, storageKey]);
    const attempts = Number(row?.attempts || 0);
    const retryAfterSeconds = Math.max(1, Math.ceil((Number(row?.expires_at || now + windowMs) - now) / 1000));
    return { allowed: attempts <= maxAttempts, retryAfterSeconds: attempts <= maxAttempts ? 0 : retryAfterSeconds };
  } catch {
    // Fail closed if the persistent limiter table is unavailable.
    return { allowed: false, retryAfterSeconds: 60 };
  }
}

/** Clear a database-backed attempt window after successful authentication. */
export async function resetPersistentRateLimit(key: string): Promise<void> {
  const storageKey = crypto.createHmac('sha256', ENV.sessionSecret).update(key).digest('hex');
  await getDb().run('DELETE FROM auth_rate_limits WHERE rate_key = ?', [storageKey]);
}

// Stateless HMAC-SHA256 Admin PIN verification tokens (valid for 2 hours, bound to user uid, survives server restarts)
export function issueAdminPinGrant(uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + 2 * 60 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ENV.sessionSecret)
    .update(`pin:${payload}`)
    .digest('base64url');
  return `pin.${payload}.${sig}`;
}

export function verifyAdminPinGrant(token: string | undefined, uid: string): boolean {
  if (!token || !token.startsWith('pin.')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [, payload, sig] = parts;
  if (!payload || !sig) return false;
  const expected = crypto
    .createHmac('sha256', ENV.sessionSecret)
    .update(`pin:${payload}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    return Boolean(parsed.uid === uid && parsed.exp && parsed.exp >= Date.now());
  } catch {
    return false;
  }
}
