import crypto from 'node:crypto';
import { ENV, resolveCustomAdminEntryPath } from '../config/env.js';
import { Router, type NextFunction, type Response } from 'express';
import { getDb } from '../db/adapter.js';
import {
  issueAdminPinGrant,
  mapDbUserToProfile,
  requireRole,
  verifyAdminPinGrant,
  checkPersistentRateLimit,
  resetPersistentRateLimit,
  verifySecret,
  hashSecret,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { getSiteSettings, mapCourseRow, mapLiveClassRow } from './catalog.js';
import { mapEnrollmentRow } from './learning.js';
import type { SiteSettings, UserRole } from '../../src/types/lms.js';
import { isStoreProductCategory, STORE_PRODUCT_CATEGORIES, validateCourseDraft } from '../../src/utils/lmsLogic.js';
import { parseJsonArray, parseJsonRecord } from '../utils/json.js';
import { transitionAddonLifecycle } from '../services/addonLifecycle.js';
import type { AddonLifecycleState } from '../services/addonTypes.js';
import { saveLiveKitProviderConfig, testLiveKitProviderConnection } from '../services/addonProviders.js';

export const adminRouter = Router();

// SQLite uses one synchronous connection per process; queue Admin access mutations
// locally as well as taking the cross-process MySQL row lock inside the transaction.
let adminAccessMutationQueue: Promise<void> = Promise.resolve();

// PIN verification must remain reachable before any PIN-protected Admin route.
adminRouter.post('/verify-pin', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const body = req.body as { pin?: string };
    const pin = (body.pin || '').trim();
    if (!pin) {
      res.status(400).json({ error: 'Security PIN is required.' });
      return;
    }

    const rateKey = `admin-pin:${req.ip || 'local'}:${user.uid}`;
    const limit = await checkPersistentRateLimit(rateKey, 5, 15 * 60 * 1000);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many invalid PIN attempts. Locked for ${limit.retryAfterSeconds}s.`,
      });
      return;
    }

    const db = getDb();
    const row = await db.get<{ secret_hash: string }>(
      "SELECT secret_hash FROM system_secrets WHERE secret_key = 'admin_pin'"
    );
    if (!row?.secret_hash) {
      res.status(403).json({
        error: 'No Admin PIN configured in database. Run installer or set ADMIN_INITIAL_PIN.',
      });
      return;
    }

    const valid = await verifySecret(pin, row.secret_hash);
    if (!valid) {
      res.status(403).json({ error: 'Incorrect Admin Security PIN.' });
      return;
    }

    await resetPersistentRateLimit(rateKey);
    const pinToken = issueAdminPinGrant(user.uid);
    res.json({ verified: true, pinToken });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'PIN verification failed.' });
  }
});

// One Admin role receives the complete administrator workspace and management permissions.
adminRouter.use(requireRole('admin'));

// Admin-only ID card register for reviewing and printing issued cards.
adminRouter.get('/student-id-cards', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT e.id AS enrollment_id, e.user_id, e.course_id, e.batch_id, e.enrolled_at, e.status,
              u.display_name, u.email, u.phone, u.branch_id,
              COALESCE(NULLIF(u.avatar_url, ''), (SELECT aa.photo_url FROM admission_applications aa WHERE aa.enrollment_id = e.id ORDER BY aa.updated_at DESC LIMIT 1), '') AS photo_url,
              c.title AS course_title, cb.name AS batch_name
       FROM enrollments e
       INNER JOIN users u ON u.uid = e.user_id
       INNER JOIN courses c ON c.id = e.course_id
       LEFT JOIN course_batches cb ON cb.id = e.batch_id
       WHERE e.status IN ('active', 'completed')
       ORDER BY e.enrolled_at DESC LIMIT 500`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      cards: rows.map((row) => {
        const studentId = String(row.user_id);
        const enrollmentId = String(row.enrollment_id);
        const signature = crypto.createHmac('sha256', ENV.sessionSecret)
          .update(`${studentId}:${enrollmentId}`).digest('hex');
        return {
          enrollmentId,
          studentId,
          studentName: String(row.display_name || ''),
          email: String(row.email || ''),
          phone: String(row.phone || ''),
          branchId: String(row.branch_id || ''),
          photoUrl: String(row.photo_url || ''),
          courseId: String(row.course_id),
          courseName: String(row.course_title || ''),
          batchId: String(row.batch_id || ''),
          batchName: String(row.batch_name || ''),
          admissionDate: String(row.enrolled_at || ''),
          status: String(row.status),
          verifyUrl: `${ENV.appUrl.replace(/\/$/, '')}/api/student/id-card/verify?studentId=${encodeURIComponent(studentId)}&enrollmentId=${encodeURIComponent(enrollmentId)}&sig=${signature}`,
        };
      }),
    });
  } catch {
    res.status(500).json({ error: 'Student ID Card register লোড করা যায়নি।' });
  }
});



export async function requireAdminPin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getSiteSettings();
    if (settings.securitySettings?.requirePinAndOtp === false) {
      next();
      return;
    }
    const token = String(req.headers['x-admin-pin-token'] || '');
    if (!verifyAdminPinGrant(token, req.user!.uid)) {
      res.status(403).json({
        error: 'Admin Security PIN verification required.',
        pinRequired: true,
      });
      return;
    }
    next();
  } catch {
    res.status(500).json({ error: 'Unable to validate Admin PIN session.' });
  }
}


// Advanced Addon Manager: only the sole Admin, with a fresh PIN grant, can
// inspect safe lifecycle metadata or change an installed addon's lifecycle.
const ADDON_LIFECYCLE_STATES = new Set<AddonLifecycleState>([
  'installed', 'configured', 'tested', 'enabled', 'degraded', 'disabled',
]);

adminRouter.get('/addons', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT r.addon_id, r.lifecycle_state, r.last_test_status, r.last_test_at,
              r.last_error_summary, r.installed_at, r.updated_at, r.updated_by,
              CASE WHEN c.addon_id IS NULL THEN 0 ELSE 1 END AS configured,
              CASE WHEN c.encrypted_credentials_json IS NULL THEN 0 ELSE 1 END AS secret_present,
              c.provider_id, c.endpoint_origin
       FROM addon_registry r
       LEFT JOIN addon_provider_configs c ON c.addon_id = r.addon_id
       ORDER BY r.addon_id ASC`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ addons: rows.map((row) => ({
      addonId: String(row.addon_id),
      lifecycleState: String(row.lifecycle_state),
      testStatus: String(row.last_test_status),
      lastTestAt: row.last_test_at ? String(row.last_test_at) : null,
      safeErrorSummary: String(row.last_error_summary || ''),
      installedAt: String(row.installed_at),
      updatedAt: String(row.updated_at),
      updatedBy: String(row.updated_by),
      configured: Number(row.configured) === 1,
      secretPresent: Number(row.secret_present) === 1,
      providerId: row.provider_id ? String(row.provider_id) : null,
      endpoint: row.endpoint_origin ? String(row.endpoint_origin) : null,
    })) });
  } catch {
    res.status(500).json({ error: 'Addon registry could not be loaded.' });
  }
});

adminRouter.get('/addons/:addonId/audit', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const addonId = String(req.params.addonId || '');
  if (!/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(addonId) || addonId.length > 96) {
    res.status(400).json({ error: 'Invalid addon identifier.' });
    return;
  }
  try {
    const rows = await getDb().all<{
      id: string; actor_uid: string; action: string; outcome: string;
      safe_details_json: string; created_at: string;
    }>(
      'SELECT id, actor_uid, action, outcome, safe_details_json, created_at FROM addon_audit_events WHERE addon_id = ? ORDER BY created_at DESC, id DESC LIMIT 50',
      [addonId],
    );
    const allowedKeys = new Set(['reason', 'provider', 'version', 'testStatus']);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ events: rows.map((row) => {
      let parsed: Record<string, unknown> = {};
      try {
        const value = JSON.parse(row.safe_details_json || '{}') as unknown;
        if (value && typeof value === 'object' && !Array.isArray(value)) parsed = value as Record<string, unknown>;
      } catch { /* malformed audit metadata is returned as an empty safe object */ }
      const details = Object.fromEntries(Object.entries(parsed).filter(([key, value]) =>
        allowedKeys.has(key) && ['string', 'number', 'boolean'].includes(typeof value)
        && (typeof value !== 'string' || value.length <= 160),
      ));
      return {
        id: row.id,
        actorUid: row.actor_uid,
        action: row.action,
        outcome: row.outcome,
        details,
        createdAt: row.created_at,
      };
    }) });
  } catch {
    res.status(500).json({ error: 'Addon audit history could not be loaded.' });
  }
});

adminRouter.patch('/addons/:addonId/lifecycle', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const body = req.body as { lifecycleState?: string; reason?: string };
  const nextState = String(body.lifecycleState || '') as AddonLifecycleState;
  if (!ADDON_LIFECYCLE_STATES.has(nextState)) {
    res.status(400).json({ error: 'A valid addon lifecycle state is required.' });
    return;
  }
  const reason = String(body.reason || '').trim();
  if (reason.length > 160) {
    res.status(400).json({ error: 'Reason must be 160 characters or fewer.' });
    return;
  }
  try {
    const db = getDb();
    const lifecycleState = await transitionAddonLifecycle(db, {
      addonId: String(req.params.addonId || ''),
      nextState,
      actorUid: req.user!.uid,
      action: 'lifecycle_change',
      safeDetails: reason ? { reason } : {},
    });
    res.json({ ok: true, addonId: String(req.params.addonId), lifecycleState });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'Addon is not installed.') {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Invalid addon lifecycle transition:')) {
      res.status(409).json({ error: message });
      return;
    }
    if (message === 'Invalid addon identifier.' || message === 'A valid Admin actor is required.') {
      res.status(400).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Addon lifecycle change failed.' });
  }
});

// Provider credentials are write-only: they are encrypted before persistence and
// never returned to the browser. Only compiled, trusted provider adapters are accepted.
adminRouter.put('/addons/:addonId/provider-config', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  const body = req.body as { providerId?: string; endpoint?: string; apiKey?: string; apiSecret?: string };
  try {
    await saveLiveKitProviderConfig(getDb(), {
      addonId: String(req.params.addonId || ''),
      providerId: String(body.providerId || ''),
      config: { endpoint: body.endpoint, apiKey: body.apiKey, apiSecret: body.apiSecret },
      actorUid: req.user!.uid,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, addonId: String(req.params.addonId), providerId: 'livekit', secretPresent: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('not available in the trusted addon catalog')
      || message.includes('format is invalid')
      || message.includes('must contain')
      || message.includes('not allowed')
      || message.includes('must be a clean')
      || message.includes('valid provider URL')
      || message.includes('Disable the Live Class addon')) {
      res.status(400).json({ error: message });
      return;
    }
    if (message === 'Live Class addon is not installed.') {
      res.status(404).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Provider configuration could not be saved.' });
  }
});

adminRouter.post('/addons/:addonId/test-connection', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const addonId = String(req.params.addonId || '');
    const rateLimit = await checkPersistentRateLimit(`addon-provider-test:${req.user!.uid}:${addonId}`, 6, 60 * 1000);
    if (!rateLimit.allowed) {
      res.status(429).json({ error: `Too many provider connection tests. Try again in ${rateLimit.retryAfterSeconds}s.` });
      return;
    }
    const result = await testLiveKitProviderConnection(getDb(), {
      addonId,
      actorUid: req.user!.uid,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result.ok ? result : { ...result, error: result.message });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('not available in the trusted provider catalog')
      || message.includes('Save a LiveKit provider configuration')) {
      res.status(400).json({ error: message });
      return;
    }
    res.status(500).json({ error: 'Provider connection test could not be completed.' });
  }
});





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

adminRouter.get('/users', requireAdminPin, async (req: AuthenticatedRequest, res) => {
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

function buildAdminPaymentFilter(query: Record<string, unknown>): { where: string; params: Array<string | number> } {
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  const status = String(query.status || 'all');
  if (status !== 'all') {
    if (!['pending', 'verified', 'rejected'].includes(status)) {
      throw new Error('Payment status filter must be all, pending, verified or rejected.');
    }
    clauses.push('status = ?');
    params.push(status);
  }
  const search = String(query.search || '').trim().slice(0, 120);
  if (search) {
    const pattern = `%${search}%`;
    clauses.push("(tx_id LIKE ? OR student_name LIKE ? OR student_email LIKE ? OR course_title LIKE ? OR gateway LIKE ?)");
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  return { where: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
}

function mapAdminPayment(row: Record<string, unknown>) {
  return {
    id: String(row.id), txId: String(row.tx_id), userId: String(row.user_id),
    studentName: String(row.student_name || ''), studentEmail: String(row.student_email || ''),
    studentPhone: String(row.student_phone || ''), courseId: String(row.course_id),
    courseTitle: String(row.course_title || ''), gateway: String(row.gateway || ''),
    amountBdt: Number(row.amount_bdt || 0), originalPriceBdt: Number(row.original_price_bdt || 0),
    couponCode: String(row.coupon_code || ''), discountPercent: Number(row.discount_percent || 0),
    status: String(row.status), verificationNote: String(row.verification_note || ''),
    branchId: String(row.branch_id || ''), createdAt: String(row.created_at || ''),
    verifiedAt: String(row.verified_at || ''),
  };
}

function csvField(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text.trimStart())) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

adminRouter.get('/payments', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const pageValue = Number(req.query.page || 1);
    const limitValue = Number(req.query.limit || 25);
    if (!Number.isInteger(pageValue) || pageValue < 1 || pageValue > 100000 ||
        !Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100) {
      res.status(400).json({ error: 'Payment page must be positive and page size must be between 1 and 100.' });
      return;
    }
    const filter = buildAdminPaymentFilter(req.query as Record<string, unknown>);
    // Keep the status summary independent of the selected status tab, while honoring the search term.
    const totalsFilter = buildAdminPaymentFilter({ ...req.query, status: 'all' });
    const db = getDb();
    const [rows, count, totals] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT * FROM payment_transactions${filter.where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
        [...filter.params, limitValue, (pageValue - 1) * limitValue]
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM payment_transactions${filter.where}`, filter.params
      ),
      db.get<{
        verified: number | string; pending: number | string; rejected: number | string;
        verifiedCount: number | string; pendingCount: number | string; rejectedCount: number | string;
      }>(
        `SELECT
          COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_bdt ELSE 0 END), 0) AS verified,
          COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_bdt ELSE 0 END), 0) AS pending,
          COALESCE(SUM(CASE WHEN status = 'rejected' THEN amount_bdt ELSE 0 END), 0) AS rejected,
          SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verifiedCount,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingCount,
          SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejectedCount
         FROM payment_transactions${totalsFilter.where}`, totalsFilter.params
      ),
    ]);
    const total = Number(count?.total || 0);
    res.json({
      payments: rows.map(mapAdminPayment), page: pageValue, limit: limitValue, total,
      totalPages: Math.ceil(total / limitValue),
      totals: {
        verifiedBdt: Number(totals?.verified || 0),
        pendingBdt: Number(totals?.pending || 0),
        rejectedBdt: Number(totals?.rejected || 0),
        verifiedCount: Number(totals?.verifiedCount || 0),
        pendingCount: Number(totals?.pendingCount || 0),
        rejectedCount: Number(totals?.rejectedCount || 0),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load payment history.';
    res.status(message.startsWith('Payment status filter') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/payments/export.csv', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const filter = buildAdminPaymentFilter(req.query as Record<string, unknown>);
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT * FROM payment_transactions${filter.where} ORDER BY created_at DESC, id DESC`,
      filter.params
    );
    const columns = ['Transaction ID', 'Student', 'Email', 'Phone', 'Course', 'Gateway', 'Amount BDT', 'Status', 'Created At', 'Verified At', 'Verification Note'];
    const lines = [columns, ...rows.map((row) => [
      row.tx_id, row.student_name, row.student_email, row.student_phone, row.course_title,
      row.gateway, row.amount_bdt, row.status, row.created_at, row.verified_at, row.verification_note,
    ])].map((values) => values.map(csvField).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="aec-payment-history-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('\uFEFF' + lines.join('\r\n'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to export payment history.';
    res.status(message.startsWith('Payment status filter') ? 400 : 500).json({ error: message });
  }
});


function parseAdminDirectoryPage(query: Record<string, unknown>) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 25);
  if (!Number.isInteger(page) || page < 1 || page > 100000 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Directory page must be positive and page size must be between 1 and 100.');
  }
  return { page, limit, offset: (page - 1) * limit };
}

adminRouter.get('/course-stats', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const placeholders = STORE_PRODUCT_CATEGORIES.map(() => '?').join(', ');
    const params = [...STORE_PRODUCT_CATEGORIES];
    const storePlaceholders = placeholders;
    const lowEnrolmentThreshold = 5;
    const [total, rows, published, drafts, trashed, storeProducts, lowStockCount, lowStockProducts, lowEnrolmentCount, lowEnrolmentCourses] = await Promise.all([
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM courses WHERE trashed = 0 AND category NOT IN (${placeholders})`, params
      ),
      db.all<{ category_key: string; total: number | string }>(
        `SELECT LOWER(TRIM(category)) AS category_key, COUNT(*) AS total
         FROM courses WHERE trashed = 0 AND category NOT IN (${placeholders})
         GROUP BY LOWER(TRIM(category))`, params
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM courses WHERE trashed = 0 AND published = 1 AND category NOT IN (${placeholders})`, params
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM courses WHERE trashed = 0 AND published = 0 AND category NOT IN (${placeholders})`, params
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM courses WHERE trashed = 1'),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM courses WHERE trashed = 0 AND category IN (${storePlaceholders})`, params
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM courses
         WHERE trashed = 0 AND category IN (${storePlaceholders})
           AND stock_quantity IS NOT NULL AND stock_quantity <= COALESCE(low_stock_threshold, 5)`, params
      ),
      db.all<{ id: string; title: string; stock_quantity: number | string; low_stock_threshold: number | string }>(
        `SELECT id, title, stock_quantity, low_stock_threshold FROM courses
         WHERE trashed = 0 AND category IN (${storePlaceholders})
           AND stock_quantity IS NOT NULL AND stock_quantity <= COALESCE(low_stock_threshold, 5)
         ORDER BY stock_quantity ASC, LOWER(title) ASC, id ASC LIMIT 10`, params
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM (
           SELECT c.id FROM courses c
           LEFT JOIN enrollments e ON e.course_id = c.id AND e.status = 'active'
           WHERE c.trashed = 0 AND c.published = 1 AND c.category NOT IN (${placeholders})
           GROUP BY c.id HAVING COUNT(e.id) <= ?
         ) AS low_enrolment_courses`,
        [...params, lowEnrolmentThreshold]
      ),
      db.all<{ id: string; title: string; active_enrolments: number | string }>(
        `SELECT c.id, c.title, COUNT(e.id) AS active_enrolments
         FROM courses c
         LEFT JOIN enrollments e ON e.course_id = c.id AND e.status = 'active'
         WHERE c.trashed = 0 AND c.published = 1 AND c.category NOT IN (${placeholders})
         GROUP BY c.id, c.title
         HAVING COUNT(e.id) <= ?
         ORDER BY active_enrolments ASC, LOWER(c.title) ASC, c.id ASC LIMIT 10`,
        [...params, lowEnrolmentThreshold]
      ),
    ]);
    const categoryCounts: Record<string, number> = {};
    for (const row of rows) categoryCounts[String(row.category_key || '')] = Number(row.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      totalCourses: Number(total?.total || 0), publishedCount: Number(published?.total || 0),
      draftCount: Number(drafts?.total || 0), trashedCount: Number(trashed?.total || 0),
      storeProductsCount: Number(storeProducts?.total || 0),
      lowStockCount: Number(lowStockCount?.total || 0),
      lowStockProducts: lowStockProducts.map((row) => ({ id: String(row.id), title: String(row.title || ''), stockQuantity: Number(row.stock_quantity), lowStockThreshold: Number(row.low_stock_threshold ?? 5) })),
      lowEnrolmentThreshold,
      lowEnrolmentCount: Number(lowEnrolmentCount?.total || 0),
      lowEnrolmentCourses: lowEnrolmentCourses.map((row) => ({ id: String(row.id), title: String(row.title || ''), activeEnrollments: Number(row.active_enrolments || 0) })),
      categoryCounts,
    });
  } catch {
    res.status(500).json({ error: 'Unable to load course statistics.' });
  }
});

