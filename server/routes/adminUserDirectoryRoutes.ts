import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { mapDbUserToProfile, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';

export const adminUserDirectoryRouter = Router();

function buildAdminUserFilter(query: Record<string, unknown>): { where: string; params: Array<string | number> } {
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  const role = String(query.role || 'all');
  if (role === 'other') clauses.push("role NOT IN ('student', 'teacher', 'guardian', 'employee')");
  else if (['student', 'teacher', 'guardian'].includes(role)) {
    clauses.push('role = ?');
    params.push(role);
  } else if (role !== 'all') {
    throw new Error('User role filter must be all, student, teacher, guardian or other.');
  }
  const search = String(query.search || '').trim().slice(0, 120);
  if (search) {
    const pattern = `%${search}%`;
    clauses.push('(LOWER(email) LIKE LOWER(?) OR LOWER(display_name) LIKE LOWER(?) OR LOWER(role) LIKE LOWER(?) OR phone LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }
  return { where: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
}

adminUserDirectoryRouter.get('/users', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    if (!Number.isInteger(page) || page < 1 || page > 100000 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ error: 'User page must be positive and page size must be between 1 and 100.' });
      return;
    }
    const filter = buildAdminUserFilter(req.query as Record<string, unknown>);
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT * FROM users${filter.where} ORDER BY created_at DESC, uid DESC LIMIT ? OFFSET ?`,
        [...filter.params, limit, (page - 1) * limit]
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM users${filter.where}`, filter.params
      ),
    ]);
    const registrationSignals = await db.all<{ actor_email: string; summary: string }>(
      "SELECT actor_email, summary FROM activity_logs WHERE action_type = 'student_registration' AND created_at >= ? ORDER BY created_at DESC LIMIT 2000",
      [new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()]
    );
    const ipCounts = new Map<string, number>();
    const clientSignatureCounts = new Map<string, number>();
    const parsedSignals = registrationSignals.map((signal) => {
      try { return { email: String(signal.actor_email || '').toLowerCase(), ...(JSON.parse(signal.summary) as { ipFingerprint?: string; clientSignature?: string }) }; }
      catch { return { email: String(signal.actor_email || '').toLowerCase(), ipFingerprint: '', clientSignature: '' }; }
    });
    for (const signal of parsedSignals) {
      if (signal.ipFingerprint) ipCounts.set(signal.ipFingerprint, (ipCounts.get(signal.ipFingerprint) || 0) + 1);
      if (signal.clientSignature) clientSignatureCounts.set(signal.clientSignature, (clientSignatureCounts.get(signal.clientSignature) || 0) + 1);
    }
    // Registration signals are ordered newest-first. Keep the newest event per email;
    // Map construction from the full array would otherwise overwrite it with an older event.
    const signalsByEmail = new Map<string, (typeof parsedSignals)[number]>();
    for (const signal of parsedSignals) {
      if (!signalsByEmail.has(signal.email)) signalsByEmail.set(signal.email, signal);
    }
    const users = rows.map((row) => {
      const profile = mapDbUserToProfile(row);
      const signal = signalsByEmail.get(profile.email.toLowerCase());
      const sharedIpCount = signal?.ipFingerprint ? ipCounts.get(signal.ipFingerprint) || 0 : 0;
      const sharedClientCount = signal?.clientSignature ? clientSignatureCounts.get(signal.clientSignature) || 0 : 0;
      const riskReasons: string[] = [];
      if (sharedIpCount >= 4) riskReasons.push(`একই নেটওয়ার্ক থেকে ২৪ ঘণ্টায় ${sharedIpCount}টি অ্যাকাউন্ট`);
      if (sharedClientCount >= 3) riskReasons.push(`একই ডিভাইস/ব্রাউজার fingerprint থেকে ২৪ ঘণ্টায় ${sharedClientCount}টি অ্যাকাউন্ট`);
      const riskLevel = sharedIpCount >= 4 && sharedClientCount >= 3 ? 'high'
        : sharedIpCount >= 4 || sharedClientCount >= 3 ? 'medium' : 'low';
      return {
        ...profile,
        emailVerified: Number(row.email_verified ?? 0) === 1,
        fraudRiskLevel: riskLevel,
        fraudRiskReasons: riskReasons,
        sharedIpAccountCount: sharedIpCount,
        sharedClientSignatureCount: sharedClientCount,
      };
    });
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ users, page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load user directory.';
    res.status(message.startsWith('User role filter') ? 400 : 500).json({ error: message });
  }
});
