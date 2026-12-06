import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { ENV } from '../server/config/env.js';
import { createDatabaseAdapter, setDbForTesting, type DatabaseAdapter } from '../server/db/adapter.js';
import { createLmsApp } from '../server/index.js';
import { checkPersistentRateLimit, resetPersistentRateLimit } from '../server/middleware/auth.js';
import { hashVerificationCode, setVerificationMailerForTests } from '../server/services/emailVerification.js';

const TEMP_DB = `/tmp/aec-api-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`;

let db: DatabaseAdapter;
let server: http.Server;
let baseUrl = '';
let latestVerificationCode = '';
let failVerificationDelivery = false;

const uploadedFilenames: string[] = [];

async function apiJsonRaw<T = Record<string, unknown>>(
  pathname: string,
  options?: {
    method?: string;
    body?: unknown;
    token?: string;
    pinToken?: string;
  }
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options?.pinToken) {
    headers['x-admin-pin-token'] = options.pinToken;
  }

  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options?.method || 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T) : ({} as T);
  return { status: res.status, data };
}

async function apiJson<T = Record<string, unknown>>(
  pathname: string,
  options?: { method?: string; body?: unknown; token?: string; pinToken?: string }
): Promise<{ status: number; data: T }> {
  const result = await apiJsonRaw<Record<string, unknown>>(pathname, options);
  if (pathname === '/api/auth/register' && result.status === 201 && result.data.verificationRequired === true) {
    const email = String(result.data.email || '');
    const verified = await apiJsonRaw<T>('/api/auth/verify-email', {
      method: 'POST',
      body: { email, code: latestVerificationCode },
    });
    assert.equal(verified.status, 200, 'test helper must verify the mock-delivered OTP');
    return { status: 201, data: verified.data };
  }
  return result as { status: number; data: T };
}

before(async () => {
  setVerificationMailerForTests(async (_email, code) => { if (failVerificationDelivery) throw new Error('simulated mail provider failure'); latestVerificationCode = code; });
  db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: TEMP_DB });
  setDbForTesting(db);
  const app = await createLmsApp({ db, serveFrontend: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) {
    await db.close();
  }
  setDbForTesting(null);
  setVerificationMailerForTests(null);
  if (fs.existsSync(TEMP_DB)) {
    fs.unlinkSync(TEMP_DB);
  }
  for (const name of uploadedFilenames) {
    const p = path.join(ENV.uploadDir, name);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  if (createdBackupId) {
    const backupFile = path.join(ENV.backupDir, `${createdBackupId}.json`);
    if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
  }
});

let adminToken = '';
let adminPinToken = '';
let studentToken = '';
let studentUid = '';
let createdPaymentId = '';
let createdBackupId = '';
let appliedReleaseId = '';

test('1. First-run installer detects unconfigured DB, provisions the unified Admin, and locks on repeat call', async () => {
  const statusBefore = await apiJson<{ needsSetup: boolean; dbClient: string }>('/api/installer/status');
  assert.equal(statusBefore.status, 200);
  assert.equal(statusBefore.data.needsSetup, true);
  assert.equal(statusBefore.data.dbClient, 'sqlite');

  const installRes = await apiJson<{
    installed: boolean;
    token: string;
    pinToken: string;
    user: { role: string; email: string };
  }>('/api/installer/complete', {
    method: 'POST',
    body: {
      brandName: "Alom's English Center",
      adminEmail: 'owner@alomsenglishcenter.com',
      adminPassword: 'OwnerSecure!2026',
      adminPin: '492817',
      includeSampleCatalog: true,
    },
  });
  assert.equal(installRes.status, 201);
  assert.equal(installRes.data.installed, true);
  assert.equal(installRes.data.user.role, 'admin');
  adminToken = installRes.data.token;
  adminPinToken = installRes.data.pinToken;

  const statusAfter = await apiJson<{ needsSetup: boolean }>('/api/installer/status');
  assert.equal(statusAfter.data.needsSetup, false);

  const repeatRes = await apiJson<{ error: string }>('/api/installer/complete', {
    method: 'POST',
    body: {
      adminEmail: 'attacker@example.com',
      adminPassword: 'AttackPassword123',
      adminPin: '123456',
    },
  });
  assert.equal(repeatRes.status, 409);
});