adminRouter.get('/course-options', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const limit = Number(req.query.limit || 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ error: 'Course option limit must be between 1 and 100.' });
      return;
    }
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses = ['trashed = 0', `category NOT IN (${STORE_PRODUCT_CATEGORIES.map(() => '?').join(', ')})`];
    const params: Array<string | number> = [...STORE_PRODUCT_CATEGORIES];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(title) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?))');
      params.push(pattern, pattern);
    }
    const db = getDb();
    const rows = await db.all<{ id: string; title: string; category: string; published: number | string }>(
      'SELECT id, title, category, published FROM courses WHERE ' + clauses.join(' AND ') +
      ' ORDER BY LOWER(title) ASC, id ASC LIMIT ?', [...params, limit]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ courses: rows.map((row) => ({
      id: String(row.id), title: String(row.title || ''), category: String(row.category || ''),
      published: Number(row.published) === 1,
    })) });
  } catch (err) {
    console.error('[admin/course-options] Failed to load course dropdown options:', err);
    res.status(500).json({ error: 'Unable to load course options.' });
  }
});

adminRouter.get('/user-options', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const limit = Number(req.query.limit || 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ error: 'User option limit must be between 1 and 100.' });
      return;
    }
    const role = String(req.query.role || 'all');
    if (!['all', 'student', 'teacher', 'guardian', 'admin'].includes(role)) {
      res.status(400).json({ error: 'User option role must be all, student, teacher, guardian or admin.' });
      return;
    }
    const activeOnly = String(req.query.activeOnly || 'false') === 'true';
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (role !== 'all') { clauses.push('role = ?'); params.push(role); }
    if (activeOnly) clauses.push('active = 1');
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(email) LIKE LOWER(?) OR LOWER(display_name) LIKE LOWER(?) OR phone LIKE ?)');
      params.push(pattern, pattern, pattern);
    }
    const db = getDb();
    const rows = await db.all<{ uid: string; email: string; display_name: string; role: string; active: number | string }>(
      'SELECT uid, email, display_name, role, active FROM users' +
      (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') +
      ' ORDER BY LOWER(display_name) ASC, uid ASC LIMIT ?', [...params, limit]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ users: rows.map((row) => ({
      uid: String(row.uid), email: String(row.email || ''), displayName: String(row.display_name || ''),
      role: String(row.role || ''), active: Number(row.active) === 1,
    })) });
  } catch (err) {
    console.error('[admin/user-options] Failed to load student/user dropdown options:', err);
    res.status(500).json({ error: 'Unable to load user options.' });
  }
});

adminRouter.get('/courses', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const query = req.query as Record<string, unknown>;
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    const status = String(query.status || 'all');
    if (!['all', 'published', 'draft', 'trash'].includes(status)) {
      res.status(400).json({ error: 'Course status must be all, published, draft or trash.' });
      return;
    }
    const catalog = String(query.catalog || 'all');
    if (!['all', 'courses'].includes(catalog)) {
      res.status(400).json({ error: 'Course catalog must be all or courses.' });
      return;
    }
    if (catalog === 'courses') {
      clauses.push(`category NOT IN (${STORE_PRODUCT_CATEGORIES.map(() => '?').join(', ')})`);
      params.push(...STORE_PRODUCT_CATEGORIES);
    }
    if (status === 'trash') clauses.push('trashed = 1');
    else {
      clauses.push('trashed = 0');
      if (status === 'published') clauses.push('published = 1');
      if (status === 'draft') clauses.push('published = 0');
    }
    const category = String(query.category || '').trim().slice(0, 80);
    if (category && category !== 'all') { clauses.push('category = ?'); params.push(category); }
    const search = String(query.search || '').trim().slice(0, 120);
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(title) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?) OR LOWER(instructor_name) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const sort = String(query.sort || 'newest');
    const orderBy = sort === 'price' ? 'price_bdt ASC, id ASC'
      : sort === 'enrolled' ? 'enrolled_count DESC, created_at DESC, id DESC'
      : 'created_at DESC, id DESC';
    const db = getDb();
    const [rows, count, categories] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM courses' + where + ' ORDER BY ' + orderBy + ' LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM courses' + where, params),
      db.all<{ category: string }>(
        `SELECT DISTINCT category FROM courses WHERE trashed = 0 AND category NOT IN (${STORE_PRODUCT_CATEGORIES.map(() => '?').join(', ')}) ORDER BY category ASC`,
        [...STORE_PRODUCT_CATEGORIES]
      ),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ courses: rows.map(mapCourseRow), page: paging.page, limit: paging.limit, total,
      totalPages: Math.max(1, Math.ceil(total / paging.limit)), categories: categories.map((row) => String(row.category || '')) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load course directory.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/batches', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const query = req.query as Record<string, unknown>;
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    const courseId = String(query.courseId || '').trim().slice(0, 100);
    if (courseId) { clauses.push('course_id = ?'); params.push(courseId); }
    const search = String(query.search || '').trim().slice(0, 120);
    if (search) { clauses.push('LOWER(name) LIKE LOWER(?)'); params.push('%' + search + '%'); }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT course_batches.*, (SELECT COUNT(*) FROM enrollments e WHERE e.batch_id = course_batches.id AND e.status IN (\'active\', \'completed\')) AS enrolled_count FROM course_batches' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM course_batches' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ batches: rows.map((row) => ({
      id: String(row.id), courseId: String(row.course_id), name: String(row.name),
      startsAt: String(row.starts_at || ''), endsAt: String(row.ends_at || ''),
      active: Number(row.active ?? 1) === 1, createdAt: String(row.created_at || ''),
      enrolledCount: Number(row.enrolled_count || 0),
    })), page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load batch directory.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/admission-applications', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(applicant_name) LIKE LOWER(?) OR LOWER(phone) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM admission_applications' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM admission_applications' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      applications: rows.map((a) => ({
        id: String(a.id), applicantName: String(a.applicant_name), phone: String(a.phone),
        email: String(a.email || ''), schoolName: String(a.school_name || ''), className: String(a.class_name || ''),
        rollNumber: String(a.roll_number || ''), photoUrl: String(a.photo_url || ''),
        guardianName: String(a.guardian_name || ''), guardianPhone: String(a.guardian_phone || ''),
        guardianRelation: String(a.guardian_relation || ''), address: String(a.address || ''),
        quota: String(a.quota || ''), branchId: String(a.branch_id || ''), courseId: String(a.course_id || ''),
        status: String(a.status), reviewNote: String(a.review_note || ''), reviewedBy: String(a.reviewed_by || ''),
        reviewedAt: String(a.reviewed_at || ''), linkedUserId: String(a.linked_user_id || ''),
        enrollmentId: String(a.enrollment_id || ''), createdAt: String(a.created_at), updatedAt: String(a.updated_at),
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load admission applications.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/attendance/student-courses', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    if (!userId || userId.length > 191) {
      res.status(400).json({ error: 'Select a valid student to load enrolled courses.' });
      return;
    }
    const db = getDb();
    const student = await db.get<{ uid: string }>(
      "SELECT uid FROM users WHERE uid = ? AND role = 'student' LIMIT 1",
      [userId]
    );
    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    const rows = await db.all<{ course_id: string }>(
      "SELECT DISTINCT e.course_id FROM enrollments e INNER JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND e.status IN ('active', 'completed') AND c.trashed = 0 ORDER BY e.course_id ASC",
      [userId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ courseIds: rows.map((row) => String(row.course_id)) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load the student course enrollments.' });
  }
});
adminRouter.get('/attendance/roster', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';
    if (!courseId || courseId.length > 191) { res.status(400).json({ error: 'Select a valid course to load its enrolled student roster.' }); return; }
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const searchClause = search
      ? " AND (LOWER(u.display_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR LOWER(COALESCE(b.name_en, '')) LIKE LOWER(?))"
      : '';
    const searchParams = search ? ['%' + search + '%', '%' + search + '%', '%' + search + '%'] : [];
    const db = getDb();
    const course = await db.get<{ id: string; title: string }>('SELECT id, title FROM courses WHERE id = ? AND trashed = 0 LIMIT 1', [courseId]);
    if (!course) { res.status(404).json({ error: 'Course not found or unavailable.' }); return; }
    const [students, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT DISTINCT u.uid, u.email, u.display_name, b.name_en AS branch_name
         FROM enrollments e
         INNER JOIN users u ON u.uid = e.user_id
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE e.course_id = ? AND e.status IN ('active', 'completed')
           AND u.role = 'student' AND u.active = 1${searchClause}
         ORDER BY u.display_name ASC, u.email ASC
         LIMIT ? OFFSET ?`,
        [courseId, ...searchParams, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(DISTINCT u.uid) AS total
         FROM enrollments e
         INNER JOIN users u ON u.uid = e.user_id
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE e.course_id = ? AND e.status IN ('active', 'completed')
           AND u.role = 'student' AND u.active = 1${searchClause}`,
        [courseId, ...searchParams]
      ),
    ]);
    const total = Number(count?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / paging.limit));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      course: { id: course.id, title: course.title },
      students: students.map((student) => ({
        uid: String(student.uid), email: String(student.email || ''),
        displayName: String(student.display_name || ''), branchName: String(student.branch_name || 'Unassigned'),
      })),
      page: paging.page, limit: paging.limit, total, totalPages, hasMore: paging.page < totalPages,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load the enrolled student roster.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});
