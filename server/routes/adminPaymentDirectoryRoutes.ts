import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export const adminPaymentDirectoryRouter = Router();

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

adminPaymentDirectoryRouter.get('/payments', requireAdminPin, async (req: AuthenticatedRequest, res) => {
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

adminPaymentDirectoryRouter.get('/payments/export.csv', requireAdminPin, async (req: AuthenticatedRequest, res) => {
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