test('1a. API health confirms the seeded catalog and retains baseline security headers', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const health = await response.json() as { courseCatalogReady?: boolean };
  assert.equal(health.courseCatalogReady, true, 'the verified channel catalog marker must be present');
  assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('2. Student self-registration enforces student role and rejects privileged RBAC endpoints', async () => {
  const regRes = await apiJson<{
    token: string;
    user: { uid: string; role: string; email: string };
  }>('/api/auth/register', {
    method: 'POST',
    body: {
      displayName: 'Nabila Rahman',
      email: 'nabila.student@example.com',
      password: 'StudentPass!2026',
      phone: '+8801711223344',
      branchId: 'camp-uttara',
      role: 'super_admin', // attempt privilege escalation
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.role, 'student');
  const duplicateVerify = await apiJsonRaw('/api/auth/verify-email', {
    method: 'POST',
    body: { email: 'nabila.student@example.com', code: latestVerificationCode },
  });
  assert.equal(duplicateVerify.status, 409, 'already-verified accounts cannot reuse an OTP');
  studentToken = regRes.data.token;
  studentUid = regRes.data.user.uid;

  const branchChange = await apiJson<{ user: { branchId: string } }>('/api/auth/profile', {
    method: 'PATCH',
    token: studentToken,
    body: { branchId: 'camp-mirpur' },
  });
  assert.equal(branchChange.status, 200);
  assert.equal(branchChange.data.user.branchId, 'camp-uttara', 'self-service profile edits cannot change branch assignment');

  const teacherDenied = await apiJson('/api/teacher/overview', { token: studentToken });
  assert.equal(teacherDenied.status, 403);

  const branchDenied = await apiJson('/api/branch/overview', { token: studentToken });
  assert.equal(branchDenied.status, 403);

  const adminDenied = await apiJson('/api/admin/overview', { token: studentToken });
  assert.equal(adminDenied.status, 403);

  const updatesDenied = await apiJson('/api/admin/updates/status', { token: studentToken });
  assert.equal(updatesDenied.status, 403);
});

test('2a1. Auth endpoints reject non-string email and OTP fields safely', async () => {
  const invalidRegister = await apiJsonRaw('/api/auth/register', {
    method: 'POST', body: { email: 12345, password: 'SecureOtpPass!2026', displayName: 'Invalid Email Type' },
  });
  assert.equal(invalidRegister.status, 400);
  const invalidVerify = await apiJsonRaw('/api/auth/verify-email', {
    method: 'POST', body: { email: 12345, code: 123456 },
  });
  assert.equal(invalidVerify.status, 400);
  const invalidResend = await apiJsonRaw('/api/auth/resend-verification', {
    method: 'POST', body: { email: 12345 },
  });
  assert.equal(invalidResend.status, 400);
});

test('2b. Email OTP is required, expires, locks after five failures, and resend replaces the old code', async () => {
  const email = 'otp.security@example.com';
  const registered = await apiJsonRaw<{ verificationRequired: boolean; email: string; token?: string }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'OTP Security', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.verificationRequired, true);
  assert.equal(registered.data.token, undefined, 'pending registration must not receive a session');
  const pendingLogin = await apiJsonRaw<{ verificationRequired?: boolean }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(pendingLogin.status, 403);
  assert.equal(pendingLogin.data.verificationRequired, true);
  const pending = await db.get<{ email_verified: number }>('SELECT email_verified FROM users WHERE email = ?', [email]);
  assert.equal(Number(pending?.email_verified), 0);

  const firstCode = latestVerificationCode;
  const wrongCode = firstCode === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i += 1) {
    const wrong = await apiJsonRaw('/api/auth/verify-email', {
      method: 'POST', body: { email, code: wrongCode },
    });
    assert.equal(wrong.status, 400);
  }
  const locked = await apiJsonRaw('/api/auth/verify-email', {
    method: 'POST', body: { email, code: firstCode },
  });
  assert.equal(locked.status, 400);

  const resent = await apiJsonRaw<{ sent: boolean }>('/api/auth/resend-verification', {
    method: 'POST', body: { email },
  });
  assert.equal(resent.status, 200);
  assert.equal(resent.data.sent, true);
  const replacementCode = latestVerificationCode;
  assert.notEqual(replacementCode, firstCode);

  const oldCode = await apiJsonRaw('/api/auth/verify-email', {
    method: 'POST', body: { email, code: firstCode },
  });
  assert.equal(oldCode.status, 400, 'resending must invalidate the previous code');
  const verified = await apiJsonRaw<{ verified: boolean; token: string; user: { email: string } }>('/api/auth/verify-email', {
    method: 'POST', body: { email, code: replacementCode },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.verified, true);
  assert.equal(verified.data.user.email, email);
  assert.ok(verified.data.token);

  const expiredEmail = 'otp.expired@example.com';
  const expiredRegistration = await apiJsonRaw('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'OTP Expired', email: expiredEmail, password: 'SecureOtpPass!2026' },
  });
  assert.equal(expiredRegistration.status, 201);
  await db.run('UPDATE email_verification_codes SET expires_at = ? WHERE email = ?', [Date.now() - 1, expiredEmail]);
  const expired = await apiJsonRaw('/api/auth/verify-email', {
    method: 'POST', body: { email: expiredEmail, code: latestVerificationCode },
  });
  assert.equal(expired.status, 400);
});

test('2b1. Concurrent verification requests can consume a correct OTP only once', async () => {
  const email = 'otp.concurrent@example.com';
  const registered = await apiJsonRaw<{ verificationRequired: boolean }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Concurrent OTP', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.verificationRequired, true);
  const code = latestVerificationCode;

  const results = await Promise.all([
    apiJsonRaw<{ verified?: boolean }>('/api/auth/verify-email', { method: 'POST', body: { email, code } }),
    apiJsonRaw<{ verified?: boolean }>('/api/auth/verify-email', { method: 'POST', body: { email, code } }),
  ]);
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(results.filter((result) => result.status === 400 || result.status === 409).length, 1,
    'the losing request must be rejected whether it observes a consumed code or an already-verified account');
  assert.equal(results.filter((result) => result.data.verified === true).length, 1);

  const user = await db.get<{ email_verified: number }>('SELECT email_verified FROM users WHERE email = ?', [email]);
  assert.equal(Number(user?.email_verified), 1);
  const remainingCode = await db.get<{ id: string }>(
    'SELECT id FROM email_verification_codes WHERE email = ?', [email]
  );
  assert.equal(remainingCode, undefined, 'successful verification must consume the OTP');
});

test('2c. Registration throttles repeated attempts for the same email before account creation', async () => {
  const email = 'otp.throttle@example.com';
  const first = await apiJsonRaw('/api/auth/register', {
    method: 'POST', body: { displayName: 'OTP Throttle', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(first.status, 201);
  for (let i = 0; i < 2; i += 1) {
    const duplicate = await apiJsonRaw('/api/auth/register', {
      method: 'POST', body: { displayName: 'OTP Throttle', email, password: 'SecureOtpPass!2026' },
    });
    assert.equal(duplicate.status, 409);
  }
  const limited = await apiJsonRaw('/api/auth/register', {
    method: 'POST', body: { displayName: 'OTP Throttle', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(limited.status, 429);
});

test('2e. Email provider failure removes the pending account and stored OTP', async () => {
  const email = 'otp.mail-failure@example.com';
  failVerificationDelivery = true;
  let result: { status: number; data: { error?: string } };
  try {
    result = await apiJsonRaw('/api/auth/register', {
      method: 'POST',
      body: { displayName: 'Mail Failure', email, password: 'SecureOtpPass!2026' },
    });
  } finally {
    failVerificationDelivery = false;
  }
  assert.equal(result!.status, 503);
  const user = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
  assert.equal(user, undefined);
  const code = await db.get<{ id: string }>('SELECT id FROM email_verification_codes WHERE email = ?', [email]);
  assert.equal(code, undefined);
});

test('2f. Resend endpoint enforces its per-email limit', async () => {
  const email = 'otp.resend-limit@example.com';
  const registered = await apiJsonRaw('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Resend Limit', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(registered.status, 201);
  for (let i = 0; i < 3; i += 1) {
    const resent = await apiJsonRaw('/api/auth/resend-verification', { method: 'POST', body: { email } });
    assert.equal(resent.status, 200);
  }
  const limited = await apiJsonRaw('/api/auth/resend-verification', { method: 'POST', body: { email } });
  assert.equal(limited.status, 429);
});

test('2g. Existing login and Admin PIN limiter storage persists in the database and resets after success', async () => {
  const rateKey = `auth-regression-test:${Date.now()}`;
  const storageKey = crypto.createHmac('sha256', ENV.sessionSecret).update(rateKey).digest('hex');
  assert.deepEqual(await checkPersistentRateLimit(rateKey, 2, 60_000), { allowed: true, retryAfterSeconds: 0 });
  assert.deepEqual(await checkPersistentRateLimit(rateKey, 2, 60_000), { allowed: true, retryAfterSeconds: 0 });
  const limited = await checkPersistentRateLimit(rateKey, 2, 60_000);
  assert.equal(limited.allowed, false);
  const stored = await db.get<{ attempts: number }>('SELECT attempts FROM auth_rate_limits WHERE rate_key = ?', [storageKey]);
  assert.equal(Number(stored?.attempts), 3);
  await resetPersistentRateLimit(rateKey);
  const cleared = await db.get<{ rate_key: string }>('SELECT rate_key FROM auth_rate_limits WHERE rate_key = ?', [storageKey]);
  assert.equal(cleared, undefined);
  assert.deepEqual(await checkPersistentRateLimit(rateKey, 2, 60_000), { allowed: true, retryAfterSeconds: 0 });
});

test('2d. OTP digest is keyed rather than a plain SHA-256 of the six-digit code', () => {
  const code = '123456';
  assert.notEqual(hashVerificationCode(code), crypto.createHash('sha256').update(code).digest('hex'));
  assert.equal(hashVerificationCode(code), hashVerificationCode(code));
});

test('2a. Media uploads reject declared MIME types that do not match the image signature', async () => {
  const pngData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1sAAAAASUVORK5CYII=';

  const mismatch = await apiJson<{ error: string }>('/api/media/upload', {
    method: 'POST',
    token: studentToken,
    body: {
      folder: 'avatars',
      filename: 'mismatched-image.jpg',
      dataUrl: `data:image/jpeg;base64,${pngData}`,
    },
  });
  assert.equal(mismatch.status, 400);
  assert.match(mismatch.data.error, /unsupported or invalid image binary/i);

  const forbiddenFolder = await apiJson<{ error: string }>('/api/media/upload', {
    method: 'POST',
    token: studentToken,
    body: {
      folder: 'carousel',
      filename: 'student-site-banner.png',
      dataUrl: `data:image/png;base64,${pngData}`,
    },
  });
  assert.equal(forbiddenFolder.status, 403);

  const validAvatar = await apiJson<{ url: string; asset: { folder: string } }>('/api/media/upload', {
    method: 'POST',
    token: studentToken,
    body: {
      folder: 'avatars',
      filename: 'student-avatar.png',
      dataUrl: `data:image/png;base64,${pngData}`,
    },
  });
  assert.equal(validAvatar.status, 201);
  assert.equal(validAvatar.data.asset.folder, 'avatars');
  uploadedFilenames.push(path.basename(validAvatar.data.url));
});

test('3. Server-authoritative checkout rejects price/discount tampering and calculates ALOM20 accurately', async () => {
  const quoteRes = await apiJson<{
    quote: { originalPriceBdt: number; discountPercent: number; payableBdt: number };
  }>('/api/checkout/quote', {
    method: 'POST',
    body: {
      courseId: 'ielts-band-8-mastery',
      couponCode: 'ALOM20',
      priceBdt: 1,
      discountPercent: 99,
    },
  });
  assert.equal(quoteRes.status, 200);
  assert.equal(quoteRes.data.quote.originalPriceBdt, 2450);
  assert.equal(quoteRes.data.quote.discountPercent, 20);
  assert.equal(quoteRes.data.quote.payableBdt, 1960);

  const submitRes = await apiJson<{
    transactionId: string;
    status: string;
    quote: { payableBdt: number };
    enrollment: { status: string; amountPaidBdt: number };
  }>('/api/checkout/submit', {
    method: 'POST',
    token: studentToken,
    body: {
      courseId: 'ielts-band-8-mastery',
      couponCode: 'ALOM20',
      gateway: 'bkash',
      txId: 'BKA99TEST77',
      priceBdt: 0,
      discountPercent: 100,
      amountBdt: 5,
      branchId: 'camp-mirpur',
    },
  });
  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.data.status, 'pending');
  assert.equal(submitRes.data.quote.payableBdt, 1960);
  assert.equal(submitRes.data.enrollment.status, 'pending');
  assert.equal(submitRes.data.enrollment.amountPaidBdt, 1960);
  createdPaymentId = submitRes.data.transactionId;
  const paymentBranch = await db.get<{ branch_id: string }>(
    'SELECT branch_id FROM payment_transactions WHERE id = ?',
    [createdPaymentId]
  );
  assert.equal(paymentBranch?.branch_id, 'camp-uttara', 'payment branch must come from the signed-in student profile');
});

test('4. Exam access control blocks unenrolled students and Admin payment verification unlocks active access with hidden correctIndex', async () => {
  const blockedBefore = await apiJson('/api/exams/exam-ielts-diagnostic-1', { token: studentToken });
  assert.equal(blockedBefore.status, 403);

  // Admin overview requires valid x-admin-pin-token
  const adminNoPin = await apiJson('/api/admin/overview', { token: adminToken });
  assert.equal(adminNoPin.status, 403);

  // Wrong PIN fails, valid PIN succeeds
  const wrongPin = await apiJson('/api/admin/verify-pin', {
    method: 'POST',
    token: adminToken,
    body: { pin: '000000' },
  });
  assert.equal(wrongPin.status, 403);

  const verifyPinRes = await apiJson<{ verified: boolean; pinToken: string }>('/api/admin/verify-pin', {
    method: 'POST',
    token: adminToken,
    body: { pin: '492817' },
  });
  assert.equal(verifyPinRes.status, 200);
  assert.equal(verifyPinRes.data.verified, true);
  adminPinToken = verifyPinRes.data.pinToken;

  // Admin verifies pending student payment
  const approveRes = await apiJson<{ id: string; status: string }>(
    `/api/admin/payments/${createdPaymentId}/verify`,
    {
      method: 'PATCH',
      token: adminToken,
      pinToken: adminPinToken,
      body: { status: 'verified', note: 'Verified test payment' },
    }
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.status, 'verified');

  // Student can now open IELTS exam, and correctIndex is stripped (-1)
  const examOpen = await apiJson<{
    exam: { id: string; questions: Array<{ id: string; correctIndex: number }> };
  }>('/api/exams/exam-ielts-diagnostic-1', { token: studentToken });
  assert.equal(examOpen.status, 200);
  assert.ok(examOpen.data.exam.questions.length >= 3);
  for (const q of examOpen.data.exam.questions) {
    assert.equal(q.correctIndex, -1);
  }

  // Submitting answers computes server-side score accurately (all 3 answers are index 1 in seed)
  const answers: Record<string, number> = {};
  for (const q of examOpen.data.exam.questions) {
    answers[q.id] = 1;
  }
  const submitExam = await apiJson<{ attempt: { scorePercent: number; passed: boolean } }>(
    '/api/exams/exam-ielts-diagnostic-1/submit',
    {
      method: 'POST',
      token: studentToken,
      body: { answers },
    }
  );
  assert.equal(submitExam.status, 201);
  assert.equal(submitExam.data.attempt.scorePercent, 100);
  assert.equal(submitExam.data.attempt.passed, true);
});

test('4c. Admin exam editor updates exam details and manages questions safely', async () => {
  const created = await apiJson<{ id: string; title: string }>('/api/exams', {
    method: 'POST',
    token: adminToken,
    body: {
      courseId: 'ielts-band-8-mastery',
      title: 'Admin CRUD Test Exam',
      titleBn: 'অ্যাডমিন পরীক্ষা',
      description: 'Initial description',
      durationMinutes: 30,
      passMarkPercent: 40,
      questions: [{
        prompt: 'Initial question for CRUD test?',
        options: ['First option', 'Second option'],
        correctIndex: 1,
        explanation: 'Initial explanation',
        marks: 2,
      }],
    },
  });
  assert.equal(created.status, 201);
  const examId = created.data.id;

  const updated = await apiJson<{ id: string; title: string }>(`/api/exams/${examId}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      title: 'Updated Admin CRUD Test Exam',
      titleBn: 'আপডেটেড পরীক্ষা',
      description: 'Updated description',
      durationMinutes: 45,
      passMarkPercent: 55,
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.title, 'Updated Admin CRUD Test Exam');

  const initialPayload = await apiJson<{
    exam: { title: string; durationMinutes: number; questions: Array<{ id: string; prompt: string; correctIndex: number }> };
  }>(`/api/exams/${examId}`, { token: adminToken });
  assert.equal(initialPayload.data.exam.title, 'Updated Admin CRUD Test Exam');
  assert.equal(initialPayload.data.exam.durationMinutes, 45);
  const firstQuestionId = initialPayload.data.exam.questions[0].id;

  const questionUpdate = await apiJson<{ id: string }>(`/api/exams/${examId}/questions/${firstQuestionId}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      prompt: 'Updated question for CRUD test?',
      options: ['Updated A', 'Updated B', 'Updated C'],
      correctIndex: 2,
      explanation: 'Updated answer explanation',
      marks: 3,
    },
  });
  assert.equal(questionUpdate.status, 200);

  const addedQuestion = await apiJson<{ id: string }>(`/api/exams/${examId}/questions`, {
    method: 'POST',
    token: adminToken,
    body: {
      prompt: 'Second question for CRUD test?',
      options: ['Option one', 'Option two'],
      correctIndex: 0,
      marks: 1,
    },
  });
  assert.equal(addedQuestion.status, 201);

  const beforeDelete = await apiJson<{ exam: { questions: Array<{ id: string; prompt: string }> } }>(
    `/api/exams/${examId}`,
    { token: adminToken }
  );
  assert.equal(beforeDelete.data.exam.questions.length, 2);
  assert.equal(beforeDelete.data.exam.questions[0].prompt, 'Updated question for CRUD test?');

  const deleted = await apiJson<{ deleted: boolean }>(
    `/api/exams/${examId}/questions/${addedQuestion.data.id}`,
    { method: 'DELETE', token: adminToken }
  );
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.deleted, true);

  const lastQuestionDelete = await apiJson<{ error: string }>(
    `/api/exams/${examId}/questions/${firstQuestionId}`,
    { method: 'DELETE', token: adminToken }
  );
  assert.equal(lastQuestionDelete.status, 409);
  assert.match(lastQuestionDelete.data.error, /at least one question/i);

  const afterDelete = await apiJson<{ exam: { questions: Array<{ id: string }> } }>(
    `/api/exams/${examId}`,
    { token: adminToken }
  );
  assert.equal(afterDelete.data.exam.questions.length, 1);
  assert.equal(afterDelete.data.exam.questions[0].id, firstQuestionId);
});

test('4a. Lesson completion rejects a lesson ID that belongs to another course', async () => {
  const foreignLesson = await db.get<{ id: string; course_id: string }>(
    'SELECT id, course_id FROM lessons WHERE course_id <> ? LIMIT 1',
    ['ielts-band-8-mastery']
  );
  if (!foreignLesson) {
    assert.fail('Integration seed must include lessons from at least two courses.');
  }
  const result = await apiJson<{ error: string }>('/api/learning/complete-lesson', {
    method: 'POST',
    token: studentToken,
    body: { courseId: 'ielts-band-8-mastery', lessonId: foreignLesson.id },
  });
  assert.equal(result.status, 404);
  assert.match(result.data.error, /not found in this course/i);
});

test('4b. Students cannot self-mark attendance; staff attendance is registered and duplicate-safe', async () => {
  const denied = await apiJson<{ error: string }>('/api/attendance/online', {
    method: 'POST',
    token: studentToken,
    body: { liveClassId: 'lc-unverified', courseTitle: 'IELTS' },
  });
  assert.equal(denied.status, 403);
  assert.match(denied.data.error, /teacher or Admin/i);

  const before = await db.get<{ count: number }>(
    'SELECT COUNT(*) AS count FROM attendance_records WHERE student_id = ?',
    [studentUid]
  );
  assert.equal(Number(before?.count ?? 0), 0);

  const course = await db.get<{ title: string }>(
    'SELECT title FROM courses WHERE id = ?',
    ['ielts-band-8-mastery']
  );
  assert.ok(course?.title, 'Expected the seeded IELTS course');

  const sessionDate = new Date().toISOString().slice(0, 10);
  const first = await apiJson<{ id: string; recorded: boolean; updated: boolean }>('/api/branch/attendance', {
    method: 'POST',
    token: adminToken,
    body: {
      studentEmail: 'nabila.student@example.com',
      courseTitle: course.title,
      sessionDate,
      mode: 'online',
      status: 'present',
    },
  });
  assert.equal(first.status, 200);
  assert.equal(first.data.recorded, true);

  const second = await apiJson<{ id: string; updated: boolean; status: string }>('/api/branch/attendance', {
    method: 'POST',
    token: adminToken,
    body: {
      studentEmail: 'NABILA.STUDENT@example.com',
      courseTitle: course.title,
      sessionDate,
      mode: 'online',
      status: 'late',
    },
  });
  assert.equal(second.status, 200);
  assert.equal(second.data.id, first.data.id);
  assert.equal(second.data.updated, true);
  assert.equal(second.data.status, 'late');

  const saved = await db.get<{ count: number; status: string }>(
    'SELECT COUNT(*) AS count, MAX(status) AS status FROM attendance_records WHERE student_id = ? AND session_date = ? AND mode = ?',
    [studentUid, sessionDate, 'online']
  );
  assert.equal(Number(saved?.count ?? 0), 1);
  assert.equal(saved?.status, 'late');
});

test('4c. Assigned teacher can record attendance and only receives their attendance register', async () => {
  const login = await apiJson<{ token: string; user: { role: string; displayName: string } }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'teacher@alomsenglishcenter.com', password: 'OwnerSecure!2026' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'teacher');

  const foreignCourseId = 'teacher-rbac-foreign-course';
  const nowForForeign = new Date().toISOString();
  await db.run(
    `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
     SELECT ?, 'Foreign Course Test', title_bn, subtitle, subtitle_bn, category, level, 'Another Teacher', 'another-teacher-uid', branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
     FROM courses WHERE id = ?`,
    [foreignCourseId, nowForForeign, nowForForeign, 'ielts-band-8-mastery']
  );
  const foreignCourse = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ?', [foreignCourseId]);
  assert.ok(foreignCourse, 'Expected the test-only foreign course');
  await db.run(
    'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, is_free_preview, quiz_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['foreign-private-lesson', foreignCourseId, 'Private Lesson', 'Module 1', 1, 10, 'https://media.example/private.mp4', 'Private teacher notes', 0, JSON.stringify([{ id: 'q1', prompt: 'Private quiz' }])]
  );
  const foreignLessons = await apiJson<{ unlocked: boolean; lessons: Array<{ videoUrl: string; lectureNotes: string; quizQuestions: unknown[] }> }>(
    '/api/courses/' + foreignCourseId + '/lessons',
    { token: login.data.token }
  );
  assert.equal(foreignLessons.status, 200);
  assert.equal(foreignLessons.data.unlocked, false);
  assert.equal(foreignLessons.data.lessons[0].videoUrl, '');
  assert.equal(foreignLessons.data.lessons[0].lectureNotes, '');
  assert.deepEqual(foreignLessons.data.lessons[0].quizQuestions, []);
  const adminForeignLessons = await apiJson<{ unlocked: boolean; lessons: Array<{ videoUrl: string }> }>(
    '/api/courses/' + foreignCourseId + '/lessons',
    { token: adminToken }
  );
  assert.equal(adminForeignLessons.data.unlocked, true);
  assert.equal(adminForeignLessons.data.lessons[0].videoUrl, 'https://media.example/private.mp4');

  const profileRename = await apiJson<{ user: { displayName: string } }>('/api/auth/profile', {
    method: 'PATCH',
    token: login.data.token,
    body: { displayName: 'Another Teacher' },
  });
  assert.equal(profileRename.status, 200);
  assert.equal(profileRename.data.user.displayName, login.data.user.displayName);

  const createdLiveClass = await apiJson<{ liveClass: { id: string; instructorName: string } }>('/api/teacher/live-classes', {
    method: 'POST',
    token: login.data.token,
    body: { title: 'Teacher ownership test', meetingLink: 'https://meet.example/teacher-test', instructorName: 'Another Teacher' },
  });
  assert.equal(createdLiveClass.status, 201);
  assert.equal(createdLiveClass.data.liveClass.instructorName, login.data.user.displayName);

  const adminForeignExam = await apiJson<{ id: string }>('/api/exams', {
    method: 'POST',
    token: adminToken,
    body: { courseId: foreignCourseId, title: 'Admin-managed foreign exam' },
  });
  assert.equal(adminForeignExam.status, 201);
  const adminForeignAssignment = await apiJson<{ id: string }>('/api/assignments', {
    method: 'POST',
    token: adminToken,
    body: { courseId: foreignCourseId, title: 'Admin-managed foreign assignment', instructions: 'Test grading access' },
  });
  assert.equal(adminForeignAssignment.status, 201);
  const readForeignExamList = await apiJson('/api/courses/' + foreignCourseId + '/exams', { token: login.data.token });
  assert.equal(readForeignExamList.status, 403);
  const readForeignExam = await apiJson('/api/exams/' + adminForeignExam.data.id, { token: login.data.token });
  assert.equal(readForeignExam.status, 403);
  const readForeignAssignments = await apiJson('/api/courses/' + foreignCourseId + '/assignments', { token: login.data.token });
  assert.equal(readForeignAssignments.status, 403);
  const foreignExamCreate = await apiJson('/api/exams', {
    method: 'POST',
    token: login.data.token,
    body: { courseId: foreignCourse.id, title: 'Unauthorized exam' },
  });
  assert.equal(foreignExamCreate.status, 403);
  const foreignAssignmentCreate = await apiJson('/api/assignments', {
    method: 'POST',
    token: login.data.token,
    body: { courseId: foreignCourse.id, title: 'Unauthorized assignment', instructions: 'Not allowed' },
  });
  assert.equal(foreignAssignmentCreate.status, 403);

  const toggleForeignExam = await apiJson(`/api/exams/${adminForeignExam.data.id}/toggle`, {
    method: 'PATCH',
    token: login.data.token,
  });
  assert.equal(toggleForeignExam.status, 403);
  const addForeignQuestion = await apiJson('/api/exams/' + adminForeignExam.data.id + '/questions', {
    method: 'POST',
    token: login.data.token,
    body: { prompt: 'Unauthorized question?', options: ['A', 'B'], correctIndex: 0 },
  });
  assert.equal(addForeignQuestion.status, 403);

  const foreignSubmissionId = 'teacher-rbac-foreign-submission';
  await db.run(
    'INSERT INTO assignment_submissions (id, assignment_id, user_id, submission_text, attachment_url, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [foreignSubmissionId, adminForeignAssignment.data.id, studentUid, 'Test submission', '', 'submitted', nowForForeign]
  );
  const gradeForeignSubmission = await apiJson('/api/submissions/' + foreignSubmissionId + '/grade', {
    method: 'PATCH',
    token: login.data.token,
    body: { grade: 90, feedback: 'Unauthorized' },
  });
  assert.equal(gradeForeignSubmission.status, 403);
  const course = await db.get<{ title: string; instructor_id: string }>(
    'SELECT title, instructor_id FROM courses WHERE id = ?',
    ['ielts-band-8-mastery']
  );
  assert.ok(course?.title);
  assert.equal(course?.instructor_id, 'demo-teacher-1001');

  const sessionDate = new Date().toISOString().slice(0, 10);
  const saved = await apiJson<{ recorded: boolean; status: string }>('/api/branch/attendance', {
    method: 'POST',
    token: login.data.token,
    body: {
      studentEmail: 'rafi.student@alomsenglishcenter.com',
      courseTitle: course.title,
      sessionDate,
      mode: 'offline',
      status: 'present',
    },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.recorded, true);

  const overview = await apiJson<{
    courses: Array<{ id: string; instructorId: string }>;
    exams: Array<{ courseId: string }>;
    assignments: Array<{ id: string; courseId: string }>;
    submissions: Array<{ assignmentId: string }>;
    attendance: Array<{ studentEmail: string; courseTitle: string }>;
  }>('/api/teacher/overview', { token: login.data.token });
  assert.equal(overview.status, 200);
  assert.ok(overview.data.attendance.some((item) => item.studentEmail === 'rafi.student@alomsenglishcenter.com'));
  const ownedCourseIds = new Set(overview.data.courses.map((item) => {
    assert.equal(item.instructorId, 'demo-teacher-1001');
    return item.id;
  }));
  assert.ok(ownedCourseIds.size > 0);
  assert.ok(overview.data.exams.every((item) => ownedCourseIds.has(item.courseId)));
  assert.ok(overview.data.assignments.every((item) => ownedCourseIds.has(item.courseId)));
  assert.ok(overview.data.submissions.every((item) =>
    overview.data.assignments.some((assignment) => assignment.id === item.assignmentId)
  ));
});

test('4d. Guardian reports link registered accounts and calculate live attendance and exam averages', async () => {
  const now = new Date().toISOString();
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    ['guardian-test-1', 'guardian-test-1', 'guardian@example.com', 'test-hash', 'Nabila Guardian', '', 'guardian', 'camp-uttara', now]
  );
  await db.run(
    'INSERT INTO exam_attempts (id, exam_id, user_id, answers_json, score_percent, passed, earned_marks, total_marks, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['guardian-exam-attempt-1', 'exam-ielts-diagnostic-1', studentUid, '{}', 80, 1, 8, 10, now]
  );
  const created = await apiJson<{ id: string; guardianId: string; studentId: string }>('/api/admin/guardian-reports', {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
    body: {
      guardianEmail: 'guardian@example.com',
      studentEmail: 'nabila.student@example.com',
      reportPeriod: 'Live Student Progress',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.guardianId, 'guardian-test-1');
  assert.equal(created.data.studentId, studentUid);

  const overview = await apiJson<{ reports: Array<{ id: string; studentId: string; attendancePercent: number; examAverage: number }> }>(
    '/api/guardian/overview',
    { token: adminToken }
  );
  const report = overview.data.reports.find((item) => item.id === created.data.id);
  assert.ok(report);
  assert.equal(report.studentId, studentUid);
  assert.equal(report.attendancePercent, 100);
  const expectedExamAverage = await db.get<{ average: number | null }>(
    'SELECT AVG(score_percent) AS average FROM exam_attempts WHERE user_id = ?',
    [studentUid]
  );
  assert.equal(report.examAverage, Math.round(Number(expectedExamAverage?.average ?? 0)));
});

test('5. Media upload rejects spoofed non-image bytes and accepts valid PNG upload', async () => {
  const spoofPayload = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  const spoofRes = await apiJson('/api/media/upload', {
    method: 'POST',
    token: adminToken,
    body: { dataUrl: spoofPayload, filename: 'evil.png', folder: 'carousel' },
  });
  assert.equal(spoofRes.status, 400);

  // Valid 1x1 transparent PNG
  const validPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const uploadRes = await apiJson<{ url: string }>('/api/media/upload', {
    method: 'POST',
    token: adminToken,
    body: {
      dataUrl: `data:image/png;base64,${validPngBase64}`,
      filename: 'test-banner.png',
      folder: 'carousel',
    },
  });
  assert.equal(uploadRes.status, 201);
  assert.ok(uploadRes.data.url.startsWith('/uploads/'));
  const uploadedName = path.basename(uploadRes.data.url);
  uploadedFilenames.push(uploadedName);

  const delRes = await apiJson(`/api/media/${uploadedName}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRes.status, 200);
});

test('6. Carousel manager persists desktop + mobile slides and animation config to bootstrap', async () => {
  const carouselRes = await apiJson<{
    heroSliders: Array<{ id: string; mobileImageUrl?: string; overlayOpacity?: number; contentPosition?: string; imagePosition?: string; titleScale?: string; titleColor?: string }>;
    carouselSettings: { animationType: string; intervalMs: number; transitionDurationMs: number; referenceLayoutVersion: number; imageFit?: string; sidePreviewsEnabled?: boolean };
  }>('/api/admin/carousel', {
    method: 'PUT',
    token: adminToken,
    pinToken: adminPinToken,
    body: {
      carouselSettings: {
        autoplay: true,
        intervalMs: 6000,
        animationType: 'fade',
        referenceLayoutVersion: 2,
        transitionDurationMs: 1200,
        showArrows: true,
        showDots: true,
        imageFit: 'cover',
        sidePreviewsEnabled: false,
      },
      heroSliders: [
        {
          id: 'slide-custom-1',
          titleBn: 'নতুন ব্যাচ ২০২৭',
          titleEn: 'IELTS Winter Intake 2027',
          subtitleBn: 'ডেস্কটপ ও মোবাইল ব্যানার',
          subtitleEn: 'Responsive Desktop & Mobile Hero Slide',
          ctaBn: 'ভর্তি হোন',
          ctaEn: 'Enroll Now',
          imageUrl: '/assets/slider-ielts.jpg',
          mobileImageUrl: '/assets/slider-spoken.jpg',
          targetCategory: 'IELTS',
          linkUrl: '/ielts',
          active: true,
          order: 1,
          overlayOpacity: 72,
          contentPosition: 'center',
          imagePosition: 'top',
          titleScale: 'large',
          titleColor: '#FBBF24',
        },
      ],
    },
  });
  assert.equal(carouselRes.status, 200);
  assert.equal(carouselRes.data.carouselSettings.animationType, 'fade');
  assert.equal(carouselRes.data.carouselSettings.intervalMs, 6000);
  assert.equal(carouselRes.data.carouselSettings.transitionDurationMs, 1200);
  assert.equal(carouselRes.data.carouselSettings.referenceLayoutVersion, 2);
  assert.equal(carouselRes.data.carouselSettings.imageFit, 'cover');
  assert.equal(carouselRes.data.carouselSettings.sidePreviewsEnabled, false);
  assert.equal(carouselRes.data.heroSliders[0].mobileImageUrl, '/assets/slider-spoken.jpg');
  assert.equal(carouselRes.data.heroSliders[0].overlayOpacity, 72);
  assert.equal(carouselRes.data.heroSliders[0].contentPosition, 'center');
  assert.equal(carouselRes.data.heroSliders[0].imagePosition, 'top');
  assert.equal(carouselRes.data.heroSliders[0].titleScale, 'large');
  assert.equal(carouselRes.data.heroSliders[0].titleColor, '#FBBF24');

  const bootRes = await apiJson<{
    settings: {
      carouselSettings: { animationType: string; intervalMs: number; transitionDurationMs: number; referenceLayoutVersion: number; imageFit?: string; sidePreviewsEnabled?: boolean };
      heroSliders: Array<{ id: string; mobileImageUrl?: string; overlayOpacity?: number; contentPosition?: string; imagePosition?: string; titleScale?: string; titleColor?: string }>;
    };
  }>('/api/bootstrap');
  assert.equal(bootRes.status, 200);
  assert.equal(bootRes.data.settings.carouselSettings.animationType, 'fade');
  assert.equal(bootRes.data.settings.carouselSettings.transitionDurationMs, 1200);
  assert.equal(bootRes.data.settings.carouselSettings.referenceLayoutVersion, 2);
  assert.equal(bootRes.data.settings.carouselSettings.imageFit, 'cover');
  assert.equal(bootRes.data.settings.carouselSettings.sidePreviewsEnabled, false);
  assert.equal(bootRes.data.settings.heroSliders[0].id, 'slide-custom-1');
  assert.equal(bootRes.data.settings.heroSliders[0].overlayOpacity, 72);
  assert.equal(bootRes.data.settings.heroSliders[0].contentPosition, 'center');
  assert.equal(bootRes.data.settings.heroSliders[0].imagePosition, 'top');
  assert.equal(bootRes.data.settings.heroSliders[0].mobileImageUrl, '/assets/slider-spoken.jpg');
});

test('7. Platform Update Center verifies HMAC signatures, blocks tampered manifests, auto-rolls back failures, and supports rollback/restore', async () => {
  const backupUserUid = 'backup-restore-user';
  const backupUserNow = new Date().toISOString();
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    [backupUserUid, backupUserUid, 'backup-restore@example.com', 'backup-test-hash', 'Backup Restore User', '', 'student', 'camp-uttara', backupUserNow]
  );

  const backupRes = await apiJson<{ backup: { id: string; version: string } }>(
    '/api/admin/updates/backups',
    {
      method: 'POST',
      token: adminToken,
      pinToken: adminPinToken,
      body: { label: 'Pre-Update Safety Backup' },
    }
  );
  assert.equal(backupRes.status, 201);
  createdBackupId = backupRes.data.backup.id;
  await db.run('DELETE FROM users WHERE uid = ?', [backupUserUid]);
  assert.equal(await db.get('SELECT uid FROM users WHERE uid = ?', [backupUserUid]), undefined);

  // Sign valid release v2.1.0
  const signRes = await apiJson<{
    manifest: {
      version: string;
      changelog: string;
      payload: Record<string, unknown>;
      payloadSha256: string;
      signature: string;
    };
  }>('/api/admin/updates/sign-package', {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
    body: {
      version: '2.1.0',
      changelog: 'Winter scholarship announcement & ALOM30 promo',
      payload: {
        siteSettingsPatch: { featuredCouponCode: 'ALOM30' },
        couponsToUpsert: [{ id: 'cpn-alom30', code: 'ALOM30', discountPercent: 30, active: true }],
      },
      simulateFailure: false,
    },
  });
  assert.equal(signRes.status, 200);

  // Tamper changelog -> verification and apply must reject!
  const tampered = {
    ...signRes.data.manifest,
    changelog: 'Tampered unauthorized script',
  };
  const verifyTampered = await apiJson('/api/admin/updates/verify', {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
    body: tampered,
  });
  assert.equal(verifyTampered.status, 400);

  const applyTampered = await apiJson('/api/admin/updates/apply', {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
    body: tampered,
  });
  assert.equal(applyTampered.status, 403);

  // Sign simulated failure v2.0.5 -> executes auto-rollback leaving version 2.0.0 intact
  const failSign = await apiJson<{ manifest: Record<string, unknown> }>(
    '/api/admin/updates/sign-package',
    {
      method: 'POST',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        version: '2.0.5',
        changelog: 'Simulated failed patch',
        payload: { siteSettingsPatch: { featuredCouponCode: 'BROKEN99' } },
        simulateFailure: true,
      },
    }
  );
  const failApply = await apiJson<{ status: string }>('/api/admin/updates/apply', {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
    body: failSign.data.manifest,
  });
  assert.equal(failApply.status, 500);

  const statusAfterFail = await apiJson<{ currentVersion: string }>('/api/admin/updates/status', {
    token: adminToken,
    pinToken: adminPinToken,
  });
  assert.equal(statusAfterFail.data.currentVersion, '2.0.0');

  // Apply valid v2.1.0 update
  const applyValid = await apiJson<{ releaseId: string; status: string; version: string }>(
    '/api/admin/updates/apply',
    {
      method: 'POST',
      token: adminToken,
      pinToken: adminPinToken,
      body: signRes.data.manifest,
    }
  );
  assert.equal(applyValid.status, 201);
  assert.equal(applyValid.data.status, 'applied');
  appliedReleaseId = applyValid.data.releaseId;

  const statusAfterValid = await apiJson<{ currentVersion: string }>('/api/admin/updates/status', {
    token: adminToken,
    pinToken: adminPinToken,
  });
  assert.equal(statusAfterValid.data.currentVersion, '2.1.0');

  // 1-click Rollback back to 2.0.0
  const rollbackRes = await apiJson<{ rolledBack: boolean; restoredVersion: string }>(
    `/api/admin/updates/${appliedReleaseId}/rollback`,
    {
      method: 'POST',
      token: adminToken,
      pinToken: adminPinToken,
    }
  );
  assert.equal(rollbackRes.status, 200);
  assert.equal(rollbackRes.data.rolledBack, true);

  const statusAfterRollback = await apiJson<{ currentVersion: string }>('/api/admin/updates/status', {
    token: adminToken,
    pinToken: adminPinToken,
  });
  assert.equal(statusAfterRollback.data.currentVersion, '2.0.0');

  // Explicit backup snapshot restore
  const restoreRes = await apiJson<{ restored: boolean }>(`/api/admin/updates/backups/${createdBackupId}/restore`, {
    method: 'POST',
    token: adminToken,
    pinToken: adminPinToken,
  });
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.data.restored, true);
  const restoredUser = await db.get<{ uid: string }>('SELECT uid FROM users WHERE uid = ?', [backupUserUid]);
  assert.equal(restoredUser?.uid, backupUserUid, 'database restore must recover user accounts');
});

test('8. Admin PIN rate-limiting blocks brute-force guesses after 5 failed attempts', async () => {
  // Promote an isolated admin user so we can test 429 rate limiting without affecting primary super_admin
  const regAdmin2 = await apiJson<{ user: { uid: string } }>('/api/auth/register', {
    method: 'POST',
    body: {
      displayName: 'Second Admin',
      email: 'sec.admin@alomsenglishcenter.com',
      password: 'AdminTwoPass!2026',
    },
  });
  const secUid = regAdmin2.data.user.uid;

  await apiJson(`/api/admin/users/${secUid}/role`, {
    method: 'PATCH',
    token: adminToken,
    pinToken: adminPinToken,
    body: { role: 'admin', active: true },
  });

  const loginAdmin2 = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'sec.admin@alomsenglishcenter.com',
      password: 'AdminTwoPass!2026',
    },
  });
  const admin2Token = loginAdmin2.data.token;

  const forbiddenElevation = await apiJson('/api/admin/users/' + secUid + '/role', {
    method: 'PATCH',
    token: admin2Token,
    body: { role: 'super_admin' },
  });
  assert.equal(forbiddenElevation.status, 403);

  for (let i = 0; i < 5; i += 1) {
    const attempt = await apiJson('/api/admin/verify-pin', {
      method: 'POST',
      token: admin2Token,
      body: { pin: '999999' },
    });
    assert.equal(attempt.status, 403);
  }

  const locked = await apiJson('/api/admin/verify-pin', {
    method: 'POST',
    token: admin2Token,
    body: { pin: '492817' },
  });
  assert.equal(locked.status, 429);
  assert.ok(studentUid.length > 0);
});

test('9. Profile password guard, branch normalization, live-class booking capacity, teacher IDOR block, offline checkout & branch sync', async () => {
  // Profile update normalizes legacy branch-uttara -> camp-uttara and rejects bad password
  const badPw = await apiJson<{ error: string }>('/api/auth/profile', {
    method: 'PATCH',
    token: studentToken,
    body: { branchId: 'branch-uttara', currentPassword: 'WrongPassword', newPassword: 'NewPass!2026' },
  });
  assert.equal(badPw.status, 403);

  const okProfile = await apiJson<{ user: { branchId: string } }>('/api/auth/profile', {
    method: 'PATCH',
    token: studentToken,
    body: { branchId: 'branch-uttara', displayName: 'Nabila Rahman Verified' },
  });
  assert.equal(okProfile.status, 200);
  assert.equal(okProfile.data.user.branchId, 'camp-uttara');

  // Unassigned teacher cannot create exams for someone else's course (IDOR protection)
  const rogueTeacher = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Rogue Teacher', email: 'rogue.teacher@example.com', password: 'RoguePass!2026' },
  });
  await apiJson(`/api/admin/users/${rogueTeacher.data.user.uid}/role`, {
    method: 'PATCH',
    token: adminToken,
    pinToken: adminPinToken,
    body: { role: 'teacher', branchId: 'camp-uttara', active: true },
  });
  const rogueLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'rogue.teacher@example.com', password: 'RoguePass!2026' },
  });
  const idorExam = await apiJson('/api/exams', {
    method: 'POST',
    token: rogueLogin.data.token,
    body: { courseId: 'ielts-band-8-mastery', title: 'Unauthorized Exam', durationMinutes: 15, passMarkPercent: 60 },
  });
  assert.equal(idorExam.status, 403);

  // Live class seat reservation + duplicate idempotency + capacity enforcement
  const liveId = `lc-cap-${Date.now()}`;
  const nowIso = new Date().toISOString();
  await db.run(
    'INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    [liveId, '1-Seat IELTS Clinic', 'Alomgir', 'demo-teacher-1001', 'IELTS', 'camp-uttara', 'Uttara', 'Tonight 8PM', nowIso, 60, 1, 0, 'https://meet.google.com/aec-test', nowIso]
  );
  const firstBook = await apiJson<{ booked: boolean; alreadyBooked: boolean; seatsBooked: number }>(
    `/api/live-classes/${liveId}/book`,
    { method: 'POST', token: studentToken }
  );
  assert.equal(firstBook.status, 201);
  assert.equal(firstBook.data.seatsBooked, 1);

  const dupBook = await apiJson<{ booked: boolean; alreadyBooked: boolean }>(
    `/api/live-classes/${liveId}/book`,
    { method: 'POST', token: studentToken }
  );
  assert.equal(dupBook.status, 200);
  assert.equal(dupBook.data.alreadyBooked, true);

  const fullBook = await apiJson<{ error: string }>(`/api/live-classes/${liveId}/book`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(fullBook.status, 409);

  // Offline checkout works without a TrxID
  const offlineRes = await apiJson<{ status: string; txReference: string }>('/api/checkout/submit', {
    method: 'POST',
    token: studentToken,
    body: { courseId: 'spoken-english-fluency-pro', gateway: 'offline' },
  });
  assert.equal(offlineRes.status, 201);
  assert.equal(offlineRes.data.status, 'pending');
  assert.match(offlineRes.data.txReference, /^CASH-/);

  // Admin settings PUT syncs branches table
  const bootSettings = await apiJson<{ settings: { campuses: Array<Record<string, unknown>> } }>('/api/bootstrap');
  const nextCampuses = [
    ...(bootSettings.data.settings.campuses || []),
    {
      id: 'camp-sylhet-sync',
      nameBn: 'সিলেট শাখা',
      nameEn: 'Sylhet Branch',
      addressBn: 'জিন্দাবাজার, সিলেট',
      addressEn: 'Zindabazar, Sylhet',
      city: 'Sylhet',
      phone: '+8801711998877',
      active: true,
      suspended: false,
    },
  ];
  const syncRes = await apiJson('/api/admin/settings', {
    method: 'PUT',
    token: adminToken,
    pinToken: adminPinToken,
    body: { campuses: nextCampuses },
  });
  assert.equal(syncRes.status, 200);
  const syncedBranch = await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [
    'camp-sylhet-sync',
  ]);
  assert.equal(syncedBranch?.name_en, 'Sylhet Branch');
});