adminRouter.get('/attendance', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const mode = String(req.query.mode || 'all');
    const status = String(req.query.status || 'all');
    const courseTitle = String(req.query.courseTitle || 'all').trim().slice(0, 120);
    if (!['all', 'online', 'offline', 'hybrid'].includes(mode) || !['all', 'present', 'late', 'absent', 'excused'].includes(status)) {
      res.status(400).json({ error: 'Invalid attendance mode or status filter.' });
      return;
    }
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(student_name) LIKE LOWER(?) OR LOWER(student_email) LIKE LOWER(?) OR LOWER(course_title) LIKE LOWER(?) OR LOWER(branch_name) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern, pattern);
    }
    if (mode !== 'all') { clauses.push('mode = ?'); params.push(mode); }
    if (status !== 'all') { clauses.push('status = ?'); params.push(status); }
    if (courseTitle && courseTitle !== 'all') { clauses.push('course_title = ?'); params.push(courseTitle); }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM attendance_records' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM attendance_records' + where, params),
    ]);
    const total = Number(count?.total || 0);
    const summaryRow = await db.get<Record<string, number | string | null>>(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused,
        SUM(CASE WHEN mode = 'online' THEN 1 ELSE 0 END) AS online,
        SUM(CASE WHEN mode = 'offline' THEN 1 ELSE 0 END) AS offline,
        SUM(CASE WHEN mode = 'hybrid' THEN 1 ELSE 0 END) AS hybrid
       FROM attendance_records`
    );
    const summary = {
      total: Number(summaryRow?.total || 0),
      present: Number(summaryRow?.present || 0),
      late: Number(summaryRow?.late || 0),
      absent: Number(summaryRow?.absent || 0),
      excused: Number(summaryRow?.excused || 0),
      online: Number(summaryRow?.online || 0),
      offline: Number(summaryRow?.offline || 0),
      hybrid: Number(summaryRow?.hybrid || 0),
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      attendance: rows.map((row) => ({
        id: String(row.id), studentId: String(row.student_id || ''),
        studentName: String(row.student_name || ''), studentEmail: String(row.student_email || ''),
        branchName: String(row.branch_name || ''), courseTitle: String(row.course_title || ''),
        sessionDate: String(row.session_date || ''), mode: String(row.mode || 'online'),
        status: String(row.status || 'absent'), teacherId: String(row.teacher_id || ''),
        teacherName: String(row.teacher_name || ''), notes: String(row.notes || ''),
        recordedBy: String(row.recorded_by || ''), createdAt: String(row.created_at || ''),
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit), summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load attendance records.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/activity-logs', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(actor_email) LIKE LOWER(?) OR LOWER(actor_role) LIKE LOWER(?) OR LOWER(action_type) LIKE LOWER(?) OR LOWER(summary) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM activity_logs' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM activity_logs' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      logs: rows.map((row) => ({
        id: String(row.id), actorEmail: String(row.actor_email || ''),
        actorRole: String(row.actor_role || ''), actionType: String(row.action_type || ''),
        summary: String(row.summary || ''), createdAt: String(row.created_at || ''),
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load activity logs.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.get('/live-classes', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(title) LIKE LOWER(?) OR LOWER(instructor_name) LIKE LOWER(?) OR LOWER(track) LIKE LOWER(?) OR LOWER(branch_name) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>('SELECT * FROM live_classes' + where + ' ORDER BY scheduled_iso ASC, id ASC LIMIT ? OFFSET ?', [...params, paging.limit, paging.offset]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM live_classes' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ liveClasses: rows.map(mapLiveClassRow), page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load live classes.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});
adminRouter.get('/overview', requireAdminPin, async (_req, res) => {
  try {
    const db = getDb();
    const courses = (await db.all<Record<string, unknown>>('SELECT * FROM courses ORDER BY created_at DESC')).map(
      mapCourseRow
    );
    const [upcomingLiveClassRows, liveClassCountRow] = await Promise.all([
      db.all<Record<string, unknown>>('SELECT * FROM live_classes WHERE scheduled_iso >= ? AND trashed = 0 ORDER BY scheduled_iso ASC, id ASC LIMIT 10', [new Date().toISOString()]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM live_classes WHERE active = 1'),
    ]);
    const liveClasses = upcomingLiveClassRows.map(mapLiveClassRow);
    const liveClassCount = Number(liveClassCountRow?.total || 0);
    const payments = await db.all<Record<string, unknown>>(
      'SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 200'
    );
    const enrollments = await db.all<Record<string, unknown>>(
      'SELECT * FROM enrollments ORDER BY enrolled_at DESC LIMIT 300'
    );
    const attendance = await db.all<Record<string, unknown>>(
      'SELECT * FROM attendance_records ORDER BY created_at DESC LIMIT 200'
    );
    const logs = await db.all<Record<string, unknown>>(
      'SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 150'
    );
    // Branch managers and guardian reports are fetched by their dedicated paginated
    // endpoints when those workspaces are opened; do not duplicate full-table reads here.
    const settings = await getSiteSettings(db);
    const requestedToday = String(_req.query.today || '');
    const today = requestedToday || new Date().toISOString().slice(0, 10);
    const parsedToday = new Date(today + 'T00:00:00.000Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || Number.isNaN(parsedToday.getTime()) || parsedToday.toISOString().slice(0, 10) !== today) {
      res.status(400).json({ error: 'A valid local calendar date (YYYY-MM-DD) is required.' });
      return;
    }
    // Dashboard dates are Bangladesh-local calendar dates (UTC+06:00).
    // Query the full local day in UTC so totals are independent of the 200-row UI feed.
    const todayStart = new Date(`${today}T00:00:00+06:00`);
    const todayStartIso = todayStart.toISOString();
    const tomorrowStartIso = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const todayLiveClassCount = await db.get<{ total: number | string }>(
      'SELECT COUNT(*) AS total FROM live_classes WHERE active = 1 AND scheduled_iso >= ? AND scheduled_iso < ?',
      [todayStartIso, tomorrowStartIso]
    );
    const trendStart = new Date(today + 'T00:00:00.000Z');
    trendStart.setUTCDate(1);
    trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);
    const trendStartIso = trendStart.toISOString();
    const [userCounts, teacherVerificationCounts, userRegistrations, courseCounts, enrollmentCounts, paymentCounts, paymentGatewayRows, verifiedRevenueByMonthRows, attendanceCounts, admissionCounts, revenueByCategory] = await Promise.all([
      db.all<{ role: string; total: number | string }>('SELECT role, COUNT(*) AS total FROM users GROUP BY role'),
      db.get<{ total: number | string }>(
        "SELECT COUNT(*) AS total FROM users WHERE role = 'teacher' AND teacher_verification_status = 'pending' AND TRIM(COALESCE(teacher_document_url, '')) <> ''"
      ),
      db.all<{ role: string; month: string; total: number | string }>(
        "SELECT role, SUBSTR(created_at, 1, 7) AS month, COUNT(*) AS total FROM users WHERE created_at >= ? AND role IN ('student', 'teacher') GROUP BY role, SUBSTR(created_at, 1, 7)",
        [trendStartIso]
      ),
      db.get<{ published: number | string; draft: number | string }>(
        'SELECT SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) AS published, SUM(CASE WHEN published = 0 THEN 1 ELSE 0 END) AS draft FROM courses WHERE trashed = 0'
      ),
      db.get<{ active: number | string; completed: number | string }>(
        "SELECT SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed FROM enrollments"
      ),
      db.get<{ total_transactions: number | string; verified_count: number | string; verified_revenue: number | string; verified_revenue_today: number | string; pending_count: number | string; pending_revenue: number | string; rejected_count: number | string }>(
        "SELECT COUNT(*) AS total_transactions, SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verified_count, SUM(CASE WHEN status = 'verified' THEN amount_bdt ELSE 0 END) AS verified_revenue, SUM(CASE WHEN status = 'verified' AND created_at >= ? AND created_at < ? THEN amount_bdt ELSE 0 END) AS verified_revenue_today, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count, SUM(CASE WHEN status = 'pending' THEN amount_bdt ELSE 0 END) AS pending_revenue, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count FROM payment_transactions",
        [todayStartIso, tomorrowStartIso]
      ),
      db.all<{ gateway: string; total: number | string; amount: number | string }>(
        "SELECT COALESCE(NULLIF(TRIM(gateway), ''), 'Other') AS gateway, COUNT(*) AS total, SUM(amount_bdt) AS amount FROM payment_transactions GROUP BY COALESCE(NULLIF(TRIM(gateway), ''), 'Other') ORDER BY amount DESC, gateway ASC"
      ),
      db.all<{ month: string; revenue: number | string }>(
        "SELECT SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, 7) AS month, SUM(amount_bdt) AS revenue FROM payment_transactions WHERE status = 'verified' AND COALESCE(NULLIF(verified_at, ''), created_at) >= ? GROUP BY SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, 7)",
        [trendStartIso]
      ),
      db.get<{ total: number | string; present: number | string; late: number | string; absent: number | string; excused: number | string; course_count: number | string; all_time_total: number | string }>(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late, SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent, SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused, COUNT(DISTINCT COALESCE(NULLIF(course_id, ''), NULLIF(course_title, ''))) AS course_count, (SELECT COUNT(*) FROM attendance_records) AS all_time_total FROM attendance_records WHERE DATE(session_date) = ?",
        [today]
      ),
      db.get<{ total: number | string; pending: number | string; approved: number | string; rejected: number | string }>(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected FROM admission_applications"
      ),
      db.all<{ category: string; revenue: number | string; total: number | string }>(
        "SELECT COALESCE(NULLIF(TRIM(c.category), ''), 'Other') AS category, SUM(CASE WHEN e.status <> 'suspended' THEN e.amount_paid_bdt ELSE 0 END) AS revenue, COUNT(*) AS total FROM enrollments e LEFT JOIN courses c ON c.id = e.course_id GROUP BY COALESCE(NULLIF(TRIM(c.category), ''), 'Other') ORDER BY revenue DESC"
      ),
    ]);
    const attendanceModeCounts = await db.get<{ online: number | string; offline: number | string; hybrid: number | string }>(
      "SELECT SUM(CASE WHEN mode = 'online' THEN 1 ELSE 0 END) AS online, SUM(CASE WHEN mode = 'offline' THEN 1 ELSE 0 END) AS offline, SUM(CASE WHEN mode = 'hybrid' THEN 1 ELSE 0 END) AS hybrid FROM attendance_records"
    );
    const userCount = (role: string) => Number(userCounts.find((row) => row.role === role)?.total || 0);
    const totalUserCount = userCounts.reduce((total, row) => total + Number(row.total || 0), 0);
    const userRegistrationsByMonth = Array.from({ length: 6 }, (_, index) => {
      const monthDate = new Date(trendStart);
      monthDate.setUTCMonth(monthDate.getUTCMonth() + index);
      const month = monthDate.toISOString().slice(0, 7);
      const count = (role: string) => Number(userRegistrations.find((row) => row.role === role && row.month === month)?.total || 0);
      return { month, studentCount: count('student'), teacherCount: count('teacher') };
    });
    const verifiedRevenueByMonth = Array.from({ length: 6 }, (_, index) => {
      const monthDate = new Date(trendStart);
      monthDate.setUTCMonth(monthDate.getUTCMonth() + index);
      const month = monthDate.toISOString().slice(0, 7);
      const revenue = Number(verifiedRevenueByMonthRows.find((row) => row.month === month)?.revenue || 0);
      return { month, revenueBdt: revenue };
    });
    const analytics = {
      adminCount: userCount('admin'),
      totalUserCount,
      studentCount: userCount('student'),
      teacherCount: userCount('teacher'),
      employeeCount: userCount('employee'),
      pendingTeacherVerificationCount: Number(teacherVerificationCounts?.total || 0),
      userRegistrationsByMonth,
      verifiedRevenueByMonth,
      publishedCoursesCount: Number(courseCounts?.published || 0),
      draftCoursesCount: Number(courseCounts?.draft || 0),
      activeEnrollments: Number(enrollmentCounts?.active || 0),
      completedEnrollments: Number(enrollmentCounts?.completed || 0),
      totalPaymentTransactions: Number(paymentCounts?.total_transactions || 0),
      verifiedPaymentCount: Number(paymentCounts?.verified_count || 0),
      verifiedRevenueBdt: Number(paymentCounts?.verified_revenue || 0),
      verifiedRevenueTodayBdt: Number(paymentCounts?.verified_revenue_today || 0),
      pendingPaymentCount: Number(paymentCounts?.pending_count || 0),
      pendingRevenueBdt: Number(paymentCounts?.pending_revenue || 0),
      rejectedPaymentCount: Number(paymentCounts?.rejected_count || 0),
      paymentGatewayBreakdown: paymentGatewayRows.map((row) => ({ gateway: String(row.gateway || 'Other'), count: Number(row.total || 0), amountBdt: Number(row.amount || 0) })),
      attendanceTotalToday: Number(attendanceCounts?.total || 0),
      attendancePresentToday: Number(attendanceCounts?.present || 0),
      attendanceLateToday: Number(attendanceCounts?.late || 0),
      attendanceAbsentToday: Number(attendanceCounts?.absent || 0),
      attendanceExcusedToday: Number(attendanceCounts?.excused || 0),
      attendanceCourseCountToday: Number(attendanceCounts?.course_count || 0),
      totalAttendanceRecords: Number(attendanceCounts?.all_time_total || 0),
      todayLiveClassCount: Number(todayLiveClassCount?.total || 0),
      attendanceOnlineRecords: Number(attendanceModeCounts?.online || 0),
      attendanceOfflineRecords: Number(attendanceModeCounts?.offline || 0),
      attendanceHybridRecords: Number(attendanceModeCounts?.hybrid || 0),
      totalAdmissionApplications: Number(admissionCounts?.total || 0),
      pendingAdmissionApplications: Number(admissionCounts?.pending || 0),
      approvedAdmissionApplications: Number(admissionCounts?.approved || 0),
      rejectedAdmissionApplications: Number(admissionCounts?.rejected || 0),
      revenueByCategory: revenueByCategory.map((row) => ({
        category: row.category,
        revenueBdt: Number(row.revenue || 0),
        count: Number(row.total || 0),
      })),
    };

    res.json({
      analytics,
      courses,
      liveClasses,
      liveClassCount,
      payments: payments.map((t) => ({
        id: String(t.id),
        txId: String(t.tx_id),
        userId: String(t.user_id),
        studentName: String(t.student_name),
        studentEmail: String(t.student_email),
        studentPhone: String(t.student_phone || ''),
        courseId: String(t.course_id),
        courseTitle: String(t.course_title),
        gateway: String(t.gateway),
        amountBdt: Number(t.amount_bdt),
        originalPriceBdt: Number(t.original_price_bdt),
        couponCode: String(t.coupon_code || ''),
        discountPercent: Number(t.discount_percent ?? 0),
        status: String(t.status),
        verificationNote: String(t.verification_note || ''),
        branchId: String(t.branch_id || ''),
        createdAt: String(t.created_at),
        verifiedAt: String(t.verified_at || ''),
      })),
      // Admission applications are served by the paginated directory endpoint.
      admissionApplications: [],
      enrollments: enrollments.map((e) => ({
        id: String(e.id),
        userId: String(e.user_id),
        courseId: String(e.course_id),
        batchId: e.batch_id ? String(e.batch_id) : null,
        enrolledAt: String(e.enrolled_at),
        completedLessonIds: parseJsonArray<string>(e.completed_lesson_ids_json),
        quizScores: parseJsonRecord<number>(e.quiz_scores_json),
        progressPercent: Number(e.progress_percent ?? 0),
        paymentMethod: String(e.payment_method || ''),
        transactionId: String(e.transaction_id || ''),
        amountPaidBdt: Number(e.amount_paid_bdt ?? 0),
        couponCode: String(e.coupon_code || ''),
        status: String(e.status || 'active'),
      })),
      attendance: attendance.map((a) => ({
        id: String(a.id),
        studentId: String(a.student_id || ''),
        studentName: String(a.student_name),
        studentEmail: String(a.student_email || ''),
        branchName: String(a.branch_name || ''),
        courseTitle: String(a.course_title),
        sessionDate: String(a.session_date),
        mode: String(a.mode),
        status: String(a.status),
        recordedBy: String(a.recorded_by),
        createdAt: String(a.created_at),
      })),
      logs: logs.map((l) => ({
        id: String(l.id),
        actorEmail: String(l.actor_email),
        actorRole: String(l.actor_role),
        actionType: String(l.action_type),
        summary: String(l.summary),
        createdAt: String(l.created_at),
      })),
      // Compatibility fields remain empty; workspaces load these records on demand.
      branchManagers: [],
      guardianReports: [],
      settings,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load admin overview.' });
  }
});

adminRouter.put('/settings', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const incoming = req.body as Partial<SiteSettings>;
    let cleanLegalPages: SiteSettings['legalPages'] | undefined;
    if (incoming.legalPages !== undefined) {
      const pages = incoming.legalPages;
      const allowedLegalSlugs = new Set(['privacy-policy', 'terms', 'refund-policy', 'cookie-policy', 'about', 'contact']);
      const blockedSlugs = new Set(['api', 'uploads', 'admin', 'admin-secret', 'portal-control-x', 'teacher', 'teacher-studio', 'student', 'my-learning', 'classroom', 'guardian', 'branch-manager', 'employee', 'verify-cert', 'live-classes', 'courses', 'course', 'programs', 'store', 'teachers', 'login', 'register', 'setup', 'install', 'health', 'sitemap-xml', 'robots-txt', 'hsc', 'ssc', 'class', 'class-5-8', 'english', 'skills', 'free', 'category', 'landing-hsc', 'landing-ssc', 'landing-class', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'landing-teachers', 'landing-category']);
      if (!Array.isArray(pages) || pages.length > 50) {
        res.status(400).json({ error: 'Legal pages must be a list containing no more than 50 pages.' });
        return;
      }
      const seenSlugs = new Set<string>();
      const validPages = pages.every((page) => {
        const slug = String(page?.slug || '').trim().toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 48 ||
            (blockedSlugs.has(slug) && !allowedLegalSlugs.has(slug)) || seenSlugs.has(slug)) return false;
        seenSlugs.add(slug);
        return Boolean(String(page?.id || '').trim()) &&
          String(page.titleBn || '').length <= 150 && String(page.titleEn || '').length <= 150 &&
          String(page.contentBn || '').length <= 30000 && String(page.contentEn || '').length <= 30000 &&
          String(page.metaTitle || '').length <= 100 && String(page.metaDescription || '').length <= 200;
      });
      if (!validPages) {
        res.status(400).json({ error: 'One or more legal pages have an invalid or duplicate URL slug, or exceed the content limits.' });
        return;
      }
      cleanLegalPages = pages.map((page, index) => ({
        id: String(page.id).trim().slice(0, 100),
        slug: String(page.slug).trim().toLowerCase(),
        titleBn: String(page.titleBn || '').trim(),
        titleEn: String(page.titleEn || '').trim(),
        contentBn: String(page.contentBn || '').slice(0, 30000),
        contentEn: String(page.contentEn || '').slice(0, 30000),
        metaTitle: String(page.metaTitle || '').trim().slice(0, 100),
        metaDescription: String(page.metaDescription || '').trim().slice(0, 200),
        published: page.published === true,
        showInFooter: page.showInFooter === true,
        order: Number.isFinite(Number(page.order)) ? Math.max(0, Math.min(1000, Number(page.order))) : index + 1,
      }));
    }
    const requestedAdminPath = incoming.securitySettings?.customAdminPath;
    if (requestedAdminPath !== undefined && String(requestedAdminPath).trim() !== '' && !resolveCustomAdminEntryPath(String(requestedAdminPath))) {
      res.status(400).json({ error: 'Admin URL must be 6–48 characters using lowercase letters, numbers and single hyphens; reserved paths are not allowed.' });
      return;
    }
    const db = getDb();
    const current = await getSiteSettings(db);
    const incomingSweep = (incoming.themeColors || {}) as NonNullable<SiteSettings['themeColors']>;
    const currentSweep = (current.themeColors || {}) as NonNullable<SiteSettings['themeColors']>;
    const incomingVisualEffects = incoming.visualEffects || {};
    const currentVisualEffects = current.visualEffects || {};
    const safeVisualColor = (value: unknown, fallback: string) => {
      const candidate = String(value ?? fallback);
      return /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate.toUpperCase() : fallback;
    };
    const clampSweepNumber = (value: unknown, fallback: number, min: number, max: number) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
    };
    const requestedSweepColor = String(incomingSweep.cardLightSweepColor ?? currentSweep.cardLightSweepColor ?? '#FFFFFF');
    const safeSweepColor = /^#[0-9a-fA-F]{6}$/.test(requestedSweepColor) ? requestedSweepColor.toUpperCase() : '#FFFFFF';
    const requestedSweepStyle = incomingSweep.cardLightSweepStyle ?? currentSweep.cardLightSweepStyle ?? 'bright';
    const safeSweepStyle = requestedSweepStyle === 'soft' || requestedSweepStyle === 'line' ? requestedSweepStyle : 'bright';
    const merged: SiteSettings = {
      ...current,
      ...incoming,
      legalPages: cleanLegalPages === undefined ? current.legalPages : cleanLegalPages,
      carouselSettings: {
        ...current.carouselSettings,
        ...(incoming.carouselSettings || {}),
      },
      photoStoryCarousel: {
        ...current.photoStoryCarousel!,
        ...(incoming.photoStoryCarousel || {}),
        enabled: incoming.photoStoryCarousel?.enabled ?? current.photoStoryCarousel?.enabled ?? true,
        headingBn: String(incoming.photoStoryCarousel?.headingBn ?? current.photoStoryCarousel?.headingBn ?? '').slice(0, 220),
        headingEn: String(incoming.photoStoryCarousel?.headingEn ?? current.photoStoryCarousel?.headingEn ?? '').slice(0, 320),
        speedSeconds: Math.min(120, Math.max(15, Number(incoming.photoStoryCarousel?.speedSeconds ?? current.photoStoryCarousel?.speedSeconds ?? 35))),
        images: (Array.isArray(incoming.photoStoryCarousel?.images) ? incoming.photoStoryCarousel.images : current.photoStoryCarousel?.images || [])
          .slice(0, 40)
          .map((photo) => ({
            id: String(photo.id || '').slice(0, 100),
            url: String(photo.url || '').slice(0, 2048),
            altBn: String(photo.altBn || '').slice(0, 240),
            altEn: String(photo.altEn || '').slice(0, 240),
            active: photo.active !== false,
          }))
          .filter((photo) => photo.id && photo.url),
      },
      loadingScreen: {
        enabled: incoming.loadingScreen?.enabled ?? current.loadingScreen?.enabled ?? true,
        logoUrl: incoming.loadingScreen?.logoUrl ?? current.loadingScreen?.logoUrl ?? current.logoUrl ?? '/aec-logo.png',
        animation: incoming.loadingScreen?.animation ?? current.loadingScreen?.animation ?? 'orbit',
        textBn: incoming.loadingScreen?.textBn ?? current.loadingScreen?.textBn ?? 'লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...',
        textEn: incoming.loadingScreen?.textEn ?? current.loadingScreen?.textEn ?? 'Loading, please wait...',
        backgroundColor: incoming.loadingScreen?.backgroundColor ?? current.loadingScreen?.backgroundColor ?? '#050814',
        speedMs: Math.min(3000, Math.max(600, Number(incoming.loadingScreen?.speedMs ?? current.loadingScreen?.speedMs ?? 1400))),
      },
      visualEffects: {
        enabled: incomingVisualEffects.enabled === undefined ? currentVisualEffects.enabled !== false : incomingVisualEffects.enabled === true,
        homepageEnabled: incomingVisualEffects.homepageEnabled === undefined ? currentVisualEffects.homepageEnabled !== false : incomingVisualEffects.homepageEnabled === true,
        adminEnabled: incomingVisualEffects.adminEnabled === undefined ? currentVisualEffects.adminEnabled !== false : incomingVisualEffects.adminEnabled === true,
        crudEnabled: incomingVisualEffects.crudEnabled === undefined ? currentVisualEffects.crudEnabled !== false : incomingVisualEffects.crudEnabled === true,
        lightSweepEnabled: incomingVisualEffects.lightSweepEnabled === undefined ? currentVisualEffects.lightSweepEnabled !== false : incomingVisualEffects.lightSweepEnabled === true,
        borderGlowEnabled: incomingVisualEffects.borderGlowEnabled === undefined ? currentVisualEffects.borderGlowEnabled !== false : incomingVisualEffects.borderGlowEnabled === true,
        hoverGlowEnabled: incomingVisualEffects.hoverGlowEnabled === undefined ? currentVisualEffects.hoverGlowEnabled !== false : incomingVisualEffects.hoverGlowEnabled === true,
        pulseEnabled: incomingVisualEffects.pulseEnabled === undefined ? currentVisualEffects.pulseEnabled === true : incomingVisualEffects.pulseEnabled === true,
        desktopEnabled: incomingVisualEffects.desktopEnabled === undefined ? currentVisualEffects.desktopEnabled !== false : incomingVisualEffects.desktopEnabled === true,
        mobileEnabled: incomingVisualEffects.mobileEnabled === undefined ? currentVisualEffects.mobileEnabled !== false : incomingVisualEffects.mobileEnabled === true,
        homepageCardsEnabled: incomingVisualEffects.homepageCardsEnabled === undefined ? currentVisualEffects.homepageCardsEnabled !== false : incomingVisualEffects.homepageCardsEnabled === true,
        homepageSectionsEnabled: incomingVisualEffects.homepageSectionsEnabled === undefined ? currentVisualEffects.homepageSectionsEnabled !== false : incomingVisualEffects.homepageSectionsEnabled === true,
        adminCardsEnabled: incomingVisualEffects.adminCardsEnabled === undefined ? currentVisualEffects.adminCardsEnabled !== false : incomingVisualEffects.adminCardsEnabled === true,
        crudFormsEnabled: incomingVisualEffects.crudFormsEnabled === undefined ? currentVisualEffects.crudFormsEnabled !== false : incomingVisualEffects.crudFormsEnabled === true,
        crudTablesEnabled: incomingVisualEffects.crudTablesEnabled === undefined ? currentVisualEffects.crudTablesEnabled !== false : incomingVisualEffects.crudTablesEnabled === true,
        crudButtonsEnabled: incomingVisualEffects.crudButtonsEnabled === undefined ? currentVisualEffects.crudButtonsEnabled !== false : incomingVisualEffects.crudButtonsEnabled === true,
        crudFieldsEnabled: incomingVisualEffects.crudFieldsEnabled === undefined ? currentVisualEffects.crudFieldsEnabled !== false : incomingVisualEffects.crudFieldsEnabled === true,
        sweepStyle: incomingVisualEffects.sweepStyle === 'soft' || incomingVisualEffects.sweepStyle === 'line' ? incomingVisualEffects.sweepStyle : incomingVisualEffects.sweepStyle === 'beam' ? 'beam' : currentVisualEffects.sweepStyle === 'soft' || currentVisualEffects.sweepStyle === 'line' ? currentVisualEffects.sweepStyle : 'beam',
        borderStyle: incomingVisualEffects.borderStyle === 'gradient' || incomingVisualEffects.borderStyle === 'solid' ? incomingVisualEffects.borderStyle : incomingVisualEffects.borderStyle === 'glow' ? 'glow' : currentVisualEffects.borderStyle === 'gradient' || currentVisualEffects.borderStyle === 'solid' ? currentVisualEffects.borderStyle : 'glow',
        sweepColor: safeVisualColor(incomingVisualEffects.sweepColor ?? currentVisualEffects.sweepColor, '#FF9B45'),
        borderColor: safeVisualColor(incomingVisualEffects.borderColor ?? currentVisualEffects.borderColor, '#FB923C'),
        glowColor: safeVisualColor(incomingVisualEffects.glowColor ?? currentVisualEffects.glowColor, '#F97316'),
        intensity: clampSweepNumber(incomingVisualEffects.intensity ?? currentVisualEffects.intensity, 65, 0, 100),
        speedMs: clampSweepNumber(incomingVisualEffects.speedMs ?? currentVisualEffects.speedMs, 6400, 1800, 12000),
        staggerMs: clampSweepNumber(incomingVisualEffects.staggerMs ?? currentVisualEffects.staggerMs, 720, 150, 2400),
        borderWidth: clampSweepNumber(incomingVisualEffects.borderWidth ?? currentVisualEffects.borderWidth, 1.5, 1, 4),
        direction: incomingVisualEffects.direction === 'rtl' || (incomingVisualEffects.direction === undefined && currentVisualEffects.direction === 'rtl') ? 'rtl' : 'ltr',
      },
      themeColors: {
        ...current.themeColors!,
        ...(incoming.themeColors || {}),
        heroLightSweepEnabled: incomingSweep.heroLightSweepEnabled === undefined ? currentSweep.heroLightSweepEnabled !== false : incomingSweep.heroLightSweepEnabled === true,
        classroomLightSweepEnabled: incomingSweep.classroomLightSweepEnabled === undefined ? currentSweep.classroomLightSweepEnabled !== false : incomingSweep.classroomLightSweepEnabled === true,
        cardLightSweepSpeedSeconds: clampSweepNumber(incomingSweep.cardLightSweepSpeedSeconds ?? currentSweep.cardLightSweepSpeedSeconds, 3.4, 1.2, 12),
        cardLightSweepBrightness: clampSweepNumber(incomingSweep.cardLightSweepBrightness ?? currentSweep.cardLightSweepBrightness, 82, 10, 100),
        cardLightSweepColor: safeSweepColor,
        cardLightSweepStyle: safeSweepStyle,
      },
      seoMeta: {
        ...current.seoMeta!,
        ...(incoming.seoMeta || {}),
      },
      securitySettings: {
        ...current.securitySettings!,
        ...(incoming.securitySettings || {}),
        customAdminPath: requestedAdminPath === undefined
          ? current.securitySettings?.customAdminPath || ''
          : (String(requestedAdminPath).trim() ? resolveCustomAdminEntryPath(String(requestedAdminPath))!.slice(1) : ''),
      },
      appSettings: {
        ...(current.appSettings || {}),
        ...(incoming.appSettings || {}),
        appEnabled: incoming.appSettings?.appEnabled ?? current.appSettings?.appEnabled ?? true,
        maintenanceMode: incoming.appSettings?.maintenanceMode ?? current.appSettings?.maintenanceMode ?? false,
        maintenanceMessageBn: String(incoming.appSettings?.maintenanceMessageBn ?? current.appSettings?.maintenanceMessageBn ?? '').slice(0, 1000),
        maintenanceMessageEn: String(incoming.appSettings?.maintenanceMessageEn ?? current.appSettings?.maintenanceMessageEn ?? '').slice(0, 1000),
        studentRegistrationEnabled: incoming.appSettings?.studentRegistrationEnabled ?? current.appSettings?.studentRegistrationEnabled ?? true,
        courseCatalogEnabled: incoming.appSettings?.courseCatalogEnabled ?? current.appSettings?.courseCatalogEnabled ?? true,
        liveClassesEnabled: incoming.appSettings?.liveClassesEnabled ?? current.appSettings?.liveClassesEnabled ?? true,
        paymentsEnabled: incoming.appSettings?.paymentsEnabled ?? current.appSettings?.paymentsEnabled ?? true,
        teacherPortalEnabled: incoming.appSettings?.teacherPortalEnabled ?? current.appSettings?.teacherPortalEnabled ?? true,
      },
      verificationSettings: {
        emailEnabled: incoming.verificationSettings?.emailEnabled ?? current.verificationSettings?.emailEnabled ?? true,
        // SMS is deliberately locked off until an authorized SMS route has been configured server-side.
        smsEnabled: false,
        smsRouteConfigured: false,
        otpExpiryMinutes: Math.min(30, Math.max(2, Number(incoming.verificationSettings?.otpExpiryMinutes ?? current.verificationSettings?.otpExpiryMinutes ?? 10))),
        maxAttempts: Math.min(10, Math.max(3, Number(incoming.verificationSettings?.maxAttempts ?? current.verificationSettings?.maxAttempts ?? 5))),
        resendCooldownSeconds: Math.min(600, Math.max(30, Number(incoming.verificationSettings?.resendCooldownSeconds ?? current.verificationSettings?.resendCooldownSeconds ?? 60))),
        resendLimitPerWindow: Math.min(10, Math.max(1, Number(incoming.verificationSettings?.resendLimitPerWindow ?? current.verificationSettings?.resendLimitPerWindow ?? 3))),
      },
    };

    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      await tx.run(
        "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
        [JSON.stringify(merged), now]
      );

      if (Array.isArray(merged.campuses)) {
        const keepIds: string[] = [];
        for (let i = 0; i < merged.campuses.length; i += 1) {
          const c = merged.campuses[i];
          if (!c.id) continue;
          keepIds.push(c.id);
          const existingBranch = await tx.get<{ id: string }>('SELECT id FROM branches WHERE id = ?', [c.id]);
          const isActive = c.active !== false && !c.suspended ? 1 : 0;
          if (existingBranch) {
            await tx.run(
              'UPDATE branches SET name_bn = ?, name_en = ?, address_bn = ?, address_en = ?, city = ?, phone = ?, active = ?, sort_order = ? WHERE id = ?',
              [c.nameBn, c.nameEn, c.addressBn, c.addressEn, c.city || 'Dhaka', c.phone || '', isActive, i + 1, c.id]
            );
          } else {
            await tx.run(
              'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              [c.id, c.nameBn, c.nameEn, c.addressBn, c.addressEn, c.city || 'Dhaka', c.phone || '', isActive, i + 1]
            );
          }
        }
        // Removing a branch from the CMS archives it; historical enrollments,
        // payments, attendance and audit records may still reference its ID.
        if (keepIds.length > 0) {
          const placeholders = keepIds.map(() => '?').join(', ');
          await tx.run(`UPDATE branches SET active = 0 WHERE id NOT IN (${placeholders})`, keepIds);
        } else {
          await tx.run('UPDATE branches SET active = 0');
        }
      }

      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          req.user!.email,
          req.user!.role,
          'settings_updated',
          `Updated platform CMS, Carousel, SEO & Configuration settings`,
          now,
        ]
      );
    });
    res.json({ settings: merged });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save site settings.' });
  }
});

// Dedicated Carousel Settings + Slides Management Endpoints
adminRouter.put('/carousel', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      heroSliders?: SiteSettings['heroSliders'];
      carouselSettings?: SiteSettings['carouselSettings'];
    };
    const db = getDb();
    const current = await getSiteSettings(db);
    const slides = Array.isArray(body.heroSliders)
      ? body.heroSliders.map((s, idx) => ({
          ...s,
          order: idx + 1,
          active: s.active !== false,
        }))
      : current.heroSliders;

    const cSettings = body.carouselSettings
      ? {
          ...current.carouselSettings,
          ...body.carouselSettings,
          autoplay: body.carouselSettings.autoplay !== false,
          intervalMs: Math.min(15000, Math.max(2000, Number(body.carouselSettings.intervalMs || 4500))),
          animationType: (body.carouselSettings.animationType === 'slide' ? 'slide' : 'fade') as SiteSettings['carouselSettings']['animationType'],
          referenceLayoutVersion: 2,
          transitionDurationMs: Math.min(1600, Math.max(550, Number(body.carouselSettings.transitionDurationMs || 900))),
          imageFit: (body.carouselSettings.imageFit === 'cover' ? 'cover' : 'contain') as SiteSettings['carouselSettings']['imageFit'],
          sidePreviewsEnabled: body.carouselSettings.sidePreviewsEnabled !== false,
          showArrows: body.carouselSettings.showArrows !== false,
          showDots: body.carouselSettings.showDots !== false,
        }
      : current.carouselSettings;

    const updated: SiteSettings = {
      ...current,
      heroSliders: slides,
      carouselSettings: cSettings,
    };

    const now = new Date().toISOString();
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [JSON.stringify(updated), now]
    );

    res.json({
      heroSliders: updated.heroSliders,
      carouselSettings: updated.carouselSettings,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save carousel configuration.' });
  }
});

adminRouter.get('/teacher-verification/history', requireAdminPin, async (req, res) => {
  try {
    const requestedLimit = Number(req.query.limit);
    const requestedOffset = Number(req.query.offset);
    const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, Math.floor(requestedLimit))) : 50;
    const offset = Number.isFinite(requestedOffset) ? Math.max(0, Math.floor(requestedOffset)) : 0;
    const teacherUid = String(req.query.teacherUid || '').trim().slice(0, 128);
    const db = getDb();
    const filter = teacherUid
      ? " AND ((l.action_type = 'teacher_verification_submitted' AND (LOWER(l.actor_email) = LOWER((SELECT email FROM users WHERE uid = ? AND role = 'teacher')) OR l.summary LIKE ?)) OR (l.action_type = 'teacher_verification_reviewed' AND l.summary LIKE ?))"
      : '';
    const params: Array<string | number> = teacherUid
      ? [teacherUid, `%Teacher ${teacherUid} submitted a verification document link:%`, `%Teacher ${teacherUid} verification%`, limit, offset]
      : [limit, offset];
    const rows = await db.all<Record<string, unknown>>(
      `SELECT l.id, l.actor_email, l.actor_role, l.action_type, l.summary, l.created_at,
        CASE WHEN l.action_type = 'teacher_verification_submitted'
          THEN (SELECT uid FROM users WHERE LOWER(email) = LOWER(l.actor_email) AND role = 'teacher' LIMIT 1)
          ELSE NULL END AS submitted_teacher_uid
       FROM activity_logs l
       WHERE l.action_type IN ('teacher_verification_submitted', 'teacher_verification_reviewed')${filter}
       ORDER BY l.created_at DESC, l.id DESC LIMIT ? OFFSET ?`,
      params
    );
    const events = rows.map((row) => {
      const summary = String(row.summary || '');
      const submittedUid = summary.match(/^Teacher ([^ ]+) submitted a verification document link/)?.[1] || '';
      const reviewUid = summary.match(/^Teacher ([^ ]+) verification /)?.[1] || '';
      return {
        id: String(row.id),
        teacherUid: String(submittedUid || row.submitted_teacher_uid || reviewUid),
        actorEmail: String(row.actor_email || ''),
        actorRole: String(row.actor_role || ''),
        actionType: String(row.action_type || ''),
        summary,
        createdAt: String(row.created_at || ''),
      };
    });
    res.json({ events, limit, offset, hasMore: events.length === limit });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load teacher verification history.' });
  }
});

adminRouter.patch('/users/:uid/verification', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { status?: string; note?: string };
    if (!['approved', 'rejected'].includes(String(body.status))) {
      res.status(400).json({ error: 'Verification status must be approved or rejected.' });
      return;
    }
    const note = String(body.note || '').trim().slice(0, 1000);
    if (body.status === 'rejected' && !note) {
      res.status(400).json({ error: 'A reason is required when rejecting verification.' });
      return;
    }
    const db = getDb();
    const target = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE uid = ?', [req.params.uid]);
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    if (String(target.role) !== 'teacher') { res.status(400).json({ error: 'Only teacher accounts can be verified.' }); return; }
    if (!String(target.teacher_document_url || '').trim()) {
      res.status(400).json({ error: 'The teacher has not submitted a verification document link.' });
      return;
    }
    if (String(target.teacher_verification_status || 'not_submitted') !== 'pending') {
      res.status(409).json({ error: 'This teacher verification is not pending review. The teacher must submit or resubmit a document before another decision.' });
      return;
    }
    const now = new Date().toISOString();
    const reviewed = await db.transaction(async (tx) => {
      const changed = await tx.run(
        "UPDATE users SET teacher_verification_status = ?, teacher_verification_note = ?, teacher_verified_by = ?, teacher_verified_at = ? WHERE uid = ? AND role = 'teacher' AND teacher_verification_status = 'pending' AND TRIM(COALESCE(teacher_document_url, '')) <> '' AND teacher_document_url = ?",
        [body.status, note, req.user!.email, now, req.params.uid, String(target.teacher_document_url)]
      );
      if (changed.changes !== 1) return false;
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'admin', 'teacher_verification_reviewed', `Teacher ${req.params.uid} verification ${body.status}: ${note}`, now]
      );
      return true;
    });
    if (!reviewed) {
      res.status(409).json({ error: 'This teacher verification was already reviewed. Refresh the user record before trying again.' });
      return;
    }
    const updated = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE uid = ?', [req.params.uid]);
    res.json({ user: updated ? mapDbUserToProfile(updated) : null });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to review teacher verification.' });
  }
});

adminRouter.get('/users/:uid/sessions', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = String(req.params.uid || '').trim();
    if (!uid) { res.status(400).json({ error: 'User ID is required.' }); return; }
    const db = getDb();
    const target = await db.get<{ uid: string; session_version: number }>('SELECT uid, session_version FROM users WHERE uid = ?', [uid]);
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    const now = new Date().toISOString();
    const sessions = await db.all<Record<string, unknown>>(
      'SELECT id, device_label, user_agent, created_at, last_seen_at, expires_at, revoked_at, session_version FROM user_sessions WHERE user_uid = ? ORDER BY created_at DESC LIMIT 100',
      [uid]
    );
    res.json({
      sessions: sessions.map((session) => ({
        id: String(session.id),
        deviceLabel: String(session.device_label || 'Unknown device'),
        userAgent: String(session.user_agent || ''),
        createdAt: String(session.created_at),
        lastSeenAt: String(session.last_seen_at),
        expiresAt: String(session.expires_at),
        revokedAt: session.revoked_at ? String(session.revoked_at) : null,
        active: !session.revoked_at && String(session.expires_at) > now &&
          Number(session.session_version) === Number(target.session_version),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load device sessions.' });
  }
});

adminRouter.post('/users/:uid/sessions/:sessionId/revoke', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = String(req.params.uid || '').trim();
    const sessionId = String(req.params.sessionId || '').trim();
    if (!uid || !sessionId) { res.status(400).json({ error: 'User and session IDs are required.' }); return; }
    if (sessionId === req.sessionId) {
      res.status(400).json({ error: 'You cannot revoke the device session currently being used for this Admin action.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const target = await db.get<{ email: string }>('SELECT email FROM users WHERE uid = ?', [uid]);
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    const changed = await db.run(
      'UPDATE user_sessions SET revoked_at = ?, revoked_by = ? WHERE id = ? AND user_uid = ? AND revoked_at IS NULL',
      [now, req.user!.email, sessionId, uid]
    );
    if (changed.changes !== 1) { res.status(404).json({ error: 'Active device session not found. Refresh the device list.' }); return; }
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'admin', 'user_session_revoked',
        `Admin revoked session ${sessionId} for user ${uid} (${String(target.email || '')}).`, now]
    );
    res.json({ revoked: true, uid, sessionId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to revoke this device session.' });
  }
});

adminRouter.post('/users/:uid/revoke-sessions', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = String(req.params.uid || '').trim();
    if (!uid || uid === req.user!.uid) {
      res.status(400).json({ error: 'For safety, you cannot revoke your own active Admin session here.' });
      return;
    }
    const db = getDb();
    const target = await db.get<Record<string, unknown>>('SELECT uid, email, role FROM users WHERE uid = ?', [uid]);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const changed = await tx.run('UPDATE users SET session_version = session_version + 1 WHERE uid = ?', [uid]);
      if (changed.changes !== 1) throw new Error('Unable to revoke the user sessions.');
      await tx.run(
        'UPDATE user_sessions SET revoked_at = ?, revoked_by = ? WHERE user_uid = ? AND revoked_at IS NULL',
        [now, req.user!.email, uid]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'admin', 'user_sessions_revoked',
          `Admin revoked all active sessions for user ${uid} (${String(target.email || '')}, role ${String(target.role || '')}).`, now]
      );
    });
    res.json({ revoked: true, uid });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to revoke user sessions.' });
  }
});

adminRouter.post('/users', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = (req.body || {}) as { displayName?: unknown; email?: unknown; phone?: unknown; password?: unknown; branchId?: unknown; role?: unknown };
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const branchId = typeof body.branchId === 'string' && body.branchId.trim() ? body.branchId.trim() : 'online';
    const role = typeof body.role === 'string' ? body.role : 'student';
    if (!['student', 'teacher', 'branch_manager'].includes(role)) {
      res.status(400).json({ error: 'Admin-created accounts can only be Student, Teacher, or Branch Manager.' }); return;
    }
    if (role === 'branch_manager' && branchId === 'online') {
      res.status(400).json({ error: 'Select a specific campus for a Branch Manager account.' }); return;
    }
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' }); return;
    }
    if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' }); return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' }); return;
    }
    const normalizedPhone = phone.replace(/[\s()+-]/g, '');
    if (phone && !/^\d{8,15}$/.test(normalizedPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' }); return;
    }
    const db = getDb();
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) { res.status(409).json({ error: 'An account with this email already exists.' }); return; }
    if (normalizedPhone) {
      const duplicatePhone = await db.get<{ uid: string }>(
        `SELECT uid FROM users WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? LIMIT 1`,
        [normalizedPhone]
      );
      if (duplicatePhone) { res.status(409).json({ error: 'This mobile number is already linked to another account.' }); return; }
    }
    const uid = `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const passwordHash = await hashSecret(password);
    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, email, passwordHash, displayName, phone, role, branchId, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, req.user!.email, 'admin', 'admin_user_created', `Admin created ${role} account for ${displayName} (${email}) assigned to ${branchId}.`, now]
      );
    });
    const created = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE uid = ?', [uid]);
    if (!created) { res.status(500).json({ error: 'Student account was created but could not be loaded. Refresh the user list.' }); return; }
    res.status(201).json({ user: mapDbUserToProfile(created) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create student account.' });
  }
});

