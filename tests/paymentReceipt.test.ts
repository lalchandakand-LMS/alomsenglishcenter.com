import assert from 'node:assert/strict';
import test from 'node:test';
import type { PaymentTransaction, SiteSettings } from '../src/types/lms.js';
import { buildPaymentReceiptHtml, getPaymentReceiptBranding } from '../src/utils/paymentReceipt.js';

const payment = (overrides: Partial<PaymentTransaction> = {}): PaymentTransaction => ({
  id: 'payment-1',
  txId: 'AEC-TX-001',
  userId: 'student-1',
  studentName: 'Test Student',
  studentEmail: 'student@example.test',
  studentPhone: '01700000000',
  courseId: 'course-1',
  courseTitle: 'IELTS Preparation',
  gateway: 'bkash',
  amountBdt: 4500,
  status: 'verified',
  createdAt: '2026-12-20T10:00:00.000Z',
  verifiedAt: '2026-12-20T10:05:00.000Z',
  ...overrides,
});

test('verified payment receipt includes transaction, student, course and paid status', () => {
  const html = buildPaymentReceiptHtml(payment());
  assert.match(html, /Payment Receipt/);
  assert.match(html, /AEC-TX-001/);
  assert.match(html, /Test Student/);
  assert.match(html, /IELTS Preparation/);
  assert.match(html, /BDT 4,500/);
  assert.match(html, /VERIFIED/);
  assert.match(html, /Verified transaction record/);
});

test('pending and rejected payment records are never labelled as confirmed receipts', () => {
  for (const status of ['pending', 'rejected'] as const) {
    const html = buildPaymentReceiptHtml(payment({ status }));
    assert.match(html, /Payment Submission Record/);
    assert.match(html, /This is not a confirmation of received payment/);
    assert.match(html, /Payment is not confirmed as received until the transaction status is Verified/);
    assert.doesNotMatch(html, /Verified transaction record/);
  }
});

test('receipt HTML escapes user-controlled values to prevent markup injection', () => {
  const html = buildPaymentReceiptHtml(payment({
    studentName: '<img src=x onerror=alert(1)>',
    courseTitle: 'IELTS <script>alert(1)</script>',
    verificationNote: 'Paid & <b>confirmed</b>',
    txId: 'TX-"<unsafe>',
  }));
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /Paid &amp; &lt;b&gt;confirmed&lt;\/b&gt;/);
  assert.match(html, /TX-&quot;&lt;unsafe&gt;/);
});

test('receipt branding uses the payment branch and includes contact details', () => {
  const settings = {
    brandName: 'AEC Test',
    hotline: '01711111111',
    supportEmail: 'support@example.test',
    campuses: [
      { id: 'branch-1', nameEn: 'Rangpur Campus', addressEn: 'Station Road', city: 'Rangpur', active: true },
      { id: 'branch-disabled', nameEn: 'Disabled Branch', addressEn: 'Hidden', city: 'Dhaka', active: false },
    ],
  } as unknown as SiteSettings;
  const branding = getPaymentReceiptBranding(payment({ branchId: 'branch-1' }), settings);
  const html = buildPaymentReceiptHtml(payment({ branchId: 'branch-1' }), branding);
  assert.match(html, /AEC Test/);
  assert.match(html, /Rangpur Campus/);
  assert.match(html, /Station Road, Rangpur/);
  assert.match(html, /01711111111/);
  assert.match(html, /support@example\.test/);
});
