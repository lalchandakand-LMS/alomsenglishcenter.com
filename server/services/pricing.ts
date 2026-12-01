import { getDb, type DatabaseAdapter } from '../db/adapter.js';

export interface ServerCheckoutQuote {
  courseId: string;
  courseTitle: string;
  originalPriceBdt: number;
  couponCode: string;
  discountPercent: number;
  payableBdt: number;
}

export async function calculateServerCheckout(
  courseId: string,
  rawCouponCode?: string,
  db: DatabaseAdapter = getDb()
): Promise<ServerCheckoutQuote> {
  const course = await db.get<Record<string, unknown>>(
    'SELECT id, title, price_bdt, published, trashed FROM courses WHERE id = ?',
    [courseId]
  );

  if (!course || Number(course.trashed ?? 0) === 1 || Number(course.published ?? 1) !== 1) {
    throw new Error('Course is unavailable or unpublished.');
  }

  const originalPriceBdt = Math.max(0, Math.round(Number(course.price_bdt ?? 0)));
  const cleanCode = (rawCouponCode || '').trim().toUpperCase();
  let discountPercent = 0;
  let appliedCoupon = '';

  if (cleanCode) {
    const coupon = await db.get<Record<string, unknown>>(
      'SELECT code, discount_percent, active, expires_at FROM coupons WHERE UPPER(code) = ?',
      [cleanCode]
    );
    if (coupon && Number(coupon.active ?? 0) === 1) {
      const expiresAt = coupon.expires_at ? String(coupon.expires_at).trim() : '';
      const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
      if (notExpired) {
        discountPercent = Math.max(0, Math.min(100, Math.round(Number(coupon.discount_percent ?? 0))));
        appliedCoupon = String(coupon.code);
      }
    }
  }

  const payableBdt = Math.max(
    0,
    Math.round(originalPriceBdt * (1 - discountPercent / 100))
  );

  return {
    courseId: String(course.id),
    courseTitle: String(course.title),
    originalPriceBdt,
    couponCode: appliedCoupon,
    discountPercent,
    payableBdt,
  };
}