adminRouter.patch('/users/:uid/role', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const { uid } = req.params;
    const body = req.body as { role?: UserRole; active?: boolean; branchId?: string; displayName?: string; phone?: string };
    const validRoles: UserRole[] = ['admin', 'teacher', 'guardian', 'branch_manager', 'student'];
    if (body.role && !validRoles.includes(body.role)) {
      res.status(400).json({ error: 'Invalid user role.' });
      return;
    }
    if (body.displayName !== undefined && !body.displayName.trim()) {
      res.status(400).json({ error: 'Display name cannot be empty.' });
      return;
    }

    const db = getDb();
    let releaseQueueSlot!: () => void;
    const queueSlot = new Promise<void>((resolve) => { releaseQueueSlot = resolve; });
    const previousQueueSlot = adminAccessMutationQueue;
    adminAccessMutationQueue = queueSlot;
    await previousQueueSlot;

    let outcome: { status: number; error: string | null };
    try {
      outcome = await db.transaction(async (tx) => {
      // Serialize every Admin access mutation through the configured PIN row.
      // MySQL locks this stable InnoDB row until commit; SQLite's BEGIN IMMEDIATE
      // already serializes writers. The PIN row exists for every PIN-authorized request.
      if (tx.client === 'mysql') {
        const gate = await tx.get<{ secret_key: string }>(
          "SELECT secret_key FROM system_secrets WHERE secret_key = 'admin_pin' FOR UPDATE"
        );
        if (!gate) return { status: 503, error: 'Admin security lock is unavailable. No access changes were made.' };
      }

      // Read the target only after obtaining the serialization lock so decisions
      // below use the latest committed role/status, not a stale pre-transaction snapshot.
      const target = await tx.get<Record<string, unknown>>('SELECT * FROM users WHERE uid = ?', [uid]);
      if (!target) return { status: 404, error: 'User not found.' };

      const currentRole = String(target.role) as UserRole;
      if (currentRole === 'employee') {
        return { status: 400, error: 'Use Employee Management for all employee account changes.' };
      }
      const currentActive = Number(target.active ?? 1);
      const nextRole = body.role ?? currentRole;
      const nextActive = typeof body.active === 'boolean' ? (body.active ? 1 : 0) : currentActive;
      const nextBranch = body.branchId !== undefined ? body.branchId : String(target.branch_id || '');

      // UI restrictions are not a security boundary: enforce Admin safety on the API too.
      if (uid === req.user!.uid && (nextRole !== currentRole || nextActive !== currentActive)) {
        return { status: 403, error: 'For safety, you cannot change your own Admin role or account status.' };
      }

      // The same lock protects both promotion and removal, preventing concurrent
      // requests from passing the single-Admin checks against the same old state.
      if (nextRole === 'admin' && currentRole !== 'admin') {
        const existingAdmins = await tx.get<{ total: number | string }>(
          "SELECT COUNT(*) AS total FROM users WHERE role IN ('admin', 'super_admin') AND uid <> ?",
          [uid]
        );
        if (Number(existingAdmins?.total || 0) > 0) {
          return { status: 409, error: 'Only one Admin account is allowed. This user cannot be promoted to Admin.' };
        }
      }

      if (currentRole === 'admin' && currentActive === 1 && (nextRole !== 'admin' || nextActive !== 1)) {
        const activeAdmins = await tx.get<{ total: number | string }>(
          "SELECT COUNT(*) AS total FROM users WHERE role IN ('admin', 'super_admin') AND active = 1"
        );
        if (Number(activeAdmins?.total || 0) <= 1) {
          return { status: 409, error: 'The only active Admin account cannot be demoted or deactivated.' };
        }
      }

      const nextDisplayName = body.displayName !== undefined ? body.displayName.trim() : String(target.display_name || '');
      const nextPhone = body.phone !== undefined ? body.phone.trim() : String(target.phone || '');
      const accessChanged = nextRole !== currentRole || nextActive !== currentActive;

      await tx.run(
        accessChanged
          ? 'UPDATE users SET role = ?, active = ?, branch_id = ?, display_name = ?, phone = ?, session_version = session_version + 1 WHERE uid = ?'
          : 'UPDATE users SET role = ?, active = ?, branch_id = ?, display_name = ?, phone = ? WHERE uid = ?',
        [nextRole, nextActive, nextBranch, nextDisplayName, nextPhone, uid]
      );

      if (accessChanged) {
        const now = new Date().toISOString();
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [
            `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            req.user!.email,
            'admin',
            'user_access_changed',
            `Updated access for user ${uid}: role ${currentRole} → ${nextRole}; active ${currentActive} → ${nextActive}. Existing sessions revoked.`,
            now,
          ]
        );
      }
      return { status: 200, error: null };
      });
    } finally {
      releaseQueueSlot();
    }

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    const updated = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE uid = ?', [uid]);
    res.json({ user: updated ? mapDbUserToProfile(updated) : null });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update user.' });
  }
});

adminRouter.patch('/attendance/:attendanceId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { sessionDate?: string; mode?: 'online' | 'offline' | 'hybrid'; status?: 'present' | 'late' | 'absent' | 'excused'; teacherId?: string; notes?: string };
    const sessionDate = String(body.sessionDate || '');
    const parsedSessionDate = new Date(sessionDate + 'T00:00:00.000Z');
    const isValidCalendarDate = /^\d{4}-\d{2}-\d{2}$/.test(sessionDate)
      && !Number.isNaN(parsedSessionDate.getTime())
      && parsedSessionDate.toISOString().slice(0, 10) === sessionDate;
    if (!isValidCalendarDate || !['online', 'offline', 'hybrid'].includes(String(body.mode)) || !['present', 'late', 'absent', 'excused'].includes(String(body.status))) {
      res.status(400).json({ error: 'Valid session date, mode and attendance status are required.' });
      return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string; student_id: string | null; course_id: string | null; course_title: string; teacher_id: string | null; teacher_name: string | null; notes: string | null }>(
      'SELECT id, student_id, course_id, course_title, teacher_id, teacher_name, notes FROM attendance_records WHERE id = ?',
      [req.params.attendanceId]
    );
    if (!existing) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    const teacherId = typeof body.teacherId === 'string' ? body.teacherId.trim() : String(existing.teacher_id || '');
    if (teacherId.length > 96) { res.status(400).json({ error: 'Invalid teacher selection.' }); return; }
    const teacherChanged = teacherId !== String(existing.teacher_id || '');
    const teacher = teacherId && teacherChanged ? await db.get<{ uid: string; display_name: string; active: number }>("SELECT uid, display_name, active FROM users WHERE uid = ? AND role = 'teacher' LIMIT 1", [teacherId]) : undefined;
    if (teacherChanged && teacherId && (!teacher || Number(teacher.active) !== 1)) { res.status(400).json({ error: 'Select an active teacher.' }); return; }
    const teacherName = teacherChanged ? (teacher?.display_name || '') : String(existing.teacher_name || '');
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : String(existing.notes || '');
    const resolvedCourse = existing.course_id
      ? null
      : await db.get<{ id: string }>('SELECT id FROM courses WHERE title = ? ORDER BY created_at DESC LIMIT 1', [existing.course_title]);
    const courseKey = String(existing.course_id || resolvedCourse?.id || existing.course_title || '').trim();
    const studentId = String(existing.student_id || '').trim();
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      if (studentId && courseKey) {
        const conflict = await tx.get<{ record_id: string }>(
          'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ? AND record_id <> ? LIMIT 1',
          [studentId, courseKey, sessionDate, body.mode!, req.params.attendanceId]
        );
        if (conflict) throw new Error('ATTENDANCE_DEDUP_CONFLICT');
        await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
        try {
          await tx.run(
            'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
            [studentId, courseKey, sessionDate, body.mode!, req.params.attendanceId]
          );
        } catch {
          throw new Error('ATTENDANCE_DEDUP_CONFLICT');
        }
      } else {
        await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
      }
      await tx.run(
        'UPDATE attendance_records SET session_date = ?, mode = ?, status = ?, teacher_id = ?, teacher_name = ?, notes = ? WHERE id = ?',
        [sessionDate, body.mode, body.status, teacherId || null, teacherName, notes, req.params.attendanceId]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          req.user!.email,
          req.user!.role,
          'attendance_record_corrected',
          `Corrected attendance ${req.params.attendanceId}: ${sessionDate} / ${body.mode} / ${body.status}`,
          now,
        ]
      );
    });
    res.json({ id: req.params.attendanceId, sessionDate, mode: body.mode, status: body.status });
  } catch (err) {
    if (err instanceof Error && err.message === 'ATTENDANCE_DEDUP_CONFLICT') {
      res.status(409).json({ error: 'Another attendance record already exists for this student, course, date and mode. Choose a different session date or mode.' });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update attendance.' });
  }
});

adminRouter.patch('/payments/:paymentId/note', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const note = String((req.body as { note?: string }).note || '').trim();
    if (note.length > 1000) {
      res.status(400).json({ error: 'Payment note must be 1000 characters or fewer.' });
      return;
    }
    const db = getDb();
    const payment = await db.get<{ id: string; tx_id: string }>(
      'SELECT id, tx_id FROM payment_transactions WHERE id = ?',
      [req.params.paymentId]
    );
    if (!payment) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }
    await db.run('UPDATE payment_transactions SET verification_note = ? WHERE id = ?', [note, payment.id]);
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
        'payment_note_updated', `Updated admin note for payment ${payment.tx_id}`, now]
    );
    res.json({ id: payment.id, note });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update payment note.' });
  }
});

adminRouter.patch('/payments/:paymentId/verify', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const { paymentId } = req.params;
    const body = req.body as { status?: 'verified' | 'rejected'; note?: string };
    if (body.status !== 'verified' && body.status !== 'rejected') {
      res.status(400).json({ error: 'Status must be verified or rejected.' });
      return;
    }
    if (body.note !== undefined && typeof body.note !== 'string') {
      res.status(400).json({ error: 'Payment verification note must be text.' });
      return;
    }
    const note = body.note === undefined || body.note.trim() === ''
      ? (body.status === 'verified' ? 'Verified by admin' : 'Rejected by admin')
      : body.note.trim();
    if (note.length > 1000) {
      res.status(400).json({ error: 'Payment verification note must be 1000 characters or fewer.' });
      return;
    }

    const db = getDb();
    const txRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM payment_transactions WHERE id = ?',
      [paymentId]
    );
    if (!txRow) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }

    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      await tx.run(
        'UPDATE payment_transactions SET status = ?, verification_note = ?, verified_at = ? WHERE id = ?',
        [
          body.status!,
          note,
          now,
          paymentId,
        ]
      );

      if (body.status === 'verified') {
        const enr = await tx.get<{ id: string; status: string }>(
          'SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?',
          [String(txRow.user_id), String(txRow.course_id)]
        );
        if (enr) {
          if (enr.status !== 'active' && enr.status !== 'completed') {
            await tx.run("UPDATE enrollments SET status = 'active' WHERE id = ?", [enr.id]);
            await tx.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [
              String(txRow.course_id),
            ]);
          }
        } else {
          await tx.run(
            `INSERT INTO enrollments (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
             VALUES (?, ?, ?, ?, '[]', '{}', 0, ?, ?, ?, ?, 'active')`,
            [
              `enr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              String(txRow.user_id),
              String(txRow.course_id),
              now,
              String(txRow.gateway),
              String(txRow.tx_id),
              Number(txRow.amount_bdt),
              String(txRow.coupon_code || ''),
            ]
          );
          await tx.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [
            String(txRow.course_id),
          ]);
        }
      } else if (body.status === 'rejected') {
        // Make the enrollment transition itself the idempotency guard. This remains safe
        // when two Admin requests reject the same verified payment concurrently.
        const suspendedEnrollment = await tx.run(
          "UPDATE enrollments SET status = 'suspended' WHERE user_id = ? AND course_id = ? AND transaction_id = ? AND status IN ('active', 'completed')",
          [String(txRow.user_id), String(txRow.course_id), String(txRow.tx_id)]
        );
        if (suspendedEnrollment.changes > 0) {
          await tx.run(
            'UPDATE courses SET enrolled_count = CASE WHEN enrolled_count > 0 THEN enrolled_count - 1 ELSE 0 END WHERE id = ?',
            [String(txRow.course_id)]
          );
        }
        // Return the reserved physical unit exactly once when a Store payment is rejected.
        if (String(txRow.status) === 'pending') {
          const reservation = await tx.get<{ id: string }>(
            "SELECT id FROM inventory_movements WHERE reference_id = ? AND movement_type = 'sale_out'",
            [paymentId]
          );
          if (reservation) {
            await tx.run('UPDATE courses SET stock_quantity = COALESCE(stock_quantity, 0) + 1 WHERE id = ?', [String(txRow.course_id)]);
            await tx.run("UPDATE inventory_movements SET movement_type = 'sale_return', note = 'Returned after payment rejection' WHERE id = ?", [reservation.id]);
          }
        }
      }

      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          req.user!.email,
          req.user!.role,
          `payment_${body.status}`,
          `Payment ${String(txRow.tx_id)} (${String(txRow.student_name)}, ৳${txRow.amount_bdt}) marked ${body.status}`,
          now,
        ]
      );
    });

    res.json({ id: paymentId, status: body.status, verifiedAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update payment status.' });
  }
});


