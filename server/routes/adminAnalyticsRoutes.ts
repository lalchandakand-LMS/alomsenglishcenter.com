import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export const adminAnalyticsRouter = Router();

adminAnalyticsRouter.get('/analytics-overview', requireAdminPin, async (req: AuthenticatedRequest, res) => {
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
adminAnalyticsRouter.get('/visitor-analytics', requireAdminPin, async (_req: AuthenticatedRequest, res) => {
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