function mapPaymentRefund(row: Record<string, unknown>) {
  return {
    id: String(row.id), paymentId: String(row.payment_id), txId: String(row.tx_id),
    userId: String(row.user_id), amountBdt: Number(row.amount_bdt || 0),
    reason: String(row.reason || ''), status: String(row.status),
    requestedBy: String(row.requested_by || ''), reviewedBy: String(row.reviewed_by || ''),
    reviewNote: String(row.review_note || ''), requestedAt: String(row.requested_at || ''),
    reviewedAt: String(row.reviewed_at || ''), paidAt: String(row.paid_at || ''),
  };
}

adminRouter.get('/refunds', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    const status = String(req.query.status || 'all');
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ error: 'Refund page must be positive and page size must be between 1 and 100.' });
      return;
    }
    if (!['all', 'requested', 'approved', 'rejected', 'paid'].includes(status)) {
      res.status(400).json({ error: 'Invalid refund status filter.' });
      return;
    }
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (status !== 'all') { clauses.push('status = ?'); params.push(status); }
    const search = String(req.query.search || '').trim().slice(0, 120);
    if (search) {
      const pattern = `%${search}%`;
      clauses.push('(tx_id LIKE ? OR user_id LIKE ? OR reason LIKE ? OR requested_by LIKE ?)');
      params.push(pattern, pattern, pattern, pattern);
    }
    const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(`SELECT * FROM payment_refunds${where} ORDER BY requested_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]),
      db.get<{ total: number | string }>(`SELECT COUNT(*) AS total FROM payment_refunds${where}`, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ refunds: rows.map(mapPaymentRefund), page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load refund ledger.' });
  }
});

adminRouter.post('/payments/:paymentId/refunds', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const amount = Number((req.body as { amountBdt?: unknown }).amountBdt);
    const reason = String((req.body as { reason?: unknown }).reason || '').trim();
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      res.status(400).json({ error: 'Refund amount must be a positive whole BDT amount.' });
      return;
    }
    if (!reason || reason.length > 1000) {
      res.status(400).json({ error: 'Refund reason is required and must be 1000 characters or fewer.' });
      return;
    }
    const db = getDb();
    const id = `refund-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const created = await db.transaction(async (tx) => {
      // Serialize requests for the same payment on MySQL before checking its remaining refundable balance.
      if (tx.client === 'mysql') await tx.get('SELECT id FROM payment_transactions WHERE id = ? FOR UPDATE', [req.params.paymentId]);
      const result = await tx.run(
        `INSERT INTO payment_refunds (id, payment_id, tx_id, user_id, amount_bdt, reason, status, requested_by, reviewed_by, review_note, requested_at, reviewed_at, paid_at)
         SELECT ?, p.id, p.tx_id, p.user_id, ?, ?, 'requested', ?, '', '', ?, '', ''
         FROM payment_transactions p
         WHERE p.id = ? AND p.status = 'verified'
           AND ? <= p.amount_bdt - COALESCE((SELECT SUM(r.amount_bdt) FROM payment_refunds r WHERE r.payment_id = p.id AND r.status IN ('requested', 'approved', 'paid')), 0)`,
        [id, amount, reason, req.user!.email, now, req.params.paymentId, amount]
      );
      if (result.changes === 1) {
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role, 'refund_requested', `Refund requested for payment ${req.params.paymentId}: ৳${amount}`, now]
        );
      }
      return result;
    });
    if (created.changes === 0) {
      const payment = await db.get<{ id: string; status: string; amount_bdt: number }>('SELECT id, status, amount_bdt FROM payment_transactions WHERE id = ?', [req.params.paymentId]);
      if (!payment) { res.status(404).json({ error: 'Payment transaction not found.' }); return; }
      if (payment.status !== 'verified') { res.status(409).json({ error: 'Only verified payments can have refund requests.' }); return; }
      res.status(409).json({ error: 'Refund amount exceeds the remaining refundable balance.' });
      return;
    }
    const refund = await db.get<Record<string, unknown>>('SELECT * FROM payment_refunds WHERE id = ?', [id]);
    res.status(201).json({ refund: mapPaymentRefund(refund || {}) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create refund request.' });
  }
});

adminRouter.patch('/refunds/:refundId/status', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { status?: unknown; note?: unknown };
    if (!['approved', 'rejected', 'paid'].includes(String(body.status))) {
      res.status(400).json({ error: 'Refund status must be approved, rejected or paid.' });
      return;
    }
    if (body.note !== undefined && typeof body.note !== 'string') {
      res.status(400).json({ error: 'Refund review note must be text.' });
      return;
    }
    const status = String(body.status);
    const note = String(body.note || '').trim();
    if (note.length > 1000) { res.status(400).json({ error: 'Refund review note must be 1000 characters or fewer.' }); return; }
    const db = getDb();
    const now = new Date().toISOString();
    const updated = await db.transaction(async (tx) => {
      const refund = await tx.get<Record<string, unknown>>('SELECT * FROM payment_refunds WHERE id = ?', [req.params.refundId]);
      if (!refund) return { kind: 'missing' as const };
      const current = String(refund.status);
      const allowed = (current === 'requested' && (status === 'approved' || status === 'rejected')) ||
        (current === 'approved' && status === 'paid');
      if (!allowed) return { kind: 'conflict' as const, current };
      const result = await tx.run(
        `UPDATE payment_refunds SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ?, paid_at = ?
         WHERE id = ? AND status = ?`,
        [status, req.user!.email, note, now, status === 'paid' ? now : '', req.params.refundId, current]
      );
      if (result.changes !== 1) return { kind: 'conflict' as const, current };
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
          `refund_${status}`, `Refund ${req.params.refundId} marked ${status}${note ? `: ${note}` : ''}`, now]
      );
      const row = await tx.get<Record<string, unknown>>('SELECT * FROM payment_refunds WHERE id = ?', [req.params.refundId]);
      return { kind: 'updated' as const, refund: mapPaymentRefund(row || {}) };
    });
    if (updated.kind === 'missing') { res.status(404).json({ error: 'Refund request not found.' }); return; }
    if (updated.kind === 'conflict') { res.status(409).json({ error: `Refund cannot move from ${updated.current} to ${status}.` }); return; }
    res.json({ refund: updated.refund });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update refund status.' });
  }
});

adminRouter.get('/trial-bookings', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const query = req.query as Record<string, unknown>;
    const status = String(query.status || 'all');
    if (!['all', 'pending', 'contacted', 'scheduled', 'completed', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid trial booking status filter.' });
      return;
    }
    const search = String(query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (status !== 'all') { clauses.push('status = ?'); params.push(status); }
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(student_name) LIKE LOWER(?) OR phone LIKE ? OR LOWER(track) LIKE LOWER(?) OR LOWER(branch) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM trial_bookings' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM trial_bookings' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      bookings: rows.map((row) => ({
        id: String(row.id), studentName: String(row.student_name || ''), phone: String(row.phone || ''),
        track: String(row.track || ''), branch: String(row.branch || ''), status: String(row.status || 'pending'),
        adminNote: String(row.admin_note || ''), createdAt: String(row.created_at || ''), updatedAt: String(row.updated_at || ''),
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load trial bookings.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.patch('/trial-bookings/:bookingId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { status?: string; adminNote?: string };
    const status = String(body.status || '');
    const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim() : '';
    if (!['pending', 'contacted', 'scheduled', 'completed', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Choose a valid trial booking status.' });
      return;
    }
    if (adminNote.length > 1000) {
      res.status(400).json({ error: 'Admin note must be 1000 characters or fewer.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const changed = await db.transaction(async (tx) => {
      const result = await tx.run(
        'UPDATE trial_bookings SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?',
        [status, adminNote, now, req.params.bookingId]
      );
      if (result.changes !== 1) return false;
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'admin', 'trial_booking_updated',
          `Updated free trial booking ${req.params.bookingId}: status ${status}.`, now]
      );
      return true;
    });
    if (!changed) { res.status(404).json({ error: 'Trial booking not found.' }); return; }
    const row = await db.get<Record<string, unknown>>('SELECT * FROM trial_bookings WHERE id = ?', [req.params.bookingId]);
    res.json({ booking: row ? {
      id: String(row.id), studentName: String(row.student_name || ''), phone: String(row.phone || ''),
      track: String(row.track || ''), branch: String(row.branch || ''), status: String(row.status || 'pending'),
      adminNote: String(row.admin_note || ''), createdAt: String(row.created_at || ''), updatedAt: String(row.updated_at || ''),
    } : null });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update trial booking.' });
  }
});

adminRouter.get('/coupons', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const query = req.query as Record<string, unknown>;
    const clauses: string[] = []; const params: Array<string | number> = [];
    const status = String(query.status || 'all');
    if (!['all', 'active', 'inactive'].includes(status)) { res.status(400).json({ error: 'Coupon status must be all, active or inactive.' }); return; }
    if (status === 'active') clauses.push('active = 1');
    if (status === 'inactive') clauses.push('active = 0');
    const search = String(query.search || '').trim().slice(0, 120);
    if (search) { clauses.push('LOWER(code) LIKE LOWER(?)'); params.push('%' + search + '%'); }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''; const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>('SELECT * FROM coupons' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?', [...params, paging.limit, paging.offset]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM coupons' + where, params),
    ]);
    const total = Number(count?.total || 0); res.setHeader('Cache-Control', 'no-store');
    res.json({ coupons: rows.map((c) => ({ id: String(c.id), code: String(c.code), discountPercent: Number(c.discount_percent), active: Number(c.active) === 1, expiresAt: String(c.expires_at || '') })), page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) });
  } catch (err) { const message = err instanceof Error ? err.message : 'Unable to load coupon directory.'; res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message }); }
});
adminRouter.post('/coupons', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { code?: string; discountPercent?: number; expiresAt?: string; active?: boolean };
    const code = (body.code || '').trim().toUpperCase();
    const discount = Math.min(100, Math.max(1, Math.round(Number(body.discountPercent ?? 0))));
    if (code.length < 3) {
      res.status(400).json({ error: 'Coupon code must be at least 3 characters.' });
      return;
    }
    const db = getDb();
    const id = `cpn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();
    let couponId = id;
    let action = 'coupon_created';
    let created = true;
    await db.transaction(async (tx) => {
      const existing = await tx.get<{ id: string }>('SELECT id FROM coupons WHERE UPPER(code) = ?', [code]);
      if (existing) {
        couponId = existing.id;
        created = false;
        action = 'coupon_updated';
        await tx.run('UPDATE coupons SET discount_percent = ?, active = ?, expires_at = ? WHERE id = ?', [
          discount,
          body.active === false ? 0 : 1,
          (body.expiresAt || '').trim(),
          existing.id,
        ]);
      } else {
        await tx.run(
          'INSERT INTO coupons (id, code, discount_percent, active, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [id, code, discount, body.active === false ? 0 : 1, (body.expiresAt || '').trim(), now]
        );
      }
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
          action, `Coupon ${code} ${action === 'coupon_created' ? 'created' : 'updated'} (discount ${discount}%, active ${body.active === false ? 'no' : 'yes'})`, now]
      );
    });
    res.status(created ? 201 : 200).json({ id: couponId, code, discountPercent: discount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save coupon.' });
  }
});

adminRouter.delete('/coupons/:couponId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const deleted = await db.transaction(async (tx) => {
      const coupon = await tx.get<{ id: string; code: string }>('SELECT id, code FROM coupons WHERE id = ?', [req.params.couponId]);
      if (!coupon) return false;
      await tx.run('DELETE FROM coupons WHERE id = ?', [req.params.couponId]);
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
          'coupon_deleted', `Coupon ${coupon.code} deleted`, now]
      );
      return true;
    });
    if (!deleted) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ deleted: req.params.couponId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete coupon.' });
  }
});

adminRouter.post('/courses', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      id?: string;
      title?: string;
      titleBn?: string;
      subtitle?: string;
      subtitleBn?: string;
      description?: string;
      learningOutcomes?: string[];
      requirements?: string[];
      targetAudience?: string[];
      seoTitle?: string;
      seoDescription?: string;
      category?: string;
      level?: string;
      instructorName?: string;
      priceBdt?: number;
      originalPriceBdt?: number;
      stockQuantity?: number | null;
      lowStockThreshold?: number;
      durationLabel?: string;
      thumbnailUrl?: string;
      published?: boolean;
      trashed?: boolean;
    };

    const slugId = (
      body.id ||
      (body.title || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    ).slice(0, 80);

    const errMsg = validateCourseDraft({
      id: slugId,
      title: body.title || '',
      subtitle: body.subtitle || '',
      instructorName: body.instructorName || 'Alomgir Hossain',
      priceBdt: Number(body.priceBdt ?? 0),
    });
    if (errMsg) {
      res.status(400).json({ error: errMsg });
      return;
    }

    const db = getDb();
    const existing = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ?', [slugId]);
    const now = new Date().toISOString();

    if (existing) {
      await db.run(
        `UPDATE courses SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, description = ?, learning_outcomes_json = ?, requirements_json = ?, target_audience_json = ?, seo_title = ?, seo_description = ?, category = ?, level = ?, instructor_name = ?, price_bdt = ?, original_price_bdt = ?, low_stock_threshold = ?, duration_label = ?, thumbnail_url = ?, published = ?, trashed = ?, updated_at = ? WHERE id = ?`,
        [
          body.title!.trim(),
          (body.titleBn || '').trim(),
          body.subtitle!.trim(),
          (body.subtitleBn || '').trim(),
          (body.description || '').trim(),
          JSON.stringify(Array.isArray(body.learningOutcomes) ? body.learningOutcomes.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          JSON.stringify(Array.isArray(body.requirements) ? body.requirements.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          JSON.stringify(Array.isArray(body.targetAudience) ? body.targetAudience.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          (body.seoTitle || '').trim().slice(0, 255),
          (body.seoDescription || '').trim().slice(0, 320),
          (body.category || 'IELTS').trim(),
          (body.level || 'Intermediate').trim(),
          (body.instructorName || 'Alomgir Hossain').trim(),
          Math.max(0, Math.round(Number(body.priceBdt ?? 0))),
          Math.max(0, Math.round(Number(body.originalPriceBdt ?? 0))),
          Math.max(0, Math.floor(Number(body.lowStockThreshold ?? 5))),
          (body.durationLabel || '12 Weeks').trim(),
          (body.thumbnailUrl || '').trim(),
          body.published === false ? 0 : 1,
          body.trashed ? 1 : 0,
          now,
          slugId,
        ]
      );
    } else {
      await db.run(
        `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, description, learning_outcomes_json, requirements_json, target_audience_json, seo_title, seo_description, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, stock_quantity, low_stock_threshold, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, 4.9, 0, 0, ?, 0, '[]', ?, ?)`,
        [
          slugId,
          body.title!.trim(),
          (body.titleBn || '').trim(),
          body.subtitle!.trim(),
          (body.subtitleBn || '').trim(),
          (body.description || '').trim(),
          JSON.stringify(Array.isArray(body.learningOutcomes) ? body.learningOutcomes.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          JSON.stringify(Array.isArray(body.requirements) ? body.requirements.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          JSON.stringify(Array.isArray(body.targetAudience) ? body.targetAudience.map((item) => String(item).trim()).filter(Boolean).slice(0, 30) : []),
          (body.seoTitle || '').trim().slice(0, 255),
          (body.seoDescription || '').trim().slice(0, 320),
          (body.category || 'IELTS').trim(),
          (body.level || 'Intermediate').trim(),
          (body.instructorName || 'Alomgir Hossain').trim(),
          Math.max(0, Math.round(Number(body.priceBdt ?? 0))),
          Math.max(0, Math.round(Number(body.originalPriceBdt ?? 0))),
          isStoreProductCategory(String(body.category || '')) && body.stockQuantity !== undefined ? Math.max(0, Math.floor(Number(body.stockQuantity))) : null,
          Math.max(0, Math.floor(Number(body.lowStockThreshold ?? 5))),
          (body.durationLabel || '12 Weeks').trim(),
          (body.thumbnailUrl || '').trim(),
          body.published === false ? 0 : 1,
          now,
          now,
        ]
      );
      if (isStoreProductCategory(String(body.category || '')) && Number(body.stockQuantity ?? 0) > 0) {
        await db.run(
          'INSERT INTO inventory_movements (id, course_id, movement_type, quantity, stock_before, stock_after, reference_id, note, actor_email, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)',
          [`inv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, slugId, 'opening_stock', Math.floor(Number(body.stockQuantity)), Math.floor(Number(body.stockQuantity)), '', 'Opening stock entered while creating product', req.user!.email, now]
        );
      }
    }

    const saved = await db.get<Record<string, unknown>>('SELECT * FROM courses WHERE id = ?', [slugId]);
    res.status(existing ? 200 : 201).json({ course: saved ? mapCourseRow(saved) : null });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save course.' });
  }
});

adminRouter.get('/courses/:courseId/inventory', requireAdminPin, async (req, res) => {
  try {
    const db = getDb();
    const course = await db.get<{ id: string; category: string; stock_quantity: number | null; low_stock_threshold: number }>(
      'SELECT id, category, stock_quantity, low_stock_threshold FROM courses WHERE id = ?',
      [req.params.courseId]
    );
    if (!course || !isStoreProductCategory(course.category)) {
      res.status(404).json({ error: 'Store product not found.' });
      return;
    }
    const movements = await db.all<Record<string, unknown>>(
      'SELECT id, movement_type, quantity, stock_before, stock_after, reference_id, note, actor_email, created_at FROM inventory_movements WHERE course_id = ? ORDER BY created_at DESC LIMIT 100',
      [course.id]
    );
    res.json({
      courseId: course.id,
      stockQuantity: course.stock_quantity === null ? null : Number(course.stock_quantity),
      lowStockThreshold: Number(course.low_stock_threshold || 5),
      movements: movements.map((item) => ({
        id: String(item.id), action: String(item.movement_type), quantity: Number(item.quantity),
        before: Number(item.stock_before), after: Number(item.stock_after),
        referenceId: String(item.reference_id || ''), note: String(item.note || ''),
        actorEmail: String(item.actor_email), createdAt: String(item.created_at),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load inventory history.' });
  }
});

adminRouter.patch('/courses/:courseId/inventory', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { lowStockThreshold?: number };
    const threshold = Number(body.lowStockThreshold);
    if (!Number.isSafeInteger(threshold) || threshold < 0 || threshold > 100000) {
      res.status(400).json({ error: 'Low-stock threshold must be a whole number from 0 to 100000.' });
      return;
    }
    const db = getDb();
    const course = await db.get<{ id: string; category: string }>('SELECT id, category FROM courses WHERE id = ?', [req.params.courseId]);
    if (!course || !isStoreProductCategory(course.category)) {
      res.status(404).json({ error: 'Store product not found.' });
      return;
    }
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      await tx.run('UPDATE courses SET low_stock_threshold = ?, updated_at = ? WHERE id = ?', [threshold, now, course.id]);
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role, 'store_low_stock_threshold_updated', `${course.id}: low-stock threshold set to ${threshold}`, now]
      );
    });
    res.json({ courseId: course.id, lowStockThreshold: threshold });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update low-stock threshold.' });
  }
});

adminRouter.post('/courses/:courseId/inventory', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { action?: 'stock_in' | 'stock_out' | 'set'; quantity?: number; note?: string };
    const action = body.action;
    const quantity = Math.floor(Number(body.quantity));
    if (!['stock_in', 'stock_out', 'set'].includes(String(action)) || !Number.isSafeInteger(quantity) || quantity < 0 || (action !== 'set' && quantity < 1)) {
      res.status(400).json({ error: 'Choose Stock In, Stock Out or Set Opening Stock and enter a valid quantity.' });
      return;
    }
    const db = getDb();
    const course = await db.get<{ id: string; category: string; stock_quantity: number | null; low_stock_threshold: number }>(
      'SELECT id, category, stock_quantity, low_stock_threshold FROM courses WHERE id = ?',
      [req.params.courseId]
    );
    if (!course || !isStoreProductCategory(course.category)) {
      res.status(404).json({ error: 'Store product not found.' });
      return;
    }
    const now = new Date().toISOString();
    let nextStock = 0;
    await db.transaction(async (tx) => {
      const current = await tx.get<{ stock_quantity: number | null }>('SELECT stock_quantity FROM courses WHERE id = ?', [course.id]);
      const beforeValue = current?.stock_quantity === null || current?.stock_quantity === undefined ? null : Number(current.stock_quantity);
      if (action === 'set') {
        if (beforeValue !== null) throw new Error('Opening stock is already set. Use Stock In or Stock Out to adjust it.');
        const changed = await tx.run('UPDATE courses SET stock_quantity = ?, updated_at = ? WHERE id = ? AND stock_quantity IS NULL', [quantity, now, course.id]);
        if (changed.changes !== 1) throw new Error('Stock changed concurrently. Refresh and try again.');
        nextStock = quantity;
      } else if (action === 'stock_in') {
        if (beforeValue === null) throw new Error('Set the verified opening stock before recording additional stock.');
        const before = beforeValue;
        await tx.run('UPDATE courses SET stock_quantity = COALESCE(stock_quantity, 0) + ?, updated_at = ? WHERE id = ?', [quantity, now, course.id]);
        const updated = await tx.get<{ stock_quantity: number }>('SELECT stock_quantity FROM courses WHERE id = ?', [course.id]);
        nextStock = Number(updated?.stock_quantity ?? before + quantity);
      } else {
        const changed = await tx.run('UPDATE courses SET stock_quantity = stock_quantity - ?, updated_at = ? WHERE id = ? AND stock_quantity >= ?', [quantity, now, course.id, quantity]);
        if (changed.changes !== 1) throw new Error('Stock Out quantity cannot exceed available stock.');
        const updated = await tx.get<{ stock_quantity: number }>('SELECT stock_quantity FROM courses WHERE id = ?', [course.id]);
        nextStock = Number(updated?.stock_quantity ?? 0);
      }
      const before = action === 'stock_in' ? nextStock - quantity : action === 'stock_out' ? nextStock + quantity : 0;
      await tx.run(
        'INSERT INTO inventory_movements (id, course_id, movement_type, quantity, stock_before, stock_after, reference_id, note, actor_email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [`inv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, course.id, action, quantity, before, nextStock, '', String(body.note || '').trim().slice(0, 500), req.user!.email, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role, 'store_inventory_updated', `${course.id}: ${action} ${quantity}; stock ${before} → ${nextStock}`, now]
      );
    });
    res.json({ courseId: course.id, stockQuantity: nextStock, lowStock: nextStock <= Number(course.low_stock_threshold || 5) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update stock.' });
  }
});

adminRouter.delete('/courses/:courseId', requireAdminPin, async (req, res) => {
  try {
    const permanent = req.query.permanent === 'true';
    const courseId = req.params.courseId;
    const db = getDb();
    if (permanent) {
      const [payments, certificates, attendance, batches, inventoryMovements] = await Promise.all([
        db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM payment_transactions WHERE course_id = ?', [courseId]),
        db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM certificates WHERE course_id = ?', [courseId]),
        db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM attendance_records WHERE course_id = ?', [courseId]),
        db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM course_batches WHERE course_id = ?', [courseId]),
        db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM inventory_movements WHERE course_id = ?', [courseId]),
      ]);
      const references = {
        payments: Number(payments?.total || 0),
        certificates: Number(certificates?.total || 0),
        attendance: Number(attendance?.total || 0),
        batches: Number(batches?.total || 0),
        inventoryMovements: Number(inventoryMovements?.total || 0),
      };
      if (Object.values(references).some((count) => count > 0)) {
        res.status(409).json({
          error: 'This course has financial or historical records. Archive it instead of permanently deleting it.',
          references,
        });
        return;
      }
      await db.transaction(async (tx) => {
        await tx.run(
          'DELETE FROM exam_attempts WHERE exam_id IN (SELECT id FROM exams WHERE course_id = ?)',
          [courseId]
        );
        await tx.run(
          'DELETE FROM exam_questions WHERE exam_id IN (SELECT id FROM exams WHERE course_id = ?)',
          [courseId]
        );
        await tx.run('DELETE FROM exams WHERE course_id = ?', [courseId]);
        await tx.run(
          'DELETE FROM assignment_submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE course_id = ?)',
          [courseId]
        );
        await tx.run('DELETE FROM assignments WHERE course_id = ?', [courseId]);
        await tx.run('DELETE FROM lessons WHERE course_id = ?', [courseId]);
        await tx.run('DELETE FROM enrollments WHERE course_id = ?', [courseId]);
        await tx.run('DELETE FROM courses WHERE id = ?', [courseId]);
      });
    } else {
      await db.run('UPDATE courses SET trashed = 1, published = 0 WHERE id = ?', [courseId]);
    }
    res.json({ id: courseId, permanent });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete course.' });
  }
});

adminRouter.get('/guardian-reports', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const params: Array<string | number> = [];
    let where = '';
    if (search) {
      const pattern = `%${search}%`;
      where = ' WHERE (LOWER(guardian_reports.guardian_email) LIKE LOWER(?) OR LOWER(guardian_reports.student_name) LIKE LOWER(?) OR LOWER(guardian_reports.report_period) LIKE LOWER(?) OR LOWER(guardian_reports.branch_name) LIKE LOWER(?))';
      params.push(pattern, pattern, pattern, pattern);
    }
    const db = getDb();
    const from = ' FROM guardian_reports';
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT *${from}${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>(`SELECT COUNT(*) AS total${from}${where}`, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      guardianReports: rows.map((g) => ({
        id: String(g.id), guardianId: String(g.guardian_id || ''),
        guardianEmail: String(g.guardian_email), studentId: String(g.student_id || ''),
        studentEmail: String(g.student_email || ''), studentName: String(g.student_name),
        branchName: String(g.branch_name || ''), reportPeriod: String(g.report_period),
        attendancePercent: Number(g.attendance_percent ?? 0), examAverage: Number(g.exam_average ?? 0),
        summaryNote: String(g.summary_note || ''), createdBy: String(g.created_by || ''),
        createdAt: String(g.created_at),
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load guardian reports.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.post('/guardian-reports', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      guardianEmail?: string;
      studentEmail?: string;
      reportPeriod?: string;
      summaryNote?: string;
    };
    const guardianEmail = (body.guardianEmail || '').trim().toLowerCase();
    const studentEmail = (body.studentEmail || '').trim().toLowerCase();
    if (!guardianEmail || !studentEmail) {
      res.status(400).json({ error: 'A registered guardian email and student email are required.' });
      return;
    }
    const db = getDb();
    const guardian = await db.get<{ uid: string; email: string }>(
      "SELECT uid, email FROM users WHERE LOWER(email) = ? AND role = 'guardian' AND active = 1 LIMIT 1",
      [guardianEmail]
    );
    if (!guardian) {
      res.status(404).json({ error: 'No active registered guardian account was found for that email.' });
      return;
    }
    const student = await db.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
      "SELECT uid, email, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND active = 1 LIMIT 1",
      [studentEmail]
    );
    if (!student) {
      res.status(404).json({ error: 'No active registered student account was found for that email.' });
      return;
    }
    const branch = student.branch_id
      ? await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [student.branch_id])
      : undefined;
    const id = `gr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)',
      [
        id,
        guardian.uid,
        guardian.email,
        student.uid,
        student.display_name,
        branch?.name_en || 'Unassigned',
        (body.reportPeriod || 'Live Student Progress').trim(),
        (body.summaryNote || '').trim(),
        req.user!.email,
        now,
      ]
    );
    res.status(201).json({ id, guardianId: guardian.uid, studentId: student.uid });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add guardian report.' });
  }
});

adminRouter.put('/guardian-reports/:reportId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      guardianEmail?: string;
      studentEmail?: string;
      reportPeriod?: string;
      summaryNote?: string;
    };
    const guardianEmail = (body.guardianEmail || '').trim().toLowerCase();
    const studentEmail = (body.studentEmail || '').trim().toLowerCase();
    if (!guardianEmail || !studentEmail) {
      res.status(400).json({ error: 'A registered guardian email and student email are required.' });
      return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string }>(
      'SELECT id FROM guardian_reports WHERE id = ?',
      [req.params.reportId]
    );
    if (!existing) {
      res.status(404).json({ error: 'Guardian report not found.' });
      return;
    }
    const guardian = await db.get<{ uid: string; email: string }>(
      "SELECT uid, email FROM users WHERE LOWER(email) = ? AND role = 'guardian' AND active = 1 LIMIT 1",
      [guardianEmail]
    );
    if (!guardian) {
      res.status(404).json({ error: 'No active registered guardian account was found for that email.' });
      return;
    }
    const student = await db.get<{ uid: string; display_name: string; branch_id: string }>(
      "SELECT uid, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND active = 1 LIMIT 1",
      [studentEmail]
    );
    if (!student) {
      res.status(404).json({ error: 'No active registered student account was found for that email.' });
      return;
    }
    const branch = student.branch_id
      ? await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [student.branch_id])
      : undefined;
    await db.run(
      'UPDATE guardian_reports SET guardian_id = ?, guardian_email = ?, student_id = ?, student_name = ?, branch_name = ?, report_period = ?, summary_note = ? WHERE id = ?',
      [
        guardian.uid,
        guardian.email,
        student.uid,
        student.display_name,
        branch?.name_en || 'Unassigned',
        (body.reportPeriod || 'Live Student Progress').trim(),
        (body.summaryNote || '').trim(),
        req.params.reportId,
      ]
    );
    res.json({ id: req.params.reportId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update guardian report.' });
  }
});

adminRouter.delete('/guardian-reports/:reportId', requireAdminPin, async (req, res) => {
  try {
    const result = await getDb().run('DELETE FROM guardian_reports WHERE id = ?', [req.params.reportId]);
    res.json({ deleted: req.params.reportId, changes: result.changes });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete guardian report.' });
  }
});

adminRouter.post('/batches', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { courseId?: string; name?: string; startsAt?: string; endsAt?: string };
    const courseId = String(body.courseId || '').trim();
    const name = String(body.name || '').trim();
    if (!courseId || name.length < 2) {
      res.status(400).json({ error: 'A course and batch name are required.' });
      return;
    }
    const db = getDb();
    const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
    if (!course) { res.status(404).json({ error: 'Course not found.' }); return; }
    const id = `batch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [id, courseId, name, String(body.startsAt || ''), String(body.endsAt || ''), createdAt]
    );
    res.status(201).json({ batch: { id, courseId, name, startsAt: body.startsAt || '', endsAt: body.endsAt || '', active: true, createdAt } });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create course batch.' });
  }
});

adminRouter.patch('/batches/:batchId', requireAdminPin, async (req, res) => {
  try {
    const body = req.body as { name?: string; active?: boolean; startsAt?: string; endsAt?: string };
    const db = getDb();
    const current = await db.get<Record<string, unknown>>('SELECT * FROM course_batches WHERE id = ?', [req.params.batchId]);
    if (!current) { res.status(404).json({ error: 'Batch not found.' }); return; }
    const name = body.name === undefined ? String(current.name) : body.name.trim();
    if (name.length < 2) { res.status(400).json({ error: 'Batch name must contain at least 2 characters.' }); return; }
    await db.run(
      'UPDATE course_batches SET name = ?, active = ?, starts_at = ?, ends_at = ? WHERE id = ?',
      [name, body.active === undefined ? Number(current.active ?? 1) : body.active ? 1 : 0,
       body.startsAt ?? String(current.starts_at || ''), body.endsAt ?? String(current.ends_at || ''), req.params.batchId]
    );
    res.json({ id: req.params.batchId, name, active: body.active ?? Number(current.active ?? 1) === 1 });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update batch.' });
  }
});

adminRouter.delete('/batches/:batchId', requireAdminPin, async (req, res) => {
  try {
    const db = getDb();
    const batchId = req.params.batchId;
    const batch = await db.get<{ id: string }>('SELECT id FROM course_batches WHERE id = ?', [batchId]);
    if (!batch) { res.status(404).json({ error: 'Batch not found.' }); return; }

    const [enrollments, lessons, liveClasses] = await Promise.all([
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM enrollments WHERE batch_id = ?', [batchId]),
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM lessons WHERE batch_id = ?', [batchId]),
      db.get<{ total: number }>('SELECT COUNT(*) AS total FROM live_classes WHERE batch_id = ?', [batchId]),
    ]);
    const references = Number(enrollments?.total || 0) + Number(lessons?.total || 0) + Number(liveClasses?.total || 0);
    if (references > 0) {
      res.status(409).json({
        error: 'This batch is linked to enrollments, lessons or scheduled live classes. Reassign those records before deleting the batch.',
        references: {
          enrollments: Number(enrollments?.total || 0),
          lessons: Number(lessons?.total || 0),
          liveClasses: Number(liveClasses?.total || 0),
        },
      });
      return;
    }

    const deleted = await db.run('DELETE FROM course_batches WHERE id = ?', [batchId]);
    if (deleted.changes !== 1) { res.status(404).json({ error: 'Batch not found.' }); return; }
    res.json({ deleted: batchId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete course batch.' });
  }
});

adminRouter.get('/enrollments', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const clauses: string[] = [];
    const params: string[] = [];
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(e.user_id) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR LOWER(u.display_name) LIKE LOWER(?) OR LOWER(c.title) LIKE LOWER(?) OR LOWER(e.status) LIKE LOWER(?) OR LOWER(e.transaction_id) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const from = ' FROM enrollments e LEFT JOIN users u ON u.uid = e.user_id LEFT JOIN courses c ON c.id = e.course_id LEFT JOIN course_batches cb ON cb.id = e.batch_id';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT e.*, cb.name AS batch_name, u.display_name AS student_name, u.email AS student_email' + from + where + ' ORDER BY e.enrolled_at DESC, e.id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total' + from + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      enrollments: rows.map(mapEnrollmentRow),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load enrollments.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.post('/enrollments/grant', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { userIdOrEmail?: string; courseId?: string };
    const needle = (body.userIdOrEmail || '').trim();
    const courseId = (body.courseId || '').trim();
    if (!needle || !courseId) {
      res.status(400).json({ error: 'userIdOrEmail and courseId are required.' });
      return;
    }
    const db = getDb();
    const targetUser = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE uid = ? OR LOWER(email) = ?',
      [needle, needle.toLowerCase()]
    );
    if (!targetUser) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    const course = await db.get<{ id: string; title: string }>(
      'SELECT id, title FROM courses WHERE id = ?',
      [courseId]
    );
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const uid = String(targetUser.uid);
    const existing = await db.get<{ id: string; status: string }>(
      'SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?',
      [uid, courseId]
    );
    const now = new Date().toISOString();
    let enrollmentId = existing?.id || `enr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    if (existing) {
      await db.run("UPDATE enrollments SET status = 'active' WHERE id = ?", [existing.id]);
    } else {
      await db.run(
        `INSERT INTO enrollments (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
         VALUES (?, ?, ?, ?, '[]', '{}', 0, 'admin_grant', ?, 0, '', 'active')`,
        [enrollmentId, uid, courseId, now, `GRANT-${Date.now().toString().slice(-6)}`]
      );
      await db.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [courseId]);
    }

    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        req.user!.email,
        req.user!.role,
        'enrollment_granted',
        `Granted ${String(targetUser.email)} access to ${course.title}`,
        now,
      ]
    );

    res.status(201).json({ id: enrollmentId, userId: uid, courseId, status: 'active' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to grant enrollment.' });
  }
});

adminRouter.patch('/enrollments/:enrollmentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      status?: 'active' | 'suspended' | 'completed';
      userId?: string;
      courseId?: string;
      batchId?: string | null;
    };
    if (body.status !== undefined && !['active', 'suspended', 'completed'].includes(body.status)) {
      res.status(400).json({ error: 'Valid enrollment status is required.' });
      return;
    }
    const db = getDb();
    const current = await db.get<{ id: string; user_id: string; course_id: string; status: string }>(
      'SELECT id, user_id, course_id, status FROM enrollments WHERE id = ?',
      [req.params.enrollmentId]
    );
    if (!current) {
      res.status(404).json({ error: 'Enrollment not found.' });
      return;
    }
    const nextUserId = (body.userId ?? current.user_id).trim();
    const nextCourseId = (body.courseId ?? current.course_id).trim();
    if (!nextUserId || !nextCourseId) {
      res.status(400).json({ error: 'Student and course are required.' });
      return;
    }
    const [student, course, duplicate] = await Promise.all([
      db.get<{ uid: string }>('SELECT uid FROM users WHERE uid = ?', [nextUserId]),
      db.get<{ id: string }>('SELECT id FROM courses WHERE id = ?', [nextCourseId]),
      db.get<{ id: string }>(
        'SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND id <> ?',
        [nextUserId, nextCourseId, req.params.enrollmentId]
      ),
    ]);
    if (!student || !course) {
      res.status(400).json({ error: 'Selected student or course does not exist.' });
      return;
    }
    if (duplicate) {
      res.status(409).json({ error: 'This student is already enrolled in the selected course.' });
      return;
    }
    let nextBatchId: string | null = body.batchId === undefined ? null : (body.batchId || null);
    if (body.batchId === undefined) {
      const existingBatch = await db.get<{ batch_id: string | null }>('SELECT batch_id FROM enrollments WHERE id = ?', [req.params.enrollmentId]);
      nextBatchId = existingBatch?.batch_id || null;
    }
    if (nextBatchId) {
      const batch = await db.get<{ id: string }>('SELECT id FROM course_batches WHERE id = ? AND course_id = ? AND active = 1', [nextBatchId, nextCourseId]);
      if (!batch) { res.status(400).json({ error: 'Selected batch is not active or does not belong to this course.' }); return; }
    }
    await db.run(
      'UPDATE enrollments SET user_id = ?, course_id = ?, status = ?, batch_id = ? WHERE id = ?',
      [nextUserId, nextCourseId, body.status ?? (current.status as 'active' | 'suspended' | 'completed'), nextBatchId, req.params.enrollmentId]
    );
    const saved = await db.get<Record<string, unknown>>('SELECT * FROM enrollments WHERE id = ?', [req.params.enrollmentId]);
    res.json({ enrollment: saved ? mapEnrollmentRow(saved) : null });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update enrollment.' });
  }
});


adminRouter.post('/admission-applications', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const applicantName = String(body.applicantName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const courseId = String(body.courseId || '').trim();
    if (applicantName.length < 2 || phone.length < 7 || applicantName.length > 191 || phone.length > 64) {
      res.status(400).json({ error: 'A valid applicant name and phone number are required.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    if (courseId && !(await getDb().get('SELECT id FROM courses WHERE id = ?', [courseId]))) {
      res.status(400).json({ error: 'Selected course does not exist.' });
      return;
    }
    const fields = ['schoolName','className','rollNumber','photoUrl','guardianName','guardianPhone','guardianRelation','address','quota','branchId'] as const;
    const values = fields.map((key) => String(body[key] || '').trim());
    const photoUrl = values[3];
    if (photoUrl) {
      let parsedPhotoUrl: URL;
      try {
        parsedPhotoUrl = new URL(photoUrl);
      } catch {
        res.status(400).json({ error: 'Student photo must be an absolute HTTP or HTTPS URL.' });
        return;
      }
      if (!['http:', 'https:'].includes(parsedPhotoUrl.protocol) || !parsedPhotoUrl.hostname ||
          parsedPhotoUrl.username || parsedPhotoUrl.password) {
        res.status(400).json({ error: 'Student photo must be an HTTP or HTTPS URL without embedded credentials.' });
        return;
      }
    }
    if (values.some((value) => value.length > 2000)) {
      res.status(400).json({ error: 'An application field is too long.' });
      return;
    }
    const db = getDb();
    if (values[9] && !(await db.get('SELECT id FROM branches WHERE id = ?', [values[9]]))) {
      res.status(400).json({ error: 'Selected branch does not exist.' });
      return;
    }
    const id = `adm-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO admission_applications (
        id, applicant_name, phone, email, school_name, class_name, roll_number, photo_url,
        guardian_name, guardian_phone, guardian_relation, address, quota, branch_id, course_id,
        status, review_note, reviewed_by, reviewed_at, linked_user_id, enrollment_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', '', '', '', ?, ?)`,
      [id, applicantName, phone, email, values[0], values[1], values[2], values[3], values[4], values[5],
       values[6], values[7], values[8], values[9], courseId, now, now]
    );
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
       'admission_application_created', `Created admission application for ${applicantName}`, now]
    );
    res.status(201).json({ id, status: 'pending' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create admission application.' });
  }
});

adminRouter.put('/admission-applications/:applicationId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const applicantName = String(body.applicantName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const courseId = String(body.courseId || '').trim();
    const branchId = String(body.branchId || '').trim();
    if (applicantName.length < 2 || phone.length < 7 || applicantName.length > 191 || phone.length > 64) {
      res.status(400).json({ error: 'A valid applicant name and phone number are required.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    const db = getDb();
    const current = await db.get<Record<string, unknown>>('SELECT * FROM admission_applications WHERE id = ?', [req.params.applicationId]);
    if (!current) { res.status(404).json({ error: 'Admission application not found.' }); return; }
    if (String(current.status) === 'approved' || String(current.enrollment_id || '').trim()) {
      res.status(409).json({ error: 'Approved applications and linked enrollments cannot be edited here.' });
      return;
    }
    if (courseId && !(await db.get('SELECT id FROM courses WHERE id = ?', [courseId]))) {
      res.status(400).json({ error: 'Selected course does not exist.' });
      return;
    }
    if (branchId && !(await db.get('SELECT id FROM branches WHERE id = ?', [branchId]))) {
      res.status(400).json({ error: 'Selected branch does not exist.' });
      return;
    }
    const fields = ['schoolName','className','rollNumber','photoUrl','guardianName','guardianPhone','guardianRelation','address','quota'] as const;
    const values = fields.map((key) => String(body[key] || '').trim());
    const photoUrl = values[3];
    if (photoUrl) {
      let parsedPhotoUrl: URL;
      try { parsedPhotoUrl = new URL(photoUrl); } catch {
        res.status(400).json({ error: 'Student photo must be an absolute HTTP or HTTPS URL.' }); return;
      }
      if (!['http:', 'https:'].includes(parsedPhotoUrl.protocol) || !parsedPhotoUrl.hostname || parsedPhotoUrl.username || parsedPhotoUrl.password) {
        res.status(400).json({ error: 'Student photo must be an HTTP or HTTPS URL without embedded credentials.' }); return;
      }
    }
    if (values.some((value) => value.length > 2000)) {
      res.status(400).json({ error: 'An application field is too long.' }); return;
    }
    const now = new Date().toISOString();
    const updated = await db.run(
      `UPDATE admission_applications SET applicant_name = ?, phone = ?, email = ?, school_name = ?, class_name = ?,
       roll_number = ?, photo_url = ?, guardian_name = ?, guardian_phone = ?, guardian_relation = ?, address = ?,
       quota = ?, branch_id = ?, course_id = ?,
       review_note = CASE WHEN status = 'rejected' THEN '' ELSE review_note END,
       reviewed_by = CASE WHEN status = 'rejected' THEN '' ELSE reviewed_by END,
       reviewed_at = CASE WHEN status = 'rejected' THEN NULL ELSE reviewed_at END,
       status = CASE WHEN status = 'rejected' THEN 'pending' ELSE status END,
       updated_at = ? WHERE id = ? AND status <> 'approved' AND COALESCE(enrollment_id, '') = ''`,
      [applicantName, phone, email, values[0], values[1], values[2], values[3], values[4], values[5],
       values[6], values[7], values[8], branchId, courseId, now, req.params.applicationId]
    );
    if (updated.changes !== 1) {
      res.status(409).json({ error: 'The application changed or was linked to an enrollment. Refresh and try again.' });
      return;
    }
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
       'admission_application_updated', `Updated admission application for ${applicantName}`, now]
    );
    res.json({ id: req.params.applicationId, updatedAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update admission application.' });
  }
});

adminRouter.delete('/admission-applications/:applicationId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const application = await db.get<Record<string, unknown>>(
      'SELECT id, applicant_name, status, enrollment_id FROM admission_applications WHERE id = ?', [req.params.applicationId]
    );
    if (!application) { res.status(404).json({ error: 'Admission application not found.' }); return; }
    if (String(application.status) === 'approved' || String(application.enrollment_id || '').trim()) {
      res.status(409).json({ error: 'Approved applications or applications linked to an enrollment cannot be deleted.' });
      return;
    }
    const now = new Date().toISOString();
    const deleted = await db.transaction(async (tx) => {
      const result = await tx.run(
        "DELETE FROM admission_applications WHERE id = ? AND status <> 'approved' AND COALESCE(enrollment_id, '') = ''",
        [req.params.applicationId]
      );
      if (result.changes !== 1) return false;
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
         'admission_application_deleted', `Deleted admission application for ${String(application.applicant_name || 'unknown applicant')}`, now]
      );
      return true;
    });
    if (!deleted) {
      res.status(409).json({ error: 'The application changed or was linked to an enrollment. Refresh and try again.' });
      return;
    }
    res.json({ deleted: req.params.applicationId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete admission application.' });
  }
});

adminRouter.patch('/admission-applications/:applicationId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { status?: 'pending' | 'approved' | 'rejected'; reviewNote?: string; userId?: string };
    if (!body.status || !['pending', 'approved', 'rejected'].includes(body.status)) {
      res.status(400).json({ error: 'A valid application status is required.' });
      return;
    }
    const db = getDb();
    const application = await db.get<Record<string, unknown>>(
      'SELECT * FROM admission_applications WHERE id = ?', [req.params.applicationId]
    );
    if (!application) { res.status(404).json({ error: 'Admission application not found.' }); return; }
    if (String(application.status) === 'approved' && body.status !== 'approved') {
      res.status(409).json({ error: 'An approved application cannot be moved back to pending or rejected. Manage the linked enrollment separately.' });
      return;
    }
    const reviewNote = String(body.reviewNote || '').trim();
    if (reviewNote.length > 2000) { res.status(400).json({ error: 'Review note is too long.' }); return; }
    const now = new Date().toISOString();
    let linkedUserId = '';
    let enrollmentId = '';
    // SQLite is a single synchronous connection per process. Queue this workflow
    // locally to avoid overlapping BEGIN IMMEDIATE transactions; the conditional
    // update below remains the cross-process guard for MySQL deployments.
    let releaseQueueSlot!: () => void;
    const queueSlot = new Promise<void>((resolve) => { releaseQueueSlot = resolve; });
    const previousQueueSlot = adminAccessMutationQueue;
    adminAccessMutationQueue = queueSlot;
    await previousQueueSlot;
    try {
      await db.transaction(async (tx) => {
      if (body.status === 'approved') {
        const lookup = String(body.userId || application.linked_user_id || application.email || '').trim();
        if (!lookup || !String(application.course_id || '').trim()) {
          throw new Error('Approval requires a linked student account and a selected course.');
        }
        const student = await tx.get<{ uid: string; role: string; active: number }>(
          'SELECT uid, role, active FROM users WHERE (uid = ? OR LOWER(email) = ? OR phone = ?) AND active = 1',
          [lookup, lookup.toLowerCase(), lookup]
        );
        if (!student || Number(student.active) !== 1) {
          throw new Error('No matching active Student account was found. Activate or link an existing Student account before approval.');
        }
        if (String(application.status) === 'approved' && String(application.linked_user_id || '') !== student.uid) {
          throw new Error('APPROVED_APPLICATION_RELINK_FORBIDDEN: an approved application cannot be linked to a different student. Manage the existing enrollment separately.');
        }
        if (student.role !== 'student') {
          throw new Error('No matching active Student account was found. Activate or link an existing Student account before approval.');
        }
        linkedUserId = student.uid;
        const courseId = String(application.course_id);
        const existing = await tx.get<{ id: string; status: string }>(
          'SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?', [student.uid, courseId]
        );
        if (existing) {
          enrollmentId = existing.id;
          // Re-approval must not erase a learner's completed course state.
          if (existing.status !== 'completed') {
            await tx.run("UPDATE enrollments SET status = 'active' WHERE id = ?", [existing.id]);
          }
        } else {
          enrollmentId = `enr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
          await tx.run(
            `INSERT INTO enrollments (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
             VALUES (?, ?, ?, ?, '[]', '{}', 0, 'admission', ?, 0, '', 'active')`,
            [enrollmentId, student.uid, courseId, now, `ADM-${String(application.id)}`]
          );
          await tx.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [courseId]);
        }
      }
      // Compare-and-set the review against the exact application version read above.
      // Two Admins may review the same pending application at once; only the first
      // transaction may link an account or change its decision. A losing transaction
      // throws so any enrollment it tentatively created is rolled back as well.
      const saved = await tx.run(
        `UPDATE admission_applications SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?,
         linked_user_id = ?, enrollment_id = ?, updated_at = ?
         WHERE id = ? AND status = ? AND COALESCE(updated_at, '') = ?
         AND COALESCE(linked_user_id, '') = ? AND COALESCE(enrollment_id, '') = ?`,
        [body.status, reviewNote, req.user!.email, now, linkedUserId || String(application.linked_user_id || ''),
         enrollmentId || String(application.enrollment_id || ''), now, req.params.applicationId,
         String(application.status || 'pending'), String(application.updated_at || ''),
         String(application.linked_user_id || ''), String(application.enrollment_id || '')]
      );
      if (saved.changes !== 1) {
        throw new Error('ADMISSION_APPLICATION_REVIEW_CONFLICT: this application was changed by another review. Refresh before deciding again.');
      }
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
         `admission_application_${body.status}`, `Admission application ${String(application.id)} marked ${body.status}`, now]
      );
      });
    } finally {
      releaseQueueSlot();
    }
    res.json({ id: req.params.applicationId, status: body.status, linkedUserId, enrollmentId, reviewedAt: now });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to review admission application.';
    const status = message.includes('APPROVED_APPLICATION_RELINK_FORBIDDEN') ||
      message.includes('ADMISSION_APPLICATION_REVIEW_CONFLICT') ? 409
      : message.includes('requires') || message.includes('No matching') ? 400 : 500;
    res.status(status).json({
      error: message
        .replace('APPROVED_APPLICATION_RELINK_FORBIDDEN: ', '')
        .replace('ADMISSION_APPLICATION_REVIEW_CONFLICT: ', ''),
    });
  }
});


adminRouter.get('/branch-managers', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const search = String(req.query.search || '').trim().slice(0, 120);
    const params: Array<string | number> = [];
    let where = '';
    if (search) {
      const pattern = `%${search}%`;
      where = ' WHERE (LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR LOWER(branch_name) LIKE LOWER(?) OR LOWER(city) LIKE LOWER(?) OR LOWER(phone) LIKE LOWER(?))';
      params.push(pattern, pattern, pattern, pattern, pattern);
    }
    const db = getDb();
    const from = ' FROM branch_managers';
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(`SELECT *${from}${where} ORDER BY name ASC, id ASC LIMIT ? OFFSET ?`, [...params, paging.limit, paging.offset]),
      db.get<{ total: number | string }>(`SELECT COUNT(*) AS total${from}${where}`, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      branchManagers: rows.map((b) => ({
        id: String(b.id), name: String(b.name), email: String(b.email),
        branchName: String(b.branch_name), city: String(b.city || 'Dhaka'),
        phone: String(b.phone || ''), active: Number(b.active) === 1,
      })),
      page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load branch managers.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.post('/branch-managers', requireAdminPin, async (req, res) => {
  try {
    const body = req.body as {
      id?: string;
      name?: string;
      email?: string;
      branchName?: string;
      city?: string;
      phone?: string;
      active?: boolean;
    };
    if (!body.name?.trim() || !body.email?.trim() || !body.branchName?.trim()) {
      res.status(400).json({ error: 'name, email and branchName are required.' });
      return;
    }
    const db = getDb();
    const id = body.id?.trim() || `bm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const existing = await db.get<{ id: string }>('SELECT id FROM branch_managers WHERE id = ?', [id]);
    if (existing) {
      await db.run(
        'UPDATE branch_managers SET name = ?, email = ?, branch_name = ?, city = ?, phone = ?, active = ? WHERE id = ?',
        [
          body.name.trim(),
          body.email.trim().toLowerCase(),
          body.branchName.trim(),
          (body.city || 'Dhaka').trim(),
          (body.phone || '').trim(),
          body.active === false ? 0 : 1,
          id,
        ]
      );
    } else {
      await db.run(
        'INSERT INTO branch_managers (id, name, email, branch_name, city, phone, active) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          body.name.trim(),
          body.email.trim().toLowerCase(),
          body.branchName.trim(),
          (body.city || 'Dhaka').trim(),
          (body.phone || '').trim(),
          body.active === false ? 0 : 1,
        ]
      );
    }
    res.status(existing ? 200 : 201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save branch manager.' });
  }
});

adminRouter.delete('/branch-managers/:id', requireAdminPin, async (req, res) => {
  try {
    await getDb().run('DELETE FROM branch_managers WHERE id = ?', [req.params.id]);
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete branch manager.' });
  }
});

adminRouter.get('/certificates', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const paging = parseAdminDirectoryPage(req.query as Record<string, unknown>);
    const query = req.query as Record<string, unknown>;
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    const status = String(query.status || 'all');
    if (!['all', 'active', 'revoked'].includes(status)) {
      res.status(400).json({ error: 'Certificate status must be all, active or revoked.' });
      return;
    }
    if (status === 'active') clauses.push('COALESCE(revoked, 0) = 0');
    if (status === 'revoked') clauses.push('COALESCE(revoked, 0) = 1');
    const search = String(query.search || '').trim().slice(0, 120);
    if (search) {
      const pattern = '%' + search + '%';
      clauses.push('(LOWER(cert_id) LIKE LOWER(?) OR LOWER(student_name) LIKE LOWER(?) OR LOWER(course_title) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern);
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const db = getDb();
    const [rows, count] = await Promise.all([
      db.all<Record<string, unknown>>(
        'SELECT * FROM certificates' + where + ' ORDER BY id DESC LIMIT ? OFFSET ?',
        [...params, paging.limit, paging.offset]
      ),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM certificates' + where, params),
    ]);
    const total = Number(count?.total || 0);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      certificates: rows.map((c) => ({
        id: String(c.id),
        certId: String(c.cert_id),
        userId: String(c.user_id),
        studentName: String(c.student_name),
        courseId: String(c.course_id),
        courseTitle: String(c.course_title),
        scorePercent: Number(c.score_percent ?? 100),
        issuedAtLabel: String(c.issued_at_label),
        revoked: Number(c.revoked ?? 0) === 1,
      })),
      page: paging.page,
      limit: paging.limit,
      total,
      totalPages: Math.ceil(total / paging.limit),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load certificates.';
    res.status(message.startsWith('Directory page') ? 400 : 500).json({ error: message });
  }
});

adminRouter.put('/certificates/:certId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { studentName?: string; courseTitle?: string; issuedAtLabel?: string };
    const studentName = String(body.studentName || '').trim();
    const courseTitle = String(body.courseTitle || '').trim();
    const issuedAtLabel = String(body.issuedAtLabel || '').trim();
    if (!studentName || studentName.length > 191 || !courseTitle || courseTitle.length > 255 ||
        !issuedAtLabel || issuedAtLabel.length > 120) {
      res.status(400).json({ error: 'Student name, course title and issue date are required and must fit their field limits.' });
      return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string }>(
      'SELECT id FROM certificates WHERE cert_id = ?',
      [req.params.certId]
    );
    if (!existing) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const changed = await tx.run(
        'UPDATE certificates SET student_name = ?, course_title = ?, issued_at_label = ? WHERE cert_id = ?',
        [studentName, courseTitle, issuedAtLabel, req.params.certId]
      );
      if (changed.changes !== 1) throw new Error('Certificate could not be updated.');
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
          'certificate_updated', `Updated certificate ${req.params.certId} details.`, now]
      );
    });
    res.json({ certId: req.params.certId, studentName, courseTitle, issuedAtLabel });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update certificate.' });
  }
});

adminRouter.patch('/certificates/:certId/revoke', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { revoked?: boolean };
    if (typeof body.revoked !== 'boolean') {
      res.status(400).json({ error: 'A boolean revoked value is required.' });
      return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string }>(
      'SELECT id FROM certificates WHERE cert_id = ?',
      [req.params.certId]
    );
    if (!existing) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    const revoked = body.revoked ? 1 : 0;
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const changed = await tx.run('UPDATE certificates SET revoked = ? WHERE cert_id = ?', [revoked, req.params.certId]);
      if (changed.changes !== 1) throw new Error('Certificate status could not be updated.');
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, req.user!.role,
          revoked ? 'certificate_revoked' : 'certificate_restored',
          `${revoked ? 'Revoked' : 'Restored'} certificate ${req.params.certId}.`, now]
      );
    });
    res.json({ certId: req.params.certId, revoked: revoked === 1 });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update certificate.' });
  }
});

 
// Admin assignment CRUD. Existing submissions are preserved; assignments with history
// can be deactivated but cannot be permanently deleted.
adminRouter.post('/assignments', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { courseId?: string; lessonId?: string | null; title?: string; instructions?: string; dueDate?: string; maxMarks?: number; active?: boolean };
    const courseId = String(body.courseId || '').trim();
    const title = String(body.title || '').trim();
    const instructions = String(body.instructions || '').trim();
    const dueDate = String(body.dueDate || '').trim();
    const maxMarks = Number(body.maxMarks ?? 100);
    if (!courseId || !title || title.length > 255 || !instructions || instructions.length > 20000 ||
        dueDate.length > 64 || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
      res.status(400).json({ error: 'Course, title, instructions and valid marks (1–1000) are required.' }); return;
    }
    const db = getDb();
    const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]);
    if (!course) { res.status(400).json({ error: 'Selected course does not exist or is archived.' }); return; }
    const lessonId = String(body.lessonId || '').trim();
    if (lessonId && !(await db.get('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]))) {
      res.status(400).json({ error: 'Selected lesson does not belong to this course.' }); return;
    }
    const id = `asgn-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO assignments (id, course_id, lesson_id, title, instructions, due_date, max_marks, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, courseId, lessonId || null, title, instructions, dueDate, maxMarks, body.active === false ? 0 : 1, req.user!.uid, now]
    );
    await db.run('INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [`log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, req.user!.email, req.user!.role, 'assignment_created', `Created assignment: ${title}`, now]);
    res.status(201).json({ id });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create assignment.' }); }
});

adminRouter.put('/assignments/:assignmentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { courseId?: string; lessonId?: string | null; title?: string; instructions?: string; dueDate?: string; maxMarks?: number; active?: boolean };
    const courseId = String(body.courseId || '').trim();
    const title = String(body.title || '').trim();
    const instructions = String(body.instructions || '').trim();
    const dueDate = String(body.dueDate || '').trim();
    const maxMarks = Number(body.maxMarks ?? 100);
    if (!courseId || !title || title.length > 255 || !instructions || instructions.length > 20000 ||
        dueDate.length > 64 || !Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
      res.status(400).json({ error: 'Course, title, instructions and valid marks (1–1000) are required.' }); return;
    }
    const db = getDb();
    const existing = await db.get<{ id: string }>('SELECT id FROM assignments WHERE id = ?', [req.params.assignmentId]);
    if (!existing) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    if (!(await db.get('SELECT id FROM courses WHERE id = ? AND trashed = 0', [courseId]))) {
      res.status(400).json({ error: 'Selected course does not exist or is archived.' }); return;
    }
    const lessonId = String(body.lessonId || '').trim();
    if (lessonId && !(await db.get('SELECT id FROM lessons WHERE id = ? AND course_id = ?', [lessonId, courseId]))) {
      res.status(400).json({ error: 'Selected lesson does not belong to this course.' }); return;
    }
    const highestGrade = await db.get<{ highest: number | null }>(
      'SELECT MAX(grade) AS highest FROM assignment_submissions WHERE assignment_id = ?', [req.params.assignmentId]
    );
    if (highestGrade?.highest !== null && highestGrade?.highest !== undefined && maxMarks < Number(highestGrade.highest)) {
      res.status(409).json({ error: 'পূর্ণ নম্বর ইতিমধ্যে দেওয়া সর্বোচ্চ নম্বরের চেয়ে কম হতে পারবে না।' }); return;
    }
    await db.run('UPDATE assignments SET course_id = ?, lesson_id = ?, title = ?, instructions = ?, due_date = ?, max_marks = ?, active = ? WHERE id = ?',
      [courseId, lessonId || null, title, instructions, dueDate, maxMarks, body.active === false ? 0 : 1, req.params.assignmentId]);
    res.json({ id: req.params.assignmentId });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update assignment.' }); }
});

adminRouter.patch('/assignments/:assignmentId', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { active?: boolean };
    if (typeof body.active !== 'boolean') { res.status(400).json({ error: 'active must be true or false.' }); return; }
    const result = await getDb().run('UPDATE assignments SET active = ? WHERE id = ?', [body.active ? 1 : 0, req.params.assignmentId]);
    if (result.changes !== 1) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    res.json({ id: req.params.assignmentId, active: body.active });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to change assignment status.' }); }
});

adminRouter.delete('/assignments/:assignmentId', requireAdminPin, async (req, res) => {
  try {
    const db = getDb();
    const existing = await db.get<{ id: string }>('SELECT id FROM assignments WHERE id = ?', [req.params.assignmentId]);
    if (!existing) { res.status(404).json({ error: 'Assignment not found.' }); return; }
    const submissions = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM assignment_submissions WHERE assignment_id = ?', [req.params.assignmentId]);
    if (Number(submissions?.count || 0) > 0) {
      res.status(409).json({ error: 'এই অ্যাসাইনমেন্টে শিক্ষার্থীর জমা আছে। ইতিহাস রক্ষায় এটি মুছে ফেলা যাবে না; নিষ্ক্রিয় করুন।' }); return;
    }
    await db.run('DELETE FROM assignments WHERE id = ?', [req.params.assignmentId]);
    res.json({ deleted: req.params.assignmentId });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete assignment.' }); }
});


/** Database-backed Admin Analytics Overview trend series. */
adminRouter.get('/analytics-overview', requireAdminPin, async (req: AuthenticatedRequest, res) => {
  try {
    const requestedRange = String(req.query.range || '30d');
    const range = (['7d', '30d', '3m', '12m'] as const).includes(requestedRange as '7d' | '30d' | '3m' | '12m')
      ? requestedRange as '7d' | '30d' | '3m' | '12m'
      : null;
    if (!range) {
      res.status(400).json({ error: 'Unsupported analytics range.' });
      return;
    }

    const now = new Date();
    const monthly = range === '3m' || range === '12m';
    const interval = monthly ? 'month' : 'day';
    const bucketLength = monthly ? 7 : 10;
    const start = new Date(now);
    if (monthly) {
      start.setUTCDate(1);
      start.setUTCMonth(start.getUTCMonth() - (range === '3m' ? 2 : 11));
    } else {
      start.setUTCDate(start.getUTCDate() - (range === '7d' ? 6 : 29));
    }
    const startKey = start.toISOString().slice(0, 10);
    const db = getDb();
    const [students, enrollments, revenue] = await Promise.all([
      db.all<{ bucket: string; total: number | string }>(
        `SELECT SUBSTR(created_at, 1, ${bucketLength}) AS bucket, COUNT(*) AS total
         FROM users WHERE role = 'student' AND created_at >= ?
         GROUP BY SUBSTR(created_at, 1, ${bucketLength}) ORDER BY bucket ASC`,
        [startKey]
      ),
      db.all<{ bucket: string; total: number | string }>(
        `SELECT SUBSTR(enrolled_at, 1, ${bucketLength}) AS bucket, COUNT(*) AS total
         FROM enrollments WHERE enrolled_at >= ?
         GROUP BY SUBSTR(enrolled_at, 1, ${bucketLength}) ORDER BY bucket ASC`,
        [startKey]
      ),
      db.all<{ bucket: string; total: number | string }>(
        `SELECT SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, ${bucketLength}) AS bucket,
                SUM(amount_bdt) AS total
         FROM payment_transactions
         WHERE status = 'verified' AND COALESCE(NULLIF(verified_at, ''), created_at) >= ?
         GROUP BY SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, ${bucketLength})
         ORDER BY bucket ASC`,
        [startKey]
      ),
    ]);
    const byBucket = (rows: Array<{ bucket: string; total: number | string }>) =>
      new Map(rows.map((row) => [row.bucket, Number(row.total || 0)]));
    const studentMap = byBucket(students);
    const enrollmentMap = byBucket(enrollments);
    const revenueMap = byBucket(revenue);
    const trend: Array<{ bucket: string; students: number; enrollments: number; revenue: number }> = [];
    if (monthly) {
      const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      for (let index = 0; index < (range === '3m' ? 3 : 12); index += 1) {
        const bucket = cursor.toISOString().slice(0, 7);
        trend.push({ bucket, students: studentMap.get(bucket) || 0, enrollments: enrollmentMap.get(bucket) || 0, revenue: revenueMap.get(bucket) || 0 });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    } else {
      const cursor = new Date(start);
      const dayCount = range === '7d' ? 7 : 30;
      for (let index = 0; index < dayCount; index += 1) {
        const bucket = cursor.toISOString().slice(0, 10);
        trend.push({ bucket, students: studentMap.get(bucket) || 0, enrollments: enrollmentMap.get(bucket) || 0, revenue: revenueMap.get(bucket) || 0 });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ range, interval, trend, sampledAt: now.toISOString() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analytics overview could not be loaded.' });
  }
});

/** Private website and post/page visitor analytics. */
adminRouter.get('/visitor-analytics', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const dhakaToday = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    const todayStart = new Date(`${dhakaToday}T00:00:00+06:00`);
    const todayStartIso = todayStart.toISOString();
    const tomorrowStartIso = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const dailyStartIso = new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString();
    const monthlyStartIso = new Date(todayStart.getTime() - 364 * 24 * 60 * 60 * 1000).toISOString();
    // Page-view timestamps are stored in UTC. Group them using a fixed Bangladesh
    // offset so "today", daily chart labels, and monthly chart labels share one calendar.
    const localDayExpression = db.client === 'mysql'
      ? "DATE_FORMAT(DATE_ADD(STR_TO_DATE(SUBSTR(viewed_at, 1, 19), '%Y-%m-%dT%H:%i:%s'), INTERVAL 6 HOUR), '%Y-%m-%d')"
      : "DATE(viewed_at, '+6 hours')";
    const localMonthExpression = db.client === 'mysql'
      ? "DATE_FORMAT(DATE_ADD(STR_TO_DATE(SUBSTR(viewed_at, 1, 19), '%Y-%m-%dT%H:%i:%s'), INTERVAL 6 HOUR), '%Y-%m')"
      : "SUBSTR(DATE(viewed_at, '+6 hours'), 1, 7)";
    const totals = await db.get<{ total: number | string; unique_total: number | string; today_total: number | string; today_unique: number | string }>(
      `SELECT COUNT(*) AS total, COUNT(DISTINCT visitor_hash) AS unique_total,
              SUM(CASE WHEN viewed_at >= ? AND viewed_at < ? THEN 1 ELSE 0 END) AS today_total,
              COUNT(DISTINCT CASE WHEN viewed_at >= ? AND viewed_at < ? THEN visitor_hash ELSE NULL END) AS today_unique
       FROM public_page_views`, [todayStartIso, tomorrowStartIso, todayStartIso, tomorrowStartIso]
    );
    const pages = await db.all<{ page_path: string; views: number | string; unique_views: number | string; last_viewed_at: string }>(
      `SELECT page_path, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS unique_views, MAX(viewed_at) AS last_viewed_at
       FROM public_page_views GROUP BY page_path ORDER BY views DESC LIMIT 20`
    );
    const daily = await db.all<{ day: string; views: number | string; visitors: number | string }>(
      `SELECT ${localDayExpression} AS day, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS visitors
       FROM public_page_views WHERE viewed_at >= ? GROUP BY ${localDayExpression} ORDER BY day ASC`,
      [dailyStartIso]
    );
    const monthly = await db.all<{ month: string; views: number | string; visitors: number | string }>(
      `SELECT ${localMonthExpression} AS month, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS visitors
       FROM public_page_views WHERE viewed_at >= ? GROUP BY ${localMonthExpression} ORDER BY month ASC`,
      [monthlyStartIso]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      totalViews: Number(totals?.total || 0),
      uniqueVisitors: Number(totals?.unique_total || 0),
      todayViews: Number(totals?.today_total || 0),
      todayUniqueVisitors: Number(totals?.today_unique || 0),
      popularPages: pages.map((row) => ({ path: row.page_path, views: Number(row.views || 0), uniqueViews: Number(row.unique_views || 0), lastViewedAt: row.last_viewed_at })),
      daily: daily.map((row) => ({ date: row.day, views: Number(row.views || 0), visitors: Number(row.visitors || 0) })),
      monthly: monthly.map((row) => ({ month: row.month, views: Number(row.views || 0), visitors: Number(row.visitors || 0) })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Visitor analytics could not be loaded.' });
  }
});
