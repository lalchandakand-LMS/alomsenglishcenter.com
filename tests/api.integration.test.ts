import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { ENV } from '../server/config/env.js';
import { createDatabaseAdapter, setDbForTesting, type DatabaseAdapter } from '../server/db/adapter.js';
import { createLmsApp } from '../server/index.js';
import { checkPersistentRateLimit, resetPersistentRateLimit, signSessionToken } from '../server/middleware/auth.js';
import { hashVerificationCode, setVerificationMailerForTests } from '../server/services/emailVerification.js';
import { setLiveKitApiRequestOverrideForTests } from '../server/services/addonProviders.js';
import { generateStudyCoachResponse } from '../server/services/studyCoach.js';
import { setCustomerSupportAiTransportOverrideForTests } from '../server/services/customerSupportAi.js';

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
    cookie?: string;
    origin?: string;
    fetchSite?: string;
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
  if (options?.cookie) headers.Cookie = options.cookie;
  if (options?.origin) headers.Origin = options.origin;
  if (options?.fetchSite) headers['Sec-Fetch-Site'] = options.fetchSite;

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
  options?: {
    method?: string; body?: unknown; token?: string; pinToken?: string;
    cookie?: string; origin?: string; fetchSite?: string; skipPinToken?: boolean;
  }
): Promise<{ status: number; data: T }> {
  const requestOptions = options?.token === adminToken && !options?.pinToken && !options?.skipPinToken && pathname !== '/api/admin/verify-pin'
    ? { ...options, pinToken: adminPinToken }
    : options;
  const result = await apiJsonRaw<Record<string, unknown>>(pathname, requestOptions);
  if (pathname === '/api/auth/register' && result.status === 201 && result.data.verificationRequired === true) {
    const email = String(result.data.email || '');
    const verified = await apiJsonRaw<T>('/api/auth/verify-email', {
      method: 'POST', body: { email, code: latestVerificationCode },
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
const admissionTestBranchId = 'qa-admission-branch';

test('0a. OAuth provider discovery exposes only public availability flags', async () => {
  const response = await fetch(`${baseUrl}/api/auth/providers`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control') || '', /no-store/i);
  const body = await response.json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ['facebook', 'google']);
  assert.equal(typeof body.google, 'boolean');
  assert.equal(typeof body.facebook, 'boolean');
});


test('0b. Malformed JSON request bodies return a consistent JSON 400 response', async () => {
  const response = await fetch(`${baseUrl}/api/installer/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"broken":',
  });
  assert.equal(response.status, 400);
  assert.match(response.headers.get('content-type') || '', /application\/json/i);
  const payload = await response.json() as { error?: string };
  assert.equal(payload.error, 'Invalid JSON request body.');
});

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


test('1aa. Admin Addon Manager APIs require PIN and never expose encrypted provider credentials', async () => {
  await db.run(
    'INSERT INTO addon_registry (addon_id, lifecycle_state, last_test_status, installed_at, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
    ['aec.integration-addon', 'installed', 'never', new Date().toISOString(), new Date().toISOString(), 'admin'],
  );
  await db.run(
    'INSERT INTO addon_provider_configs (addon_id, provider_id, endpoint_origin, encrypted_credentials_json, credential_version, configured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ['aec.integration-addon', 'test-provider', 'https://provider.example', '{"ciphertext":"do-not-return"}', 'v1', new Date().toISOString(), new Date().toISOString()],
  );

  const denied = await apiJsonRaw<{ error: string }>('/api/admin/addons', { token: adminToken });
  assert.equal(denied.status, 403);

  const listed = await apiJson<{ addons: Array<Record<string, unknown>> }>('/api/admin/addons', { token: adminToken });
  assert.equal(listed.status, 200);
  const addon = listed.data.addons.find((item) => item.addonId === 'aec.integration-addon');
  assert.ok(addon);
  assert.equal(addon.secretPresent, true);
  assert.equal(JSON.stringify(addon).includes('do-not-return'), false);
  assert.equal(JSON.stringify(addon).includes('encrypted_credentials_json'), false);

  const invalid = await apiJson<{ error: string }>('/api/admin/addons/aec.integration-addon/lifecycle', {
    method: 'PATCH', token: adminToken, body: { lifecycleState: 'enabled' },
  });
  assert.equal(invalid.status, 409);

  const configured = await apiJson<{ ok: boolean; lifecycleState: string }>(
    '/api/admin/addons/aec.integration-addon/lifecycle',
    { method: 'PATCH', token: adminToken, body: { lifecycleState: 'configured', reason: 'Provider details saved' } },
  );
  assert.equal(configured.status, 200);
  assert.equal(configured.data.ok, true);
  assert.equal(configured.data.lifecycleState, 'configured');
});


test('1ab. LiveKit provider configuration is Admin-PIN protected, encrypted and write-only', async () => {
  const noPin = await apiJsonRaw<{ error: string }>('/api/admin/addons/aec.live-class/provider-config', {
    method: 'PUT', token: adminToken,
    body: { providerId: 'livekit', endpoint: 'wss://media.example.com', apiKey: 'aec-test-key', apiSecret: 'S'.repeat(48) },
  });
  assert.equal(noPin.status, 403);

  const unconfiguredTest = await apiJson<{ error: string }>('/api/admin/addons/aec.live-class/test-connection', {
    method: 'POST', token: adminToken,
  });
  assert.equal(unconfiguredTest.status, 400);
  assert.match(unconfiguredTest.data.error, /Save a LiveKit provider configuration/);

  const privateEndpoint = await apiJson<{ error: string }>('/api/admin/addons/aec.live-class/provider-config', {
    method: 'PUT', token: adminToken,
    body: { providerId: 'livekit', endpoint: 'wss://127.0.0.1', apiKey: 'aec-test-key', apiSecret: 'S'.repeat(48) },
  });
  assert.equal(privateEndpoint.status, 400);

  const apiSecret = 'L'.repeat(48);
  const saved = await apiJson<{ ok: boolean; providerId: string; secretPresent: boolean }>(
    '/api/admin/addons/aec.live-class/provider-config',
    {
      method: 'PUT', token: adminToken,
      body: { providerId: 'livekit', endpoint: 'wss://media.example.com', apiKey: 'aec-test-key', apiSecret },
    },
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.data.ok, true);
  assert.equal(saved.data.providerId, 'livekit');
  assert.equal(saved.data.secretPresent, true);

  setLiveKitApiRequestOverrideForTests(async () => ({
    status: 401, ok: false, json: async () => ({}), text: async () => 'unauthorized',
  }));
  const rejectedConnection = await apiJson<{ ok: boolean; error: string }>('/api/admin/addons/aec.live-class/test-connection', {
    method: 'POST', token: adminToken,
  });
  assert.equal(rejectedConnection.status, 502);
  assert.equal(rejectedConnection.data.ok, false);
  assert.match(rejectedConnection.data.error, /rejected the API credentials/);
  setLiveKitApiRequestOverrideForTests();


  const audit = await apiJson<{ events: Array<{ action: string; details: Record<string, unknown> }> }>(
    '/api/admin/addons/aec.live-class/audit', { token: adminToken },
  );
  assert.equal(audit.status, 200);
  assert.ok(audit.data.events.some((event) => event.action === 'provider_config_saved'));
  assert.equal(JSON.stringify(audit.data.events).includes(apiSecret), false);
  assert.equal(JSON.stringify(audit.data.events).includes('aec-test-key'), false);

  const stored = await db.get<{ encrypted_credentials_json: string; endpoint_origin: string }>(
    'SELECT encrypted_credentials_json, endpoint_origin FROM addon_provider_configs WHERE addon_id = ?',
    ['aec.live-class'],
  );
  assert.ok(stored);
  assert.equal(stored.endpoint_origin, 'wss://media.example.com');
  assert.equal(stored.encrypted_credentials_json.includes(apiSecret), false);
  assert.equal(stored.encrypted_credentials_json.includes('aec-test-key'), false);

  const listed = await apiJson<{ addons: Array<Record<string, unknown>> }>('/api/admin/addons', { token: adminToken });
  const addon = listed.data.addons.find((item) => item.addonId === 'aec.live-class');
  assert.ok(addon);
  assert.equal(addon.secretPresent, true);
  assert.equal(JSON.stringify(addon).includes(apiSecret), false);
  assert.equal(JSON.stringify(addon).includes('aec-test-key'), false);

  // Restore the legacy environment-based LiveKit test fixture for later classroom tests.
  await db.run('DELETE FROM addon_provider_configs WHERE addon_id = ?', ['aec.live-class']);
  await db.run(
    "UPDATE addon_registry SET lifecycle_state = 'installed', last_test_status = 'never', last_test_at = NULL, last_error_summary = '' WHERE addon_id = ?",
    ['aec.live-class'],
  );
});

test('1b. API rejects cross-origin cookie mutations and allows same-origin requests', async () => {
  const cookie = 'aec_lms_session=' + encodeURIComponent(adminToken);
  const blocked = await apiJson<{ error: string }>('/api/auth/logout', {
    method: 'POST',
    cookie,
    origin: 'https://attacker.example',
  });
  assert.equal(blocked.status, 403);
  assert.match(blocked.data.error, /cross-origin/i);

  const opaqueOriginBlocked = await apiJson<{ error: string }>('/api/auth/logout', {
    method: 'POST',
    cookie,
    origin: 'null',
  });
  assert.equal(opaqueOriginBlocked.status, 403);
  assert.match(opaqueOriginBlocked.data.error, /invalid request origin/i);

  const malformedOriginBlocked = await apiJson<{ error: string }>('/api/auth/logout', {
    method: 'POST',
    cookie,
    origin: 'not-a-valid-origin',
  });
  assert.equal(malformedOriginBlocked.status, 403);
  assert.match(malformedOriginBlocked.data.error, /invalid request origin/i);

  const fetchMetadataBlocked = await apiJson<{ error: string }>('/api/auth/logout', {
    method: 'POST',
    cookie,
    fetchSite: 'cross-site',
  });
  assert.equal(fetchMetadataBlocked.status, 403);

  const sameOrigin = await apiJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    cookie,
    origin: baseUrl,
  });
  assert.equal(sameOrigin.status, 200, `same-origin logout failed: ${JSON.stringify(sameOrigin.data)}`);
  assert.equal(sameOrigin.data.ok, true);

  // Logout now revokes this token server-side; sign back in for the remaining Admin integration tests.
  const adminLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'owner@alomsenglishcenter.com', password: 'OwnerSecure!2026' },
  });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.data.token;
});

test('1a. API health confirms the seeded catalog and retains baseline security headers', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const health = await response.json() as { courseCatalogReady?: boolean; dbClient?: string };
  assert.equal(health.courseCatalogReady, true, 'the verified channel catalog marker must be present');
  assert.equal(health.dbClient, 'sqlite', 'health must report the active adapter used by this isolated test app');
  assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(response.headers.get('permissions-policy') || '', /camera=\(self\).*microphone=\(self\)/);
  const csp = response.headers.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /script-src-attr 'none'/);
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
  const phone = `017${String(Date.now()).slice(-8)}`;
  const registered = await apiJsonRaw<{ verificationRequired: boolean; email: string; token?: string }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'OTP Security', email, phone, password: 'SecureOtpPass!2026' },
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.verificationRequired, true);
  assert.equal(registered.data.token, undefined, 'pending registration must not receive a session');
  const registrationSignal = await db.get<{ action_type: string; actor_email: string; summary: string }>(
    "SELECT action_type, actor_email, summary FROM activity_logs WHERE actor_email = ? AND action_type = 'student_registration' ORDER BY created_at DESC LIMIT 1",
    [email],
  );
  assert.equal(registrationSignal?.action_type, 'student_registration');
  assert.equal(registrationSignal?.actor_email, email);
  assert.equal(JSON.parse(String(registrationSignal?.summary || '{}')).ipFingerprint !== undefined, true);
  assert.equal(JSON.parse(String(registrationSignal?.summary || '{}')).clientSignature !== undefined, true);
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
  const unverifiedPhoneLogin = await apiJsonRaw('/api/auth/login', {
    method: 'POST', body: { email: phone, password: 'SecureOtpPass!2026' },
  });
  assert.equal(unverifiedPhoneLogin.status, 401, 'an unverified contact number must not be accepted as a login identifier');
  const duplicatePhoneRegistration = await apiJsonRaw('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Duplicate Phone', email: 'otp.duplicate-phone@example.com', phone, password: 'SecureOtpPass!2026' },
  });
  assert.equal(duplicatePhoneRegistration.status, 409);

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

test('2b1a. Password recovery sends a one-time email OTP, changes password, and revokes old sessions', async () => {
  const email = 'password.recovery@example.com';
  const registered = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/register', {
    method: 'POST', body: { displayName: 'Password Recovery', email, password: 'OldPassword!2026' },
  });
  assert.equal(registered.status, 201);
  const oldToken = registered.data.token;
  const requested = await apiJsonRaw<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
    method: 'POST', body: { email: email.toUpperCase() },
  });
  assert.equal(requested.status, 200);
  assert.equal(requested.data.sent, true);
  const code = latestVerificationCode;
  assert.match(code, /^\d{6}$/);
  const reset = await apiJsonRaw<{ reset: boolean }>('/api/auth/reset-password', {
    method: 'POST', body: { email, code, password: 'NewPassword!2026' },
  });
  assert.equal(reset.status, 200);
  assert.equal(reset.data.reset, true);
  const oldLogin = await apiJsonRaw('/api/auth/login', {
    method: 'POST', body: { email, password: 'OldPassword!2026' },
  });
  assert.equal(oldLogin.status, 401);
  const newLogin = await apiJsonRaw('/api/auth/login', {
    method: 'POST', body: { email, password: 'NewPassword!2026' },
  });
  assert.equal(newLogin.status, 200);
  const revokedSession = await apiJsonRaw('/api/auth/me', { token: oldToken });
  assert.equal(revokedSession.status, 401);
  const reused = await apiJsonRaw('/api/auth/reset-password', {
    method: 'POST', body: { email, code, password: 'AnotherPassword!2026' },
  });
  assert.equal(reused.status, 400, 'a recovery code must be single-use');
});

test('2b1b. Password recovery does not reveal whether an email account exists', async () => {
  const known = await apiJsonRaw('/api/auth/forgot-password', {
    method: 'POST', body: { email: 'nabila.student@example.com' },
  });
  const unknown = await apiJsonRaw('/api/auth/forgot-password', {
    method: 'POST', body: { email: 'no.account@example.com' },
  });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(known.data, unknown.data);
});

test('2b2. OTP consumption rolls back if account activation audit logging fails', async () => {
  const email = 'otp.rollback@example.com';
  const registered = await apiJsonRaw<{ verificationRequired: boolean }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'OTP Rollback', email, password: 'SecureOtpPass!2026' },
  });
  assert.equal(registered.status, 201);
  const code = latestVerificationCode;

  await db.exec(`CREATE TRIGGER fail_otp_activation_audit
    BEFORE INSERT ON activity_logs
    WHEN NEW.actor_email = '${email}'
    BEGIN SELECT RAISE(ABORT, 'simulated audit insert failure'); END`);
  try {
    const failed = await apiJsonRaw('/api/auth/verify-email', {
      method: 'POST', body: { email, code },
    });
    assert.equal(failed.status, 500);

    const pending = await db.get<{ email_verified: number }>(
      'SELECT email_verified FROM users WHERE email = ?', [email]
    );
    const retainedCode = await db.get<{ id: string }>(
      'SELECT id FROM email_verification_codes WHERE email = ?', [email]
    );
    assert.equal(Number(pending?.email_verified), 0, 'failed activation must not verify the account');
    assert.ok(retainedCode, 'failed activation must roll back OTP consumption');
  } finally {
    await db.exec('DROP TRIGGER IF EXISTS fail_otp_activation_audit');
  }

  const retried = await apiJsonRaw<{ verified?: boolean }>('/api/auth/verify-email', {
    method: 'POST', body: { email, code },
  });
  assert.equal(retried.status, 200, 'the same unconsumed OTP should work after the transient failure');
  assert.equal(retried.data.verified, true);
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
    // Clear only the short cooldown so this test isolates the rolling per-email limit.
    await resetPersistentRateLimit(`resend-email-cooldown:${email}`);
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

test('2b. Admin can edit media metadata and cannot delete media referenced by any persisted content', async () => {
  const pngData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1sAAAAASUVORK5CYII=';
  const libraryWithoutPin = await apiJson('/api/media/library', { token: adminToken, skipPinToken: true });
  assert.equal(libraryWithoutPin.status, 403, 'Admin media library listing must require an Admin PIN grant');

  const uploadWithoutPin = await apiJson('/api/media/upload', {
    method: 'POST',
    token: adminToken,
    skipPinToken: true,
    body: {
      folder: 'general',
      filename: 'admin-media-no-pin.png',
      dataUrl: `data:image/png;base64,${pngData}`,
    },
  });
  assert.equal(uploadWithoutPin.status, 403, 'Admin media uploads must require an Admin PIN grant');

  const upload = await apiJson<{ url: string; asset: { name: string; folder: string } }>('/api/media/upload', {
    method: 'POST',
    token: adminToken,
    body: {
      folder: 'general',
      filename: 'admin-media-audit.png',
      dataUrl: `data:image/png;base64,${pngData}`,
    },
  });
  assert.equal(upload.status, 201);
  const filename = path.basename(upload.data.url);
  uploadedFilenames.push(filename);

  const spacedBase64 = pngData.slice(0, 20) + ' \n' + pngData.slice(20);
  const replacementWithWhitespace = await apiJson<{ url: string }>(
    '/api/media/' + encodeURIComponent(filename) + '/replace',
    {
      method: 'PUT',
      token: adminToken,
      body: { dataUrl: `data:image/png;base64,${spacedBase64}` },
    }
  );
  assert.equal(replacementWithWhitespace.status, 200, 'Media replacement should accept whitespace in valid base64 data');
  assert.equal(replacementWithWhitespace.data.url, upload.data.url, 'Replacing an image must preserve its public URL');
  const editWithoutPin = await apiJson('/api/media/' + encodeURIComponent(filename), {
    method: 'PATCH',
    token: adminToken,
    skipPinToken: true,
    body: { name: 'Must not save', folder: 'general' },
  });
  assert.equal(editWithoutPin.status, 403, 'Admin media metadata edits must require an Admin PIN grant');

  const deleteWithoutPin = await apiJson('/api/media/' + encodeURIComponent(filename), {
    method: 'DELETE',
    token: adminToken,
    skipPinToken: true,
  });
  assert.equal(deleteWithoutPin.status, 403, 'Admin media deletion must require an Admin PIN grant');
  assert.ok(fs.existsSync(path.join(ENV.uploadDir, filename)), 'PIN-rejected delete must preserve the media file');
  const originalCourse = await db.get<{ id: string; thumbnail_url: string }>(
    'SELECT id, thumbnail_url FROM courses LIMIT 1'
  );
  const originalStudent = await db.get<{ id: string; avatar_url: string; teacher_document_url: string }>(
    'SELECT id, avatar_url, teacher_document_url FROM users WHERE uid = ?',
    [studentUid]
  );
  const originalLesson = await db.get<{ id: string; video_url: string }>(
    'SELECT id, video_url FROM lessons LIMIT 1'
  );
  assert.ok(originalCourse, 'The integration seed must include a course');
  assert.ok(originalStudent, 'The installer must create the student test account');
  assert.ok(originalLesson, 'The integration seed must include a lesson');

  const assertDeleteBlocked = async (reference: string) => {
    const blocked = await apiJson<{ error: string }>('/api/media/' + encodeURIComponent(filename), {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(blocked.status, 409, `Delete must be blocked while media is referenced by ${reference}`);
    assert.match(blocked.data.error, /still used by website content/i);
    assert.ok(fs.existsSync(path.join(ENV.uploadDir, filename)), 'Referenced media file must remain on disk');
  };

  const admissionId = `media-ref-admission-${Date.now()}`;
  const submissionId = `media-ref-submission-${Date.now()}`;
  try {
    const studentEdit = await apiJson('/api/media/' + encodeURIComponent(filename), {
      method: 'PATCH',
      token: studentToken,
      body: { name: 'Unauthorized edit', folder: 'courses' },
    });
    assert.equal(studentEdit.status, 403);

    const edit = await apiJson<{ asset: { name: string; folder: string; url: string } }>(
      '/api/media/' + encodeURIComponent(filename),
      {
        method: 'PATCH',
        token: adminToken,
        body: { name: 'Updated audit image', folder: 'courses' },
      }
    );
    assert.equal(edit.status, 200);
    assert.equal(edit.data.asset.name, 'Updated audit image');
    assert.equal(edit.data.asset.folder, 'courses');
    assert.equal(edit.data.asset.url, upload.data.url, 'Editing metadata must preserve the stored URL');

    await db.run('UPDATE courses SET thumbnail_url = ? WHERE id = ?', [upload.data.url, originalCourse.id]);
    await assertDeleteBlocked('a course thumbnail');
    await db.run('UPDATE courses SET thumbnail_url = ? WHERE id = ?', [originalCourse.thumbnail_url, originalCourse.id]);

    await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', [upload.data.url, originalStudent.id]);
    await assertDeleteBlocked('a user avatar');
    await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', [originalStudent.avatar_url, originalStudent.id]);

    await db.run('UPDATE users SET teacher_document_url = ? WHERE id = ?', [upload.data.url, originalStudent.id]);
    await assertDeleteBlocked('a teacher verification document');
    await db.run('UPDATE users SET teacher_document_url = ? WHERE id = ?', [originalStudent.teacher_document_url, originalStudent.id]);

    await db.run('UPDATE lessons SET video_url = ? WHERE id = ?', [upload.data.url, originalLesson.id]);
    await assertDeleteBlocked('a lesson video');
    await db.run('UPDATE lessons SET video_url = ? WHERE id = ?', [originalLesson.video_url, originalLesson.id]);

    await db.run(
      'INSERT INTO admission_applications (id, applicant_name, phone, photo_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [admissionId, 'Media Reference Applicant', '+8801700000000', upload.data.url, new Date().toISOString(), new Date().toISOString()]
    );
    await assertDeleteBlocked('an admission application photo');

    await db.run(
      'INSERT INTO assignment_submissions (id, assignment_id, user_id, submission_text, attachment_url, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [submissionId, 'media-reference-assignment', originalStudent.id, 'Media reference regression test', upload.data.url, 'submitted', new Date().toISOString()]
    );
    await assertDeleteBlocked('an assignment attachment');
  } finally {
    await db.run('UPDATE courses SET thumbnail_url = ? WHERE id = ?', [originalCourse.thumbnail_url, originalCourse.id]);
    await db.run('UPDATE users SET avatar_url = ?, teacher_document_url = ? WHERE id = ?', [originalStudent.avatar_url, originalStudent.teacher_document_url, originalStudent.id]);
    await db.run('UPDATE lessons SET video_url = ? WHERE id = ?', [originalLesson.video_url, originalLesson.id]);
    await db.run('DELETE FROM admission_applications WHERE id = ?', [admissionId]);
    await db.run('DELETE FROM assignment_submissions WHERE id = ?', [submissionId]);
  }

  // CMS settings may hold image URLs without a relational database column.
  // Keep the complete original settings document and restore it even if the guard assertion fails.
  const originalSettingsRow = await db.get<{ setting_json: string }>(
    "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
  );
  assert.ok(originalSettingsRow, 'The integration seed must include main site settings');
  const cmsSettings = JSON.parse(originalSettingsRow.setting_json) as Record<string, unknown>;
  try {
    cmsSettings.mediaSafetyRegressionReference = upload.data.url;
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [JSON.stringify(cmsSettings), new Date().toISOString()]
    );
    await assertDeleteBlocked('a homepage/CMS settings image');
  } finally {
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [originalSettingsRow.setting_json, new Date().toISOString()]
    );
  }

  const deleted = await apiJson('/api/media/' + encodeURIComponent(filename), {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleted.status, 200);
  assert.equal(fs.existsSync(path.join(ENV.uploadDir, filename)), false);
});

test('2b1. Admin media replacement preserves the existing URL and requires an Admin PIN', async () => {
  const pngData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1sAAAAASUVORK5CYII=';
  const uploaded = await apiJson<{ url: string }>('/api/media/upload', {
    method: 'POST', token: adminToken,
    body: { folder: 'general', filename: 'media-replace-regression.png', dataUrl: 'data:image/png;base64,' + pngData },
  });
  assert.equal(uploaded.status, 201);
  const filename = path.basename(uploaded.data.url);
  uploadedFilenames.push(filename);
  const withoutPin = await apiJson('/api/media/' + encodeURIComponent(filename) + '/replace', {
    method: 'PUT', token: adminToken, skipPinToken: true,
    body: { dataUrl: 'data:image/png;base64,' + pngData },
  });
  assert.equal(withoutPin.status, 403, 'Replacing an Admin media asset must require an Admin PIN grant');
  assert.ok(fs.existsSync(path.join(ENV.uploadDir, filename)), 'PIN-rejected replacement must preserve the original file');
  const replaced = await apiJson<{ url: string; asset: { url: string } }>('/api/media/' + encodeURIComponent(filename) + '/replace', {
    method: 'PUT', token: adminToken,
    body: { dataUrl: 'data:image/png;base64,' + pngData },
  });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.data.url, uploaded.data.url, 'Replacement must retain the original public URL');
  assert.equal(replaced.data.asset.url, uploaded.data.url, 'Replacement must retain the original Media Library entry');
  const invalidFormat = await apiJson<{ error: string }>('/api/media/' + encodeURIComponent(filename) + '/replace', {
    method: 'PUT', token: adminToken,
    body: { dataUrl: 'data:image/jpeg;base64,' + pngData },
  });
  assert.equal(invalidFormat.status, 400, 'Replacement must reject a binary whose declared format differs from the existing file');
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

  const duplicateReference = await apiJson<{ error: string }>('/api/checkout/submit', {
    method: 'POST',
    token: studentToken,
    body: {
      courseId: 'ielts-band-8-mastery',
      gateway: 'BKASH',
      txId: 'bka99test77',
    },
  });
  assert.equal(duplicateReference.status, 409, 'the same gateway reference must not be accepted twice, even with different letter casing');
  assert.match(duplicateReference.data.error, /already been used/i);
});

test('4. Exam access control blocks unenrolled students and Admin payment verification unlocks active access with hidden correctIndex', async () => {
  const blockedBefore = await apiJson('/api/exams/exam-ielts-diagnostic-1', { token: studentToken });
  assert.equal(blockedBefore.status, 403);

  // Admin overview requires valid x-admin-pin-token
  const adminNoPin = await apiJson('/api/admin/overview', { token: adminToken, skipPinToken: true });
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
  assert.equal(verifyPinRes.status, 200, 'Valid installer PIN should verify: ' + JSON.stringify(verifyPinRes.data));
  assert.equal(verifyPinRes.data.verified, true);
  adminPinToken = verifyPinRes.data.pinToken;

  const overviewAnalytics = await apiJson<{ analytics: { adminCount: number; totalUserCount: number; userRegistrationsByMonth: Array<{ month: string; studentCount: number; teacherCount: number }>; verifiedRevenueByMonth: Array<{ month: string; revenueBdt: number }> } }>(
    '/api/admin/overview', { token: adminToken }
  );
  assert.equal(overviewAnalytics.status, 200);
  assert.ok(overviewAnalytics.data.analytics.adminCount >= 1);
  const expectedTotalUsers = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users');
  assert.equal(overviewAnalytics.data.analytics.totalUserCount, Number(expectedTotalUsers?.total || 0));
  assert.equal(overviewAnalytics.data.analytics.userRegistrationsByMonth.length, 6);
  assert.equal(overviewAnalytics.data.analytics.verifiedRevenueByMonth.length, 6);
  assert.ok(overviewAnalytics.data.analytics.verifiedRevenueByMonth.every((item) => /^\d{4}-\d{2}$/.test(item.month) && Number.isFinite(item.revenueBdt)));
  assert.equal('userOptions' in overviewAnalytics.data, false, 'Admin overview must not return an unbounded user list');
  assert.ok(overviewAnalytics.data.analytics.userRegistrationsByMonth.every((item) => /^\d{4}-\d{2}$/.test(item.month)));

  for (const privatePath of ['/admin-secret?tab=overview', '/student', '/live-classes', '/teacher-studio', '/guardian', '/branch-manager', '/employee', '/classroom', '/teacher', '/verify-cert']) {
    const rejectedPrivatePage = await apiJsonRaw('/api/visitor/track', {
      method: 'POST', body: { path: privatePath },
    });
    assert.equal(rejectedPrivatePage.status, 400, `private route ${privatePath} must never enter public visitor analytics`);
  }
  const rejectedTraversal = await apiJsonRaw('/api/visitor/track', {
    method: 'POST', body: { path: '/../admin' },
  });
  assert.equal(rejectedTraversal.status, 400, 'path traversal must be rejected');

  const trackedPublicPage = await apiJsonRaw('/api/visitor/track', {
    method: 'POST', body: { path: '/courses?campaign=integration-test' },
  });
  assert.equal(trackedPublicPage.status, 204, 'public page views should be accepted without returning visitor identifiers');

  const visitorAnalytics = await apiJson<{
    totalViews: number;
    uniqueVisitors: number;
    todayViews: number;
    todayUniqueVisitors: number;
    popularPages: Array<{ path: string; views: number; uniqueViews: number }>;
    daily: Array<{ date: string; views: number; visitors: number }>;
    monthly: Array<{ month: string; views: number; visitors: number }>;
  }>('/api/admin/visitor-analytics', { token: adminToken });
  assert.equal(visitorAnalytics.status, 200);
  assert.equal(visitorAnalytics.data.totalViews, 1);
  assert.equal(visitorAnalytics.data.todayViews, 1);
  assert.equal(visitorAnalytics.data.uniqueVisitors, 1);
  assert.equal(visitorAnalytics.data.todayUniqueVisitors, 1);
  assert.equal(visitorAnalytics.data.popularPages[0]?.path, '/courses');
  assert.equal(visitorAnalytics.data.popularPages[0]?.views, 1);
  const todayDhaka = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  assert.deepEqual(visitorAnalytics.data.daily.map((item) => item.date), [todayDhaka]);
  assert.ok(visitorAnalytics.data.monthly.every((item) => /^\d{4}-\d{2}$/.test(item.month)));
  assert.match(visitorAnalytics.data.monthly[0]?.month || '', /^\d{4}-\d{2}$/);

  const adminExamNoPin = await apiJson('/api/admin/exams', { token: adminToken, skipPinToken: true });
  assert.equal(adminExamNoPin.status, 403);
  const adminExamDirectory = await apiJson<{ exams: Array<{ id: string; courseId: string; questionCount: number }> }>(
    '/api/admin/exams', { token: adminToken }
  );
  assert.equal(adminExamDirectory.status, 200);
  assert.ok(Array.isArray(adminExamDirectory.data.exams));
  assert.ok(adminExamDirectory.data.exams.some((exam) => exam.id === 'exam-ielts-diagnostic-1'));
  assert.ok(adminExamDirectory.data.exams.every((exam) => Number.isInteger(exam.questionCount) && exam.questionCount >= 0));

  const courseDirectoryNoPin = await apiJson('/api/admin/courses?page=1&limit=5', { token: adminToken, skipPinToken: true });
  assert.equal(courseDirectoryNoPin.status, 403);
  const courseDirectory = await apiJson<{ courses: Array<{ id: string }>; page: number; limit: number; total: number; totalPages: number; categories: string[] }>(
    '/api/admin/courses?page=1&limit=5&catalog=courses&status=published&sort=newest', { token: adminToken }
  );
  assert.equal(courseDirectory.status, 200);
  assert.equal(courseDirectory.data.page, 1);
  assert.equal(courseDirectory.data.limit, 5);
  assert.ok(courseDirectory.data.courses.length <= 5);
  assert.ok(courseDirectory.data.total >= courseDirectory.data.courses.length);
  assert.ok(Array.isArray(courseDirectory.data.categories));
  assert.ok(courseDirectory.data.categories.every((category) => !['Book Store', 'Apparel & T-Shirts', 'Stationery', 'Accessories', 'Other Store Products'].includes(category)));
  const storeProductsExcluded = await apiJson<{ total: number; courses: Array<{ id: string }> }>(
    '/api/admin/courses?page=1&limit=5&catalog=courses&category=Book%20Store', { token: adminToken }
  );
  assert.equal(storeProductsExcluded.status, 200);
  assert.equal(storeProductsExcluded.data.total, 0, 'Course catalogue must exclude Book Store products');
  const invalidCourseDirectory = await apiJson<{ error: string }>(
    '/api/admin/courses?page=0&limit=5', { token: adminToken }
  );
  assert.equal(invalidCourseDirectory.status, 400);
  const liveClassDirectoryId = `admin-directory-${Date.now()}`;
  await db.run(
    'INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    [liveClassDirectoryId, 'Admin directory IELTS speaking clinic', 'Directory Teacher', 'directory-teacher', 'IELTS', 'camp-test', 'Test Branch', 'Jan 1, 2035 · 8:00 PM', '2035-01-01T14:00:00.000Z', 60, 30, 0, 'https://meet.example/admin-directory', new Date().toISOString()]
  );
  const liveClassDirectoryNoPin = await apiJson('/api/admin/live-classes?page=1&limit=5', { token: adminToken, skipPinToken: true });
  assert.equal(liveClassDirectoryNoPin.status, 403);
  const liveClassDirectory = await apiJson<{ liveClasses: Array<{ id: string; title: string }>; page: number; limit: number; total: number; totalPages: number }>(
    '/api/admin/live-classes?page=1&limit=1&search=directory%20IELTS', { token: adminToken }
  );
  assert.equal(liveClassDirectory.status, 200);
  assert.equal(liveClassDirectory.data.page, 1);
  assert.equal(liveClassDirectory.data.limit, 1);
  assert.equal(liveClassDirectory.data.total, 1);
  assert.equal(liveClassDirectory.data.liveClasses[0]?.id, liveClassDirectoryId);
  const invalidLiveClassPage = await apiJson<{ error: string }>('/api/admin/live-classes?page=0&limit=5', { token: adminToken });
  assert.equal(invalidLiveClassPage.status, 400);
  const batchDirectoryNoPin = await apiJson('/api/admin/batches?page=1&limit=5', { token: adminToken, skipPinToken: true });
  assert.equal(batchDirectoryNoPin.status, 403);
  const batchDirectory = await apiJson<{ batches: Array<{ id: string; courseId: string; enrolledCount: number }>; page: number; limit: number; total: number }>(
    '/api/admin/batches?page=1&limit=5', { token: adminToken }
  );
  assert.equal(batchDirectory.status, 200);
  assert.equal(batchDirectory.data.page, 1);
  assert.equal(batchDirectory.data.limit, 5);
  assert.ok(batchDirectory.data.batches.length <= 5);
  assert.ok(batchDirectory.data.total >= batchDirectory.data.batches.length);
  for (const batch of batchDirectory.data.batches) {
    const expectedBatchEnrollments = await db.get<{ total: number | string }>(
      "SELECT COUNT(*) AS total FROM enrollments WHERE batch_id = ? AND status IN ('active', 'completed')",
      [batch.id]
    );
    assert.equal(batch.enrolledCount, Number(expectedBatchEnrollments?.total || 0),
      'batch enrollment count must match all active/completed database records');
  }

  const paymentPage = await apiJson<{
    payments: Array<{ id: string; txId: string }>;
    page: number; limit: number; total: number; totalPages: number;
    totals: {
      verifiedBdt: number; pendingBdt: number; rejectedBdt: number;
      verifiedCount: number; pendingCount: number; rejectedCount: number;
    };
  }>('/api/admin/payments?page=1&limit=10&status=pending&search=BKA99TEST77', { token: adminToken });
  assert.equal(paymentPage.status, 200);
  assert.equal(paymentPage.data.total, 1);
  assert.equal(paymentPage.data.payments[0]?.id, createdPaymentId);
  assert.equal(paymentPage.data.payments[0]?.txId, 'BKA99TEST77');
  assert.equal(paymentPage.data.totals.pendingBdt, 1960);
  assert.equal(paymentPage.data.totals.pendingCount, 1);
  assert.equal(paymentPage.data.totals.verifiedCount, 0);
  assert.equal(paymentPage.data.totals.rejectedCount, 0);
  const allPaymentStatuses = await apiJson<{
    totals: { verifiedBdt: number; pendingBdt: number; rejectedBdt: number };
  }>('/api/admin/payments?page=1&limit=10&status=all&search=BKA99TEST77', { token: adminToken });
  assert.equal(allPaymentStatuses.status, 200);
  assert.deepEqual(paymentPage.data.totals, allPaymentStatuses.data.totals,
    'Status totals must not change when the selected status tab changes');

  const invalidPaymentFilter = await apiJson<{ error: string }>(
    '/api/admin/payments?status=unknown', { token: adminToken }
  );
  assert.equal(invalidPaymentFilter.status, 400);

  const userPage = await apiJson<{
    users: Array<{ uid: string; email: string; role: string }>;
    page: number; limit: number; total: number; totalPages: number;
  }>('/api/admin/users?page=1&limit=1&role=student&search=nabila.student', { token: adminToken });
  assert.equal(userPage.status, 200);
  assert.equal(userPage.data.page, 1);
  assert.equal(userPage.data.limit, 1);
  assert.equal(userPage.data.total, 1);
  assert.equal(userPage.data.users.length, 1);
  assert.equal(userPage.data.users[0]?.email, 'nabila.student@example.com');
  assert.equal(userPage.data.users[0]?.role, 'student');

  const userDirectoryNoPin = await apiJson('/api/admin/users?page=1&limit=1', {
    token: adminToken, skipPinToken: true,
  });
  assert.equal(userDirectoryNoPin.status, 403);
  const invalidUserRole = await apiJson('/api/admin/users?role=super_admin', { token: adminToken });
  assert.equal(invalidUserRole.status, 400);
  const invalidUserPageSize = await apiJson('/api/admin/users?page=1&limit=101', { token: adminToken });
  assert.equal(invalidUserPageSize.status, 400);

  const paymentExport = await fetch(
    `${baseUrl}/api/admin/payments/export.csv?status=pending&search=BKA99TEST77`,
    { headers: { Authorization: `Bearer ${adminToken}`, 'x-admin-pin-token': adminPinToken } }
  );
  assert.equal(paymentExport.status, 200);
  assert.ok((paymentExport.headers.get('content-type') || '').includes('text/csv'));
  const paymentCsv = await paymentExport.text();
  assert.match(paymentCsv, /BKA99TEST77/);
  assert.match(paymentCsv, /\"Transaction ID\",\"Student\",\"Email\"/);

  const exportWithoutPin = await fetch(`${baseUrl}/api/admin/payments/export.csv`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(exportWithoutPin.status, 403);

  // Low-stock threshold changes are Admin-PIN protected, range-validated and audited.
  const inventoryCourseId = 'ielts-band-8-mastery';
  const inventoryCourseBefore = await db.get<{ category: string; low_stock_threshold: number }>(
    'SELECT category, low_stock_threshold FROM courses WHERE id = ?',
    [inventoryCourseId]
  );
  assert.ok(inventoryCourseBefore, 'seed course must exist for the inventory API regression test');
  await db.run("UPDATE courses SET category = 'Book Store' WHERE id = ?", [inventoryCourseId]);
  try {
    const thresholdWithoutPin = await apiJson('/api/admin/courses/' + inventoryCourseId + '/inventory', {
      method: 'PATCH', token: adminToken, skipPinToken: true, body: { lowStockThreshold: 8 },
    });
    assert.equal(thresholdWithoutPin.status, 403);

    const invalidThreshold = await apiJson('/api/admin/courses/' + inventoryCourseId + '/inventory', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { lowStockThreshold: -1 },
    });
    assert.equal(invalidThreshold.status, 400);

    const thresholdAboveMaximum = await apiJson('/api/admin/courses/' + inventoryCourseId + '/inventory', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { lowStockThreshold: 100001 },
    });
    assert.equal(thresholdAboveMaximum.status, 400);
    const fractionalThreshold = await apiJson('/api/admin/courses/' + inventoryCourseId + '/inventory', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { lowStockThreshold: 8.5 },
    });
    assert.equal(fractionalThreshold.status, 400);

    const maximumThreshold = await apiJson<{ courseId: string; lowStockThreshold: number }>(
      '/api/admin/courses/' + inventoryCourseId + '/inventory',
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { lowStockThreshold: 100000 } }
    );
    assert.equal(maximumThreshold.status, 200);
    assert.equal(maximumThreshold.data.lowStockThreshold, 100000);

    const savedThreshold = await apiJson<{ courseId: string; lowStockThreshold: number }>(
      '/api/admin/courses/' + inventoryCourseId + '/inventory',
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { lowStockThreshold: 8 } }
    );
    assert.equal(savedThreshold.status, 200);
    assert.equal(savedThreshold.data.lowStockThreshold, 8);
    const storedThreshold = await db.get<{ low_stock_threshold: number }>(
      'SELECT low_stock_threshold FROM courses WHERE id = ?', [inventoryCourseId]
    );
    assert.equal(Number(storedThreshold?.low_stock_threshold), 8);
    const thresholdLog = await db.get<{ action_type: string; summary: string }>(
      "SELECT action_type, summary FROM activity_logs WHERE action_type = 'store_low_stock_threshold_updated' ORDER BY created_at DESC LIMIT 1"
    );
    assert.equal(thresholdLog?.action_type, 'store_low_stock_threshold_updated');
    assert.match(thresholdLog?.summary || '', /low-stock threshold set to 8/);
  } finally {
    await db.run('UPDATE courses SET category = ?, low_stock_threshold = ? WHERE id = ?', [
      inventoryCourseBefore.category, inventoryCourseBefore.low_stock_threshold, inventoryCourseId,
    ]);
  }

  // Attendance corrections require Admin PIN and create an auditable activity entry.
  const correctionId = 'admin-attendance-correction-regression';
  const correctionDate = new Date().toISOString().slice(0, 10);
  const correctionNextDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const correctionConflictDate = new Date(Date.now() + 172_800_000).toISOString().slice(0, 10);
  await db.run('DELETE FROM attendance_records WHERE id = ?', [correctionId]);
  await db.run(
    'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [correctionId, studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', 'camp-uttara', 'Uttara', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', correctionDate, 'online', 'late', 'test-fixture', new Date().toISOString()]
  );
  await db.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [correctionId]);
  await db.run(
    'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
    [studentUid, 'ielts-band-8-mastery', correctionDate, 'online', correctionId]
  );
  try {
    const correctionWithoutPin = await apiJson('/api/admin/attendance/' + correctionId, {
      method: 'PATCH', token: adminToken, skipPinToken: true, body: { sessionDate: correctionDate, mode: 'online', status: 'present' },
    });
    assert.equal(correctionWithoutPin.status, 403);
    const invalidCorrection = await apiJson('/api/admin/attendance/' + correctionId, {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken,
      body: { sessionDate: 'not-a-date', mode: 'online', status: 'present' },
    });
    assert.equal(invalidCorrection.status, 400);
    const impossibleCalendarDate = await apiJson('/api/admin/attendance/' + correctionId, {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken,
      body: { sessionDate: '2026-02-30', mode: 'online', status: 'present' },
    });
    assert.equal(impossibleCalendarDate.status, 400);
    const corrected = await apiJson<{ id: string; status: string }>('/api/admin/attendance/' + correctionId, {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken,
      body: { sessionDate: correctionNextDate, mode: 'offline', status: 'present' },
    });
    assert.equal(corrected.status, 200);
    assert.equal(corrected.data.status, 'present');
    const correctionLog = await db.get<{ action_type: string; summary: string }>(
      "SELECT action_type, summary FROM activity_logs WHERE action_type = 'attendance_record_corrected' ORDER BY created_at DESC LIMIT 1"
    );
    assert.equal(correctionLog?.action_type, 'attendance_record_corrected');
    assert.match(correctionLog?.summary || '', new RegExp(correctionId));
    const updatedDedupKey = await db.get<{ session_date: string; mode: string; record_id: string }>(
      'SELECT session_date, mode, record_id FROM attendance_dedup_keys WHERE record_id = ?',
      [correctionId]
    );
    assert.equal(updatedDedupKey?.session_date, correctionNextDate, 'editing the session date must update the dedup key');
    assert.equal(updatedDedupKey?.mode, 'offline', 'editing the mode must update the dedup key');
    assert.equal(updatedDedupKey?.record_id, correctionId);
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['admin-attendance-conflict-regression', studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', 'camp-uttara', 'Uttara', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', correctionConflictDate, 'online', 'present', 'test-fixture', new Date().toISOString()]
    );
    await db.run(
      'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
      [studentUid, 'ielts-band-8-mastery', correctionConflictDate, 'online', 'admin-attendance-conflict-regression']
    );
    const duplicateCorrection = await apiJson<{ error: string }>('/api/admin/attendance/' + correctionId, {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken,
      body: { sessionDate: correctionConflictDate, mode: 'online', status: 'absent' },
    });
    assert.equal(duplicateCorrection.status, 409, 'an edit must not collide with another student/course/session dedup key');
    const unchangedAfterConflict = await db.get<{ session_date: string; mode: string; status: string }>(
      'SELECT session_date, mode, status FROM attendance_records WHERE id = ?',
      [correctionId]
    );
    assert.deepEqual(unchangedAfterConflict, { session_date: correctionNextDate, mode: 'offline', status: 'present' });

  } finally {
    await db.run('DELETE FROM attendance_dedup_keys WHERE record_id IN (?, ?)', [correctionId, 'admin-attendance-conflict-regression']);
    await db.run('DELETE FROM attendance_records WHERE id IN (?, ?)', [correctionId, 'admin-attendance-conflict-regression']);
  }

  // Admin attendance period filters are inclusive, PIN-protected and reject invalid ranges.
  const periodRecordIds = ['attendance-period-start-' + crypto.randomUUID(), 'attendance-period-end-' + crypto.randomUUID()];
  const periodDates = ['2099-01-10', '2099-01-11'];
  for (let index = 0; index < periodRecordIds.length; index += 1) {
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [periodRecordIds[index], studentUid, 'Attendance Period Test', 'attendance-period@example.com', 'camp-uttara', 'Uttara', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', periodDates[index], 'offline', index === 0 ? 'present' : 'late', 'test-fixture', new Date().toISOString()]
    );
  }
  try {
    const periodWithoutPin = await apiJson('/api/admin/attendance?fromDate=2099-01-10&toDate=2099-01-11', {
      token: adminToken, skipPinToken: true,
    });
    assert.equal(periodWithoutPin.status, 403, 'attendance period reports must retain the Admin PIN requirement');

    const inclusivePeriod = await apiJson<{
      attendance: Array<{ id: string; sessionDate: string }>;
      total: number;
      summary: { total: number; present: number; late: number };
    }>('/api/admin/attendance?fromDate=2099-01-10&toDate=2099-01-11&page=1&limit=100', { token: adminToken });
    assert.equal(inclusivePeriod.status, 200);
    assert.equal(inclusivePeriod.data.total, 2, 'both range endpoints must be included');
    assert.equal(inclusivePeriod.data.summary.total, 2, 'summary totals must use the same date range');
    assert.deepEqual(new Set(inclusivePeriod.data.attendance.map((item) => item.id)), new Set(periodRecordIds));

    const endDateOnly = await apiJson<{ attendance: Array<{ id: string }>; total: number; summary: { total: number; late: number } }>(
      '/api/admin/attendance?fromDate=2099-01-11&toDate=2099-01-11&page=1&limit=100', { token: adminToken }
    );
    assert.equal(endDateOnly.status, 200);
    assert.equal(endDateOnly.data.total, 1);
    assert.equal(endDateOnly.data.attendance[0]?.id, periodRecordIds[1]);
    assert.equal(endDateOnly.data.summary.late, 1);

    const impossiblePeriodDate = await apiJson<{ error: string }>(
      '/api/admin/attendance?fromDate=2099-02-30', { token: adminToken }
    );
    assert.equal(impossiblePeriodDate.status, 400, 'impossible calendar dates must be rejected');

    const reversedPeriod = await apiJson<{ error: string }>(
      '/api/admin/attendance?fromDate=2099-01-11&toDate=2099-01-10', { token: adminToken }
    );
    assert.equal(reversedPeriod.status, 400, 'a start date after the end date must be rejected');
  } finally {
    await db.run('DELETE FROM attendance_records WHERE id IN (?, ?)', periodRecordIds);
  }

  // Payment verification notes reject non-text values and oversized payloads before persistence.
  const invalidVerificationNoteType = await apiJson<{ error: string }>(
    `/api/admin/payments/${createdPaymentId}/verify`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'verified', note: 12345 } }
  );
  assert.equal(invalidVerificationNoteType.status, 400);
  const oversizedVerificationNote = await apiJson<{ error: string }>(
    `/api/admin/payments/${createdPaymentId}/verify`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'verified', note: 'x'.repeat(1001) } }
  );
  assert.equal(oversizedVerificationNote.status, 400);
  const validVerificationNoteBoundary = await apiJson<{ id: string; status: string }>(
    `/api/admin/payments/${createdPaymentId}/verify`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'verified', note: 'x'.repeat(1000) } }
  );
  assert.equal(validVerificationNoteBoundary.status, 200);
  assert.equal(validVerificationNoteBoundary.data.status, 'verified');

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

  // Repeating the same decision is idempotent and must not duplicate ledger rows.
  const repeatedApproval = await apiJson<{ status: string; unchanged?: boolean }>(
    `/api/admin/payments/${createdPaymentId}/verify`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'verified', note: 'Repeated approval' } }
  );
  assert.equal(repeatedApproval.status, 200);
  assert.equal(repeatedApproval.data.unchanged, true);
  const paymentAfterRepeat = await db.get<{ status: string }>(
    'SELECT status FROM payment_transactions WHERE id = ?', [createdPaymentId]
  );
  assert.equal(paymentAfterRepeat?.status, 'verified');
  const feeLedgerRows = await db.get<{ total: number }>(
    'SELECT COUNT(*) AS total FROM student_fee_ledger WHERE payment_id = ?', [createdPaymentId]
  );
  assert.equal(Number(feeLedgerRows?.total || 0), 1, 'repeated approval must not duplicate the fee ledger entry');

  const refundRequest = await apiJson<{ refund: { id: string; amountBdt: number; status: string; txId: string } }>(
    `/api/admin/payments/${createdPaymentId}/refunds`,
    { method: 'POST', token: adminToken, pinToken: adminPinToken, body: { amountBdt: 1500, reason: 'Duplicate payment review' } }
  );
  assert.equal(refundRequest.status, 201);
  assert.equal(refundRequest.data.refund.status, 'requested');
  assert.equal(refundRequest.data.refund.amountBdt, 1500);
  assert.equal(refundRequest.data.refund.txId, 'BKA99TEST77');
  const overRefundRequest = await apiJson<{ error: string }>(
    `/api/admin/payments/${createdPaymentId}/refunds`,
    { method: 'POST', token: adminToken, pinToken: adminPinToken, body: { amountBdt: 500, reason: 'Exceeds remaining balance' } }
  );
  assert.equal(overRefundRequest.status, 409, 'requested refunds must reserve the refundable balance');
  const refundList = await apiJson<{ refunds: Array<{ id: string; status: string }>; total: number }>(
    '/api/admin/refunds?status=requested&search=BKA99TEST77',
    { token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(refundList.status, 200);
  assert.ok(refundList.data.refunds.some((item) => item.id === refundRequest.data.refund.id));
  const approveRefund = await apiJson<{ refund: { status: string } }>(
    `/api/admin/refunds/${refundRequest.data.refund.id}/status`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', note: 'Approved after review' } }
  );
  assert.equal(approveRefund.status, 200);
  assert.equal(approveRefund.data.refund.status, 'approved');
  const paidRefund = await apiJson<{ refund: { status: string; paidAt: string } }>(
    `/api/admin/refunds/${refundRequest.data.refund.id}/status`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'paid', note: 'Manual payout confirmed', payoutReference: 'REFUND-TXN-2027-001' } }
  );
  assert.equal(paidRefund.status, 200);
  assert.equal(paidRefund.data.refund.status, 'paid');
  assert.ok(paidRefund.data.refund.paidAt);
  const duplicateRefundTransition = await apiJson<{ error: string }>(
    `/api/admin/refunds/${refundRequest.data.refund.id}/status`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved' } }
  );
  assert.equal(duplicateRefundTransition.status, 409, 'paid refunds must not be transitioned back to approved');

  const idCardRegisterBlocked = await apiJson('/api/admin/student-id-cards', { token: adminToken, skipPinToken: true });
  assert.equal(idCardRegisterBlocked.status, 403);
  const idCardRegister = await apiJson<{ cards: Array<{ studentId: string; courseId: string; verifyUrl: string }> }>(
    '/api/admin/student-id-cards',
    { token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(idCardRegister.status, 200);
  const adminIssuedCard = idCardRegister.data.cards.find((card) => card.studentId === studentUid && card.courseId === 'ielts-band-8-mastery');
  assert.ok(adminIssuedCard, 'Admin register must include the approved student course card');

  const idCard = await apiJson<{
    issued: boolean;
    student: { studentId: string; name: string };
    cards: Array<{ enrollmentId: string; courseId: string; courseName: string; status: string; verifyUrl: string }>;
  }>('/api/student/id-card', { token: studentToken });
  assert.equal(idCard.status, 200);
  assert.equal(idCard.data.issued, true);
  assert.equal(idCard.data.student.studentId, studentUid);
  const issuedCard = idCard.data.cards.find((card) => card.courseId === 'ielts-band-8-mastery');
  assert.ok(issuedCard, 'approved enrollment must have an issued card');
  assert.equal(adminIssuedCard!.verifyUrl, issuedCard.verifyUrl, 'Admin print QR must encode the same signed verification URL issued to the student');
  const verificationUrl = new URL(issuedCard.verifyUrl);
  const verificationPath = `${verificationUrl.pathname}${verificationUrl.search}`;
  const verifiedCard = await apiJson<{ valid: boolean; studentName: string; courseName: string }>(verificationPath);
  assert.equal(verifiedCard.status, 200);
  assert.equal(verifiedCard.data.valid, true);
  assert.equal(verifiedCard.data.studentName, 'Nabila Rahman');
  assert.equal(verifiedCard.data.courseName, issuedCard.courseName, 'QR verification must identify the exact enrolled course');
  assert.deepEqual(
    Object.keys(verifiedCard.data).sort(),
    ['courseName', 'institution', 'status', 'studentName', 'valid'].sort(),
    'Public QR verification must expose only the minimal identity fields and must never leak email, phone, branch, or photo data'
  );
  const tamperedVerification = await apiJson(verificationPath.replace(/sig=[^&]+/, 'sig=' + '0'.repeat(64)));
  assert.equal(tamperedVerification.status, 403);

  const suspendCardEnrollment = await apiJson(
    `/api/admin/enrollments/${encodeURIComponent(issuedCard.enrollmentId)}`,
    { method: 'PATCH', body: { status: 'suspended' }, token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(suspendCardEnrollment.status, 200);
  const suspendedCardVerification = await apiJson<{ valid: boolean; status: string }>(verificationPath);
  assert.equal(suspendedCardVerification.status, 404);
  assert.equal(suspendedCardVerification.data.valid, false);
  const restoreCardEnrollment = await apiJson(
    `/api/admin/enrollments/${encodeURIComponent(issuedCard.enrollmentId)}`,
    { method: 'PATCH', body: { status: 'active' }, token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(restoreCardEnrollment.status, 200);

  const idCardUnauthenticated = await apiJson('/api/student/id-card');
  assert.equal(idCardUnauthenticated.status, 401);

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

  const invalidOption = await apiJson('/api/exams/exam-ielts-diagnostic-1/submit', {
    method: 'POST', token: studentToken, body: { answers: { [examOpen.data.exam.questions[0].id]: 999 } },
  });
  assert.equal(invalidOption.status, 400, 'The API must reject option indexes outside the question options.');

  const foreignQuestion = await apiJson('/api/exams/exam-ielts-diagnostic-1/submit', {
    method: 'POST', token: studentToken, body: { answers: { 'question-from-another-exam': 1 } },
  });
  assert.equal(foreignQuestion.status, 400, 'The API must reject answers for questions outside this exam.');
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
  const enrollment = await db.get<{ status: string }>(
    "SELECT status FROM enrollments WHERE user_id = ? AND course_id = ?",
    [studentUid, 'ielts-band-8-mastery']
  );
  assert.ok(enrollment, 'checkout fixture must create the student course enrollment');
  await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ? AND course_id = ?", [studentUid, 'ielts-band-8-mastery']);
  const rosterWithoutPin = await apiJson('/api/admin/attendance/roster?courseId=ielts-band-8-mastery', { token: adminToken, skipPinToken: true });
  assert.equal(rosterWithoutPin.status, 403, 'attendance roster must remain protected by the Admin PIN');
  const roster = await apiJson<{ course: { id: string }; students: Array<{ uid: string; email: string }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>(`/api/admin/attendance/roster?courseId=ielts-band-8-mastery&page=1&limit=100`, { token: adminToken });
  assert.equal(roster.status, 200);
  assert.equal(roster.data.course.id, 'ielts-band-8-mastery');
  assert.ok(roster.data.students.some((student) => student.uid === studentUid && student.email === 'nabila.student@example.com'));
  assert.ok(roster.data.total >= 1);
  assert.equal(roster.data.page, 1);
  assert.equal(roster.data.limit, 100);
  assert.equal(roster.data.totalPages, 1);
  assert.equal(roster.data.hasMore, false);
  const searchedRoster = await apiJson<{ students: Array<{ uid: string }>; total: number; page: number; limit: number; hasMore: boolean }>(
    `/api/admin/attendance/roster?courseId=ielts-band-8-mastery&page=1&limit=1&search=${encodeURIComponent('nabila.student@example.com')}`,
    { token: adminToken }
  );
  assert.equal(searchedRoster.status, 200);
  assert.equal(searchedRoster.data.total, 1);
  assert.equal(searchedRoster.data.students[0]?.uid, studentUid);
  assert.equal(searchedRoster.data.hasMore, false);
  const firstRosterPage = await apiJson<{ students: Array<{ uid: string }>; total: number; page: number; limit: number; totalPages: number; hasMore: boolean }>(
    '/api/admin/attendance/roster?courseId=ielts-band-8-mastery&page=1&limit=1',
    { token: adminToken }
  );
  assert.equal(firstRosterPage.status, 200);
  assert.equal(firstRosterPage.data.page, 1);
  assert.equal(firstRosterPage.data.limit, 1);
  assert.equal(firstRosterPage.data.totalPages, Math.max(1, firstRosterPage.data.total));
  if (firstRosterPage.data.hasMore) {
    const secondRosterPage = await apiJson<{ students: Array<{ uid: string }>; page: number }>(
      '/api/admin/attendance/roster?courseId=ielts-band-8-mastery&page=2&limit=1',
      { token: adminToken }
    );
    assert.equal(secondRosterPage.status, 200);
    assert.equal(secondRosterPage.data.page, 2);
    assert.notEqual(secondRosterPage.data.students[0]?.uid, firstRosterPage.data.students[0]?.uid);
  }
  const studentCoursesWithoutPin = await apiJson('/api/admin/attendance/student-courses?userId=' + encodeURIComponent(studentUid), { token: adminToken, skipPinToken: true });
  assert.equal(studentCoursesWithoutPin.status, 403, 'student course lookup must remain protected by the Admin PIN');
  const studentCourses = await apiJson<{ courseIds: string[] }>('/api/admin/attendance/student-courses?userId=' + encodeURIComponent(studentUid), { token: adminToken });
  assert.equal(studentCourses.status, 200);
  assert.ok(studentCourses.data.courseIds.includes('ielts-band-8-mastery'), 'per-student course lookup must not depend on the overview enrollment page limit');
  try {
    const result = await apiJson<{ error: string }>('/api/learning/complete-lesson', {
      method: 'POST',
      token: studentToken,
      body: { courseId: 'ielts-band-8-mastery', lessonId: foreignLesson.id },
    });
    assert.equal(result.status, 404, 'An enrolled student using a foreign lesson must receive 404: ' + JSON.stringify(result.data));
    assert.match(result.data.error, /not found in this course/i);
  } finally {
    await db.run("UPDATE enrollments SET status = ? WHERE user_id = ? AND course_id = ?", [enrollment.status, studentUid, 'ielts-band-8-mastery']);
  }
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
  await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ? AND course_id = ?", [studentUid, 'ielts-band-8-mastery']);
  const hybridAttendance = await apiJson('/api/branch/attendance', {
    method: 'POST', token: adminToken,
    body: { studentEmail: 'nabila.student@example.com', courseTitle: course.title, sessionDate, mode: 'hybrid', status: 'present' },
  });
  assert.equal(hybridAttendance.status, 200, 'hybrid attendance must be accepted');
  const excusedAttendance = await apiJson('/api/branch/attendance', {
    method: 'POST', token: adminToken,
    body: { studentEmail: 'nabila.student@example.com', courseTitle: course.title, sessionDate, mode: 'online', status: 'excused' },
  });
  assert.equal(excusedAttendance.status, 200, 'excused attendance must be accepted');
  const malformedMode = await apiJson('/api/branch/attendance', {
    method: 'POST', token: adminToken,
    body: { studentEmail: 'nabila.student@example.com', courseTitle: course.title, sessionDate, mode: 'onsite', status: 'present' },
  });
  assert.equal(malformedMode.status, 400, 'unsupported attendance modes must be rejected instead of silently converted');
  const malformedStatus = await apiJson('/api/branch/attendance', {
    method: 'POST', token: adminToken,
    body: { studentEmail: 'nabila.student@example.com', courseTitle: course.title, sessionDate, mode: 'online', status: 'holiday' },
  });
  assert.equal(malformedStatus.status, 400, 'unsupported attendance statuses must be rejected instead of silently converted');
  const malformedTypes = await apiJson('/api/branch/attendance', {
    method: 'POST', token: adminToken,
    body: { studentEmail: { value: 'nabila.student@example.com' }, courseTitle: course.title, sessionDate, mode: 'online', status: 'present' },
  });
  assert.equal(malformedTypes.status, 400, 'non-string attendance fields must return validation errors, not server errors');
  const enrollment = await db.get<{ status: string }>(
    "SELECT status FROM enrollments WHERE user_id = ? AND course_id = ?",
    [studentUid, 'ielts-band-8-mastery']
  );
  assert.ok(enrollment, 'checkout fixture must create the student course enrollment');
  await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ? AND course_id = ?", [studentUid, 'ielts-band-8-mastery']);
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
      courseId: 'ielts-band-8-mastery',
      courseTitle: course.title + ' (previous title)',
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
  // Preserve attendance evidence while restoring pending checkout until payment is verified.
  await db.run("UPDATE enrollments SET status = ? WHERE user_id = ? AND course_id = ?", [enrollment.status, studentUid, 'ielts-band-8-mastery']);
});

test('4b1. Admin can record attendance for an inactive registered student account', async () => {
  const user = await db.get<{ active: number }>(
    'SELECT active FROM users WHERE uid = ?',
    [studentUid]
  );
  const enrollment = await db.get<{ status: string }>(
    'SELECT status FROM enrollments WHERE user_id = ? AND course_id = ?',
    [studentUid, 'ielts-band-8-mastery']
  );
  const course = await db.get<{ title: string }>(
    'SELECT title FROM courses WHERE id = ?',
    ['ielts-band-8-mastery']
  );
  assert.ok(user, 'Expected the registered student fixture');
  assert.ok(enrollment, 'Expected the student course enrollment fixture');
  assert.ok(course?.title, 'Expected the enrolled IELTS course');

  const sessionDate = '2001-01-01';
  await db.run(
    'DELETE FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
    [studentUid, 'ielts-band-8-mastery', sessionDate, 'offline']
  );
  await db.run(
    'DELETE FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ?',
    [studentUid, 'ielts-band-8-mastery', sessionDate, 'offline']
  );

  try {
    await db.run('UPDATE users SET active = 0 WHERE uid = ?', [studentUid]);
    await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ? AND course_id = ?", [studentUid, 'ielts-band-8-mastery']);
    const result = await apiJson<{ recorded: boolean; status: string }>('/api/branch/attendance', {
      method: 'POST',
      token: adminToken,
      body: {
        studentEmail: 'nabila.student@example.com',
        courseTitle: course.title,
        sessionDate,
        mode: 'offline',
        status: 'present',
      },
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.recorded, true);
    assert.equal(result.data.status, 'present');
  } finally {
    await db.run(
      'DELETE FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
      [studentUid, 'ielts-band-8-mastery', sessionDate, 'offline']
    );
    await db.run(
      'DELETE FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ?',
      [studentUid, 'ielts-band-8-mastery', sessionDate, 'offline']
    );
    await db.run('UPDATE users SET active = ? WHERE uid = ?', [user.active, studentUid]);
    await db.run('UPDATE enrollments SET status = ? WHERE user_id = ? AND course_id = ?', [enrollment.status, studentUid, 'ielts-band-8-mastery']);
  }
});

test('4b2. Student overview preserves hybrid and excused attendance values', async () => {
  const ids = ['student-overview-hybrid-regression', 'student-overview-excused-regression'];
  const now = new Date().toISOString();
  try {
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [ids[0], studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', 'camp-uttara', 'Uttara', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', now.slice(0, 10), 'hybrid', 'excused', 'test-fixture', now]
    );
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [ids[1], studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', 'camp-uttara', 'Uttara', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', now.slice(0, 10), 'offline', 'excused', 'test-fixture', now]
    );
    const overview = await apiJson<{ attendance: Array<{ id: string; mode: string; status: string }> }>('/api/student/overview', { token: studentToken });
    assert.equal(overview.status, 200);
    assert.deepEqual(overview.data.attendance.filter((item) => ids.includes(item.id)).map(({ id, mode, status }) => ({ id, mode, status })).sort((a, b) => a.id.localeCompare(b.id)), [
      { id: ids[1], mode: 'offline', status: 'excused' },
      { id: ids[0], mode: 'hybrid', status: 'excused' },
    ]);
  } finally {
    await db.run('DELETE FROM attendance_records WHERE id IN (?, ?)', ids);
  }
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

  const adminAssignedClass = await apiJson<{ liveClass: { id: string; instructorId: string; instructorName: string } }>('/api/teacher/live-classes', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Admin assigned teacher live class',
      instructorId: login.data.user.uid,
      meetingLink: 'https://meet.example/admin-assigned-teacher',
      classMode: 'external',
    },
  });
  assert.equal(adminAssignedClass.status, 201);
  assert.equal(adminAssignedClass.data.liveClass.instructorId, login.data.user.uid);
  assert.equal(adminAssignedClass.data.liveClass.instructorName, login.data.user.displayName);
  const adminUpdatedAssignedClass = await apiJson<{ liveClass: { id: string; title: string; instructorId: string; instructorName: string; scheduledIso: string; durationMinutes: number } }>(`/api/teacher/live-classes/${adminAssignedClass.data.liveClass.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      title: 'Admin updated assigned teacher live class',
      instructorId: login.data.user.uid,
      scheduledAtLabel: 'Updated admin schedule',
      scheduledIso: '2030-02-01T12:00:00.000Z',
      durationMinutes: 75,
    },
  });
  assert.equal(adminUpdatedAssignedClass.status, 200);
  assert.equal(adminUpdatedAssignedClass.data.liveClass.id, adminAssignedClass.data.liveClass.id);
  assert.equal(adminUpdatedAssignedClass.data.liveClass.title, 'Admin updated assigned teacher live class');
  assert.equal(adminUpdatedAssignedClass.data.liveClass.instructorId, login.data.user.uid);
  assert.equal(adminUpdatedAssignedClass.data.liveClass.instructorName, login.data.user.displayName);
  assert.equal(adminUpdatedAssignedClass.data.liveClass.scheduledIso, '2030-02-01T12:00:00.000Z');
  assert.equal(adminUpdatedAssignedClass.data.liveClass.durationMinutes, 75);

  const adminInvalidDurationUpdate = await apiJson(`/api/teacher/live-classes/${adminAssignedClass.data.liveClass.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { durationMinutes: 600 },
  });
  assert.equal(adminInvalidDurationUpdate.status, 400, 'Admin API must enforce the same 15–240 minute duration limit.');

  const teacherSeesAdminAssignedClass = await apiJson<{ liveClasses: Array<{ id: string }> }>('/api/teacher/overview', {
    token: login.data.token,
  });
  assert.ok(teacherSeesAdminAssignedClass.data.liveClasses.some((item) => item.id === adminAssignedClass.data.liveClass.id));
  const deleteAdminAssignedClass = await apiJson('/api/teacher/live-classes/' + adminAssignedClass.data.liveClass.id, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleteAdminAssignedClass.status, 200);

  const updatedLiveClass = await apiJson<{ liveClass: { title: string; scheduledIso: string; durationMinutes: number } }>(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}`, {
    method: 'PUT',
    token: login.data.token,
    body: {
      title: 'Updated teacher ownership test',
      scheduledAtLabel: 'Tomorrow evening',
      scheduledIso: '2030-01-01T12:00:00.000Z',
      durationMinutes: 90,
    },
  });
  assert.equal(updatedLiveClass.status, 200);
  assert.equal(updatedLiveClass.data.liveClass.title, 'Updated teacher ownership test');
  assert.equal(updatedLiveClass.data.liveClass.scheduledIso, '2030-01-01T12:00:00.000Z');
  assert.equal(updatedLiveClass.data.liveClass.durationMinutes, 90);

  const pastScheduleUpdate = await apiJson(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}`, {
    method: 'PUT',
    token: login.data.token,
    body: { scheduledIso: '2020-01-01T12:00:00.000Z' },
  });
  assert.equal(pastScheduleUpdate.status, 400, 'Staff API must reject past class schedules');

  const invalidDurationUpdate = await apiJson(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}`, {
    method: 'PUT',
    token: login.data.token,
    body: { durationMinutes: 600 },
  });
  assert.equal(invalidDurationUpdate.status, 400, 'Staff API must enforce the same 15–240 minute duration limit as the app');

  const invalidScheduleUpdate = await apiJson(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}`, {
    method: 'PUT',
    token: login.data.token,
    body: { scheduledIso: 'not-a-date' },
  });
  assert.equal(invalidScheduleUpdate.status, 400, 'Staff API must reject invalid schedule timestamps');

  const toggleOwnLiveClass = await apiJson<{ active: boolean }>(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}/toggle`, {
    method: 'PATCH',
    token: login.data.token,
  });
  assert.equal(toggleOwnLiveClass.status, 200);
  assert.equal(toggleOwnLiveClass.data.active, true);

  // A matching display name must never grant ownership of another account's class.
  await db.run(
    "UPDATE live_classes SET instructor_id = 'another-teacher-uid', instructor_name = ? WHERE id = ?",
    [login.data.user.displayName, createdLiveClass.data.liveClass.id]
  );
  const toggleForeignLiveClass = await apiJson(`/api/teacher/live-classes/${createdLiveClass.data.liveClass.id}/toggle`, {
    method: 'PATCH',
    token: login.data.token,
  });
  assert.equal(toggleForeignLiveClass.status, 403);

  const teacherOverviewAfterOwnershipChange = await apiJson<{ liveClasses: Array<{ id: string }> }>('/api/teacher/overview', {
    token: login.data.token,
  });
  assert.equal(teacherOverviewAfterOwnershipChange.status, 200);
  assert.ok(!teacherOverviewAfterOwnershipChange.data.liveClasses.some((item) => item.id === createdLiveClass.data.liveClass.id));

  const deletableLiveClass = await apiJson<{ liveClass: { id: string } }>('/api/teacher/live-classes', {
    method: 'POST',
    token: login.data.token,
    body: { title: 'Safe deletion test', meetingLink: 'https://meet.example/safe-delete-test' },
  });
  assert.equal(deletableLiveClass.status, 201);
  const activateBeforeDelete = await apiJson<{ active: boolean }>(`/api/teacher/live-classes/${deletableLiveClass.data.liveClass.id}/toggle`, {
    method: 'PATCH',
    token: login.data.token,
  });
  assert.equal(activateBeforeDelete.status, 200);
  assert.equal(activateBeforeDelete.data.active, true);
  const blockedActiveDelete = await apiJson(`/api/teacher/live-classes/${deletableLiveClass.data.liveClass.id}`, {
    method: 'DELETE',
    token: login.data.token,
  });
  assert.equal(blockedActiveDelete.status, 409, 'Active classes must not be deleted');
  const deactivateBeforeDelete = await apiJson<{ active: boolean }>(`/api/teacher/live-classes/${deletableLiveClass.data.liveClass.id}/toggle`, {
    method: 'PATCH',
    token: login.data.token,
  });
  assert.equal(deactivateBeforeDelete.status, 200);
  assert.equal(deactivateBeforeDelete.data.active, false);
  const deletedLiveClass = await apiJson<{ deleted: string }>(`/api/teacher/live-classes/${deletableLiveClass.data.liveClass.id}`, {
    method: 'DELETE',
    token: login.data.token,
  });
  assert.equal(deletedLiveClass.status, 200);
  assert.equal(deletedLiveClass.data.deleted, deletableLiveClass.data.liveClass.id);
  const repeatedDelete = await apiJson(`/api/teacher/live-classes/${deletableLiveClass.data.liveClass.id}`, {
    method: 'DELETE',
    token: login.data.token,
  });
  assert.equal(repeatedDelete.status, 404);

  const adminForeignExam = await apiJson<{ id: string }>('/api/exams', {
    method: 'POST',
    token: adminToken,
    body: { courseId: foreignCourseId, title: 'Admin-managed foreign exam' },
  });
  assert.equal(adminForeignExam.status, 201);
  const adminForeignAssignment = await apiJson<{ id: string }>('/api/assignments', {
    method: 'POST',
    token: adminToken,
    body: { courseId: foreignCourseId, lessonId: 'foreign-private-lesson', title: 'Admin-managed foreign assignment', instructions: 'Test grading access' },
  });
  assert.equal(adminForeignAssignment.status, 201);
  const adminAssignmentList = await apiJson<{ assignments: Array<{ id: string; lessonId: string | null; lessonTitle: string }> }>(
    '/api/courses/' + foreignCourseId + '/assignments',
    { token: adminToken }
  );
  assert.equal(adminAssignmentList.status, 200);
  assert.ok(adminAssignmentList.data.assignments.some((item) =>
    item.id === adminForeignAssignment.data.id &&
    item.lessonId === 'foreign-private-lesson' &&
    item.lessonTitle === 'Private Lesson'
  ));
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
    batches: Array<{ id: string; courseId: string; active: boolean }>;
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
  assert.ok(overview.data.batches.every((batch) => ownedCourseIds.has(batch.courseId)), 'Teacher Studio must only expose batches for assigned courses');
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

test('4d1. Guardian workspace returns linked student attendance, payments and upcoming class data', async () => {
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const courseId = 'ielts-band-8-mastery';
  await db.run(
    'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['guardian-workspace-attendance-1', studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', 'camp-uttara', 'Uttara', courseId, 'IELTS Band 8 Mastery', now.slice(0, 10), 'offline', 'late', 'test-fixture', now]
  );
  await db.run(
    'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, coupon_code, discount_percent, status, verification_note, branch_id, created_at, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['guardian-workspace-payment-1', 'GDN-WORKSPACE-001', studentUid, 'Nabila Rahman', 'nabila.student@alomsenglishcenter.com', '01700000000', courseId, 'IELTS Band 8 Mastery', 'bKash', 1500, 1500, '', 0, 'verified', '', 'camp-uttara', now, now]
  );
  await db.run(
    "INSERT OR IGNORE INTO enrollments (id, user_id, course_id, enrolled_at, status) VALUES (?, ?, ?, ?, 'active')",
    ['guardian-workspace-enrollment-1', studentUid, courseId, now]
  );
  await db.run(
    'INSERT INTO live_classes (id, title, instructor_name, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at, course_id, batch_id, class_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['guardian-workspace-live-1', 'Guardian Workspace Test Class', 'Test Teacher', 'IELTS', 'camp-uttara', 'Uttara', 'Tomorrow', future, 60, 30, 0, 'https://example.test/live', 1, now, courseId, null, 'external']
  );

  try {
    const token = signSessionToken('guardian-test-1', 'guardian');
    const workspace = await apiJson<{
      attendance: Array<{ id: string; studentId: string; status: string }>;
      payments: Array<{ id: string; userId: string; txId: string }>;
      liveClasses: Array<{ id: string; studentIds: string[]; meetingLink?: string }>;
      notices: unknown[];
    }>('/api/guardian/workspace', { token });
    assert.equal(workspace.status, 200);
    assert.ok(workspace.data.attendance.some((item) => item.id === 'guardian-workspace-attendance-1' && item.studentId === studentUid && item.status === 'late'));
    assert.ok(workspace.data.payments.some((item) => item.id === 'guardian-workspace-payment-1' && item.userId === studentUid && item.txId === 'GDN-WORKSPACE-001'));
    const liveClass = workspace.data.liveClasses.find((item) => item.id === 'guardian-workspace-live-1');
    assert.ok(liveClass);
    assert.ok(liveClass.studentIds.includes(studentUid));
    assert.equal(liveClass.meetingLink, undefined, 'guardian schedule must not expose student classroom join links');
  } finally {
    await db.run('DELETE FROM live_classes WHERE id = ?', ['guardian-workspace-live-1']);
    await db.run('DELETE FROM payment_transactions WHERE id = ?', ['guardian-workspace-payment-1']);
    await db.run('DELETE FROM attendance_records WHERE id = ?', ['guardian-workspace-attendance-1']);
    await db.run('DELETE FROM enrollments WHERE id = ?', ['guardian-workspace-enrollment-1']);
  }
});


test('4e. Guardian and branch-manager portals enforce row-level account and branch isolation', async () => {
  const now = new Date().toISOString();

  // Two independent guardian identities and reports for different students.
  for (const [uid, email] of [
    ['guardian-isolation-a', 'guardian-a@isolation.test'],
    ['guardian-isolation-b', 'guardian-b@isolation.test'],
  ]) {
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [uid, uid, email, 'test-hash', uid, '', 'guardian', '', now]
    );
    await db.run(
      `INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, '', ?, ?)`,
      [`report-${uid}`, uid, email, studentUid, 'Isolation Test Student', '', 'Test period', 'admin@test', now]
    );
  }

  const guardianAToken = signSessionToken('guardian-isolation-a', 'guardian');
  const guardianAOverview = await apiJson<{ reports: Array<{ id: string; guardianId: string }> }>(
    '/api/guardian/overview',
    { token: guardianAToken }
  );
  assert.equal(guardianAOverview.status, 200);
  assert.deepEqual(guardianAOverview.data.reports.map((report) => report.id), ['report-guardian-isolation-a']);
  assert.ok(guardianAOverview.data.reports.every((report) => report.guardianId === 'guardian-isolation-a'));

  // Two branch managers must only receive attendance records for their own branch.
  const attendanceTodayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const attendanceTodayValues = Object.fromEntries(attendanceTodayParts.map((part) => [part.type, part.value]));
  const attendanceToday = `${attendanceTodayValues.year}-${attendanceTodayValues.month}-${attendanceTodayValues.day}`;
  for (const [id, name] of [['isolation-branch-a', 'Isolation Branch A'], ['isolation-branch-b', 'Isolation Branch B']]) {
    await db.run(
      'INSERT OR IGNORE INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
      [id, name, name, '', '', 'Dhaka', '']
    );
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [id, id, `${id}@isolation.test`, 'test-hash', name, '', 'branch_manager', id, now]
    );
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [`attendance-${id}`, studentUid, 'Isolation Test Student', 'nabila.student@example.com', id, name, '', 'Isolation Test Course', attendanceToday, 'offline', 'present', 'test', now]
    );
    await db.run(
      'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [`payment-${id}`, `payment-${id}`, studentUid, 'Isolation Test Student', 'nabila.student@example.com', '', 'Isolation Test Course', 'Branch Cash', id === 'isolation-branch-a' ? 1000 : 500, id === 'isolation-branch-a' ? 1000 : 500, id === 'isolation-branch-a' ? 'verified' : 'pending', id, now]
    );
  }

  for (let index = 0; index < 205; index += 1) {
    const status = index < 100 ? 'present' : index < 130 ? 'late' : index < 180 ? 'absent' : 'excused';
    const createdAt = new Date(Date.parse(now) - (205 - index) * 1000).toISOString();
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [`attendance-isolation-a-${index}`, studentUid, 'Isolation Test Student', 'nabila.student@example.com', 'isolation-branch-a', 'Isolation Branch A', '', 'Isolation Test Course', attendanceToday, 'offline', status, 'test', createdAt]
    );
  }

  for (let index = 0; index < 105; index += 1) {
    const status = index < 50 ? 'pending' : 'verified';
    const amount = index < 50 ? 25 : 100;
    await db.run(
      'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [`payment-isolation-a-${index}`, `payment-isolation-a-${index}`, studentUid, 'Isolation Test Student', 'nabila.student@example.com', '', 'Isolation Test Course', 'Branch Cash', amount, amount, status, 'isolation-branch-a', now]
    );
  }

  const branchAToken = signSessionToken('isolation-branch-a', 'branch_manager');
  const branchBToken = signSessionToken('isolation-branch-b', 'branch_manager');
  const [branchA, branchB] = await Promise.all([
    apiJson<{ attendance: Array<{ id: string; branchId: string; branchName: string }>; attendanceSummaryByBranch: Array<{ branchId: string; total: number; present: number; late: number; absent: number; excused: number }>; admissionsSummaryByBranch: Array<{ branchId: string; monthAdmissionsCount: number; pendingAdmissionsCount: number; todayCollectionBdt: number }>; admissions: Array<{ id: string }> }>(`/api/branch/overview?today=${attendanceToday}`, { token: branchAToken }),
    apiJson<{ attendance: Array<{ id: string; branchId: string; branchName: string }>; attendanceSummaryByBranch: Array<{ branchId: string; total: number; present: number; late: number; absent: number; excused: number }>; admissionsSummaryByBranch: Array<{ branchId: string; monthAdmissionsCount: number; pendingAdmissionsCount: number; todayCollectionBdt: number }>; admissions: Array<{ id: string }> }>(`/api/branch/overview?today=${attendanceToday}`, { token: branchBToken }),
  ]);
  assert.equal(branchA.status, 200);
  assert.equal(branchB.status, 200);
  const invalidBranchDate = await apiJson('/api/branch/overview?today=2026-02-31', { token: branchAToken });
  assert.equal(invalidBranchDate.status, 400, 'branch overview must reject normalized invalid calendar dates');
  assert.ok(branchA.data.attendance.some((record) => record.id === 'attendance-isolation-branch-a'));
  assert.ok(branchA.data.attendance.every((record) => record.branchId === 'isolation-branch-a'));
  assert.ok(branchA.data.attendance.every((record) => record.branchName !== 'Isolation Branch B'));
  assert.ok(branchB.data.attendance.some((record) => record.id === 'attendance-isolation-branch-b'));
  assert.ok(branchB.data.attendance.every((record) => record.branchId === 'isolation-branch-b'));
  assert.ok(branchB.data.attendance.every((record) => record.branchName !== 'Isolation Branch A'));
  assert.equal(branchA.data.attendance.length, 200, 'the activity feed remains bounded');
  const branchASummary = branchA.data.attendanceSummaryByBranch.find((row) => row.branchId === 'isolation-branch-a');
  assert.deepEqual(branchASummary, { branchId: 'isolation-branch-a', total: 206, present: 101, late: 30, absent: 50, excused: 25 });
  assert.deepEqual(branchB.data.attendanceSummaryByBranch, [{ branchId: 'isolation-branch-b', total: 1, present: 1, late: 0, absent: 0, excused: 0 }]);
  assert.equal(branchA.data.admissions.length, 100, 'the branch payment activity feed remains bounded');
  assert.deepEqual(branchA.data.admissionsSummaryByBranch, [{ branchId: 'isolation-branch-a', monthAdmissionsCount: 106, pendingAdmissionsCount: 50, todayCollectionBdt: 6500 }]);
  assert.deepEqual(branchB.data.admissionsSummaryByBranch, [{ branchId: 'isolation-branch-b', monthAdmissionsCount: 1, pendingAdmissionsCount: 1, todayCollectionBdt: 0 }]);


  const originalStudent = await db.get<{ branch_id: string }>('SELECT branch_id FROM users WHERE uid = ?', [studentUid]);
  const originalCourse = await db.get<{ branch_id: string; instructor_id: string }>('SELECT branch_id, instructor_id FROM courses WHERE id = ?', ['ielts-band-8-mastery']);
  const originalEnrollment = await db.get<{ id: string; status: string }>('SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?', [studentUid, 'ielts-band-8-mastery']);
  const teacherUid = 'attendance-roster-teacher';
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    [teacherUid, teacherUid, 'attendance-roster-teacher@isolation.test', 'test-hash', 'Roster Teacher', '', 'teacher', 'isolation-branch-a', now]
  );
  await db.run("UPDATE users SET branch_id = 'isolation-branch-a' WHERE uid = ?", [studentUid]);
  await db.run("UPDATE courses SET branch_id = '', instructor_id = ? WHERE id = ?", [teacherUid, 'ielts-band-8-mastery']);
  if (originalEnrollment) {
    await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ? AND course_id = ?", [studentUid, 'ielts-band-8-mastery']);
  } else {
    await db.run(
      "INSERT INTO enrollments (id, user_id, course_id, enrolled_at, status) VALUES (?, ?, ?, ?, 'active')",
      ['attendance-roster-enrollment', studentUid, 'ielts-band-8-mastery', now]
    );
  }
  try {
    const studentEmailRow = await db.get<{ email: string }>('SELECT email FROM users WHERE uid = ?', [studentUid]);
    const [branchAOptions, branchBOptions, teacherOptions, searchedRoster] = await Promise.all([
      apiJson<{ students: Array<{ uid: string; courses: Array<{ id: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/branch/attendance/options', { token: branchAToken }),
      apiJson<{ students: Array<{ uid: string; courses: Array<{ id: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/branch/attendance/options', { token: branchBToken }),
      apiJson<{ students: Array<{ uid: string; courses: Array<{ id: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/branch/attendance/options', { token: signSessionToken(teacherUid, 'teacher') }),
      apiJson<{ students: Array<{ uid: string; courses: Array<{ id: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>(`/api/branch/attendance/options?page=1&limit=1&search=${encodeURIComponent(studentEmailRow?.email || '')}`, { token: branchAToken }),
    ]);
    assert.equal(branchAOptions.status, 200);
    assert.equal(branchBOptions.status, 200);
    assert.equal(teacherOptions.status, 200);
    assert.equal(searchedRoster.status, 200);
    assert.equal(searchedRoster.data.page, 1);
    assert.equal(searchedRoster.data.limit, 1);
    assert.equal(searchedRoster.data.total, 1);
    assert.equal(searchedRoster.data.totalPages, 1);
    assert.ok(searchedRoster.data.students.some((student) => student.uid === studentUid), 'roster search must find enrolled students by email');
    assert.ok(branchAOptions.data.students.some((student) => student.uid === studentUid && student.courses.some((course) => course.id === 'ielts-band-8-mastery')));
    assert.ok(branchBOptions.data.students.every((student) => student.uid !== studentUid), 'branch manager roster must not expose students from another branch');
    assert.ok(teacherOptions.data.students.some((student) => student.uid === studentUid && student.courses.some((course) => course.id === 'ielts-band-8-mastery')), 'teacher roster must include students enrolled in the teacher\'s assigned courses');

    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['attendance-teacher-isolation', studentUid, 'Isolation Test Student', studentEmailRow?.email || 'nabila.student@example.com', 'isolation-branch-a', 'Isolation Branch A', 'ielts-band-8-mastery', 'IELTS Band 8 Mastery', attendanceToday, 'online', 'present', 'test', now]
    );
    const teacherToken = signSessionToken(teacherUid, 'teacher');
    const [branchARegister, branchBRegister, teacherRegister] = await Promise.all([
      apiJson<{ attendance: Array<{ id: string; branchId: string; status: string }>; total: number; totalPages: number }>('/api/branch/attendance?page=1&limit=20', { token: branchAToken }),
      apiJson<{ attendance: Array<{ id: string; branchId: string; status: string }>; total: number }>('/api/branch/attendance?page=1&limit=20', { token: branchBToken }),
      apiJson<{ attendance: Array<{ id: string; courseId: string }>; total: number }>('/api/branch/attendance?page=1&limit=20', { token: teacherToken }),
    ]);
    assert.equal(branchARegister.status, 200);
    assert.equal(branchBRegister.status, 200);
    assert.equal(teacherRegister.status, 200);
    assert.ok(branchARegister.data.attendance.some((record) => record.id === 'attendance-isolation-branch-a'));
    assert.ok(branchARegister.data.attendance.some((record) => record.id === 'attendance-teacher-isolation'));
    assert.ok(branchARegister.data.attendance.every((record) => record.branchId === 'isolation-branch-a'));
    assert.ok(branchBRegister.data.attendance.some((record) => record.id === 'attendance-isolation-branch-b'));
    assert.ok(branchBRegister.data.attendance.every((record) => record.branchId === 'isolation-branch-b'));
    assert.ok(teacherRegister.data.attendance.some((record) => record.id === 'attendance-teacher-isolation'));
    assert.ok(teacherRegister.data.attendance.every((record) => record.courseId === 'ielts-band-8-mastery'));

    const branchFilter = await apiJson<{ attendance: Array<{ id: string }>; total: number }>(
      '/api/branch/attendance?search=Isolation%20Test%20Student&status=present&mode=offline',
      { token: branchAToken }
    );
    assert.equal(branchFilter.status, 200);
    assert.ok(branchFilter.data.attendance.some((record) => record.id === 'attendance-isolation-branch-a'));

    const forbiddenEdit = await apiJson('/api/branch/attendance/attendance-isolation-branch-a', {
      method: 'PATCH', token: branchBToken,
      body: { sessionDate: '2026-12-19', mode: 'online', status: 'late' },
    });
    assert.equal(forbiddenEdit.status, 404, 'a branch manager must not edit another branch attendance record');

    const correctionDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const corrected = await apiJson<{ id: string; sessionDate: string; mode: string; status: string }>(
      '/api/branch/attendance/attendance-isolation-branch-a',
      { method: 'PATCH', token: branchAToken, body: { sessionDate: correctionDate, mode: 'online', status: 'late' } }
    );
    assert.equal(corrected.status, 200);
    assert.equal(corrected.data.sessionDate, correctionDate);
    assert.equal(corrected.data.mode, 'online');
    assert.equal(corrected.data.status, 'late');
    const correctedKey = await db.get<{ session_date: string; mode: string; record_id: string }>(
      'SELECT session_date, mode, record_id FROM attendance_dedup_keys WHERE record_id = ?',
      ['attendance-isolation-branch-a']
    );
    assert.equal(correctedKey?.session_date, correctionDate);
    assert.equal(correctedKey?.mode, 'online');
    assert.equal(correctedKey?.record_id, 'attendance-isolation-branch-a');

    const deletedBranchRecord = await apiJson<{ deleted: boolean }>('/api/branch/attendance/attendance-isolation-branch-a', {
      method: 'DELETE', token: branchAToken,
    });
    assert.equal(deletedBranchRecord.status, 200);
    assert.equal(deletedBranchRecord.data.deleted, true);
    assert.equal(await db.get('SELECT record_id FROM attendance_dedup_keys WHERE record_id = ?', ['attendance-isolation-branch-a']), undefined);
    assert.equal(await db.get('SELECT id FROM attendance_records WHERE id = ?', ['attendance-isolation-branch-a']), undefined);

    const deletedTeacherRecord = await apiJson<{ deleted: boolean }>('/api/branch/attendance/attendance-teacher-isolation', {
      method: 'DELETE', token: teacherToken,
    });
    assert.equal(deletedTeacherRecord.status, 200);
    assert.equal(deletedTeacherRecord.data.deleted, true);
  } finally {
    await db.run('DELETE FROM attendance_dedup_keys WHERE record_id IN (?, ?, ?)', ['attendance-isolation-branch-a', 'attendance-isolation-branch-b', 'attendance-teacher-isolation']);
    await db.run('DELETE FROM attendance_records WHERE id IN (?, ?, ?)', ['attendance-isolation-branch-a', 'attendance-isolation-branch-b', 'attendance-teacher-isolation']);
    await db.run('DELETE FROM activity_logs WHERE summary LIKE ?', ['%attendance-isolation-branch-a%']);
    await db.run('DELETE FROM activity_logs WHERE summary LIKE ?', ['%attendance-teacher-isolation%']);
    await db.run('UPDATE users SET branch_id = ? WHERE uid = ?', [originalStudent?.branch_id || '', studentUid]);
    await db.run('UPDATE courses SET branch_id = ?, instructor_id = ? WHERE id = ?', [originalCourse?.branch_id || '', originalCourse?.instructor_id || '', 'ielts-band-8-mastery']);
    if (originalEnrollment) {
      await db.run('UPDATE enrollments SET status = ? WHERE user_id = ? AND course_id = ?', [originalEnrollment.status, studentUid, 'ielts-band-8-mastery']);
    } else {
      await db.run('DELETE FROM enrollments WHERE id = ?', ['attendance-roster-enrollment']);
    }
    await db.run('DELETE FROM users WHERE uid = ?', [teacherUid]);
  }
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

test('6a1. Admin hero carousel supports slide create, reorder, update, delete and restore', async () => {
  type CarouselSnapshot = {
    settings: {
      heroSliders: Array<Record<string, unknown>>;
      carouselSettings: Record<string, unknown>;
    };
  };
  const before = await apiJson<CarouselSnapshot>('/api/bootstrap');
  assert.equal(before.status, 200);
  const originalSlides = before.data.settings.heroSliders;
  const originalSettings = before.data.settings.carouselSettings;
  const marker = 'carousel-crud-' + Date.now();
  const firstId = marker + '-first';
  const secondId = marker + '-second';

  try {
    const created = await apiJson<{ heroSliders: Array<{ id: string; order: number; active: boolean }> }>('/api/admin/carousel', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        heroSliders: [
          { id: firstId, titleBn: 'প্রথম স্লাইড', titleEn: 'First QA slide', imageUrl: '/assets/qa-first.jpg', active: true, order: 99 },
          { id: secondId, titleBn: 'দ্বিতীয় স্লাইড', titleEn: 'Second QA slide', imageUrl: '/assets/qa-second.jpg', active: true, order: 1 },
        ],
      },
    });
    assert.equal(created.status, 200);
    assert.deepEqual(created.data.heroSliders.map((slide) => [slide.id, slide.order, slide.active]), [
      [firstId, 1, true],
      [secondId, 2, true],
    ], 'the server must normalize slide order to the submitted sequence');

    const updated = await apiJson<{ heroSliders: Array<{ id: string; order: number; active: boolean }> }>('/api/admin/carousel', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        heroSliders: [
          { id: secondId, titleBn: 'আপডেট স্লাইড', titleEn: 'Updated QA slide', imageUrl: '/assets/qa-second.jpg', active: false },
        ],
      },
    });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.data.heroSliders.map((slide) => [slide.id, slide.order, slide.active]), [
      [secondId, 1, false],
    ], 'replacing the list must update the slide and remove omitted slides');

    const removed = await apiJson<{ heroSliders: Array<{ id: string }> }>('/api/admin/carousel', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: { heroSliders: [] },
    });
    assert.equal(removed.status, 200);
    assert.deepEqual(removed.data.heroSliders, [], 'an empty slide list must delete all configured slides');
  } finally {
    const restored = await apiJson('/api/admin/carousel', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: { heroSliders: originalSlides, carouselSettings: originalSettings },
    });
    assert.equal(restored.status, 200, 'the original carousel configuration must be restored after the test');
  }
});

test('6b. Admin-managed photo story carousel persists and merges defaults into public bootstrap', async () => {
  const config = {
    enabled: true,
    headingBn: 'শেখার পথে এগিয়ে চলি',
    headingEn: 'A confident generation is growing through learning.',
    speedSeconds: 42,
    pauseOnHover: false,
    fadeEdges: true,
    images: [
      { id: 'story-test-1', url: '/uploads/story-one.jpg', altBn: 'শিক্ষার্থী', altEn: 'Learner', active: true },
      { id: 'story-test-2', url: '/uploads/story-two.jpg', altBn: 'ক্লাস', altEn: 'Class', active: false },
    ],
  };
  const saved = await apiJson<{ settings: { photoStoryCarousel: typeof config } }>('/api/admin/settings', {
    method: 'PUT',
    token: adminToken,
    pinToken: adminPinToken,
    body: { photoStoryCarousel: config },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.settings.photoStoryCarousel.speedSeconds, 42);
  assert.equal(saved.data.settings.photoStoryCarousel.images.length, 2);
  const bootstrap = await apiJson<{ settings: { photoStoryCarousel: typeof config } }>('/api/bootstrap');
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.data.settings.photoStoryCarousel.headingEn, config.headingEn);
  assert.equal(bootstrap.data.settings.photoStoryCarousel.images[1].active, false);
  assert.equal(bootstrap.data.settings.photoStoryCarousel.pauseOnHover, false);
});

test('6c. App branding settings and shared Media Library metadata persist to public bootstrap', async () => {
  const before = await apiJson<{ settings: { appSettings?: Record<string, unknown>; mediaLibrary?: Array<{ id: string; name: string; url: string; folder: string; addedAtIso: string }> } }>('/api/bootstrap');
  assert.equal(before.status, 200);
  const originalAppSettings = before.data.settings.appSettings;
  const originalMediaLibrary = before.data.settings.mediaLibrary || [];
  const testAsset = {
    id: 'app-branding-media-integration',
    name: 'AEC App Brand Logo Test',
    url: '/uploads/aec-app-brand-logo-test.png',
    folder: 'branding',
    addedAtIso: new Date().toISOString(),
  };
  const nextMediaLibrary = [testAsset, ...originalMediaLibrary.filter((item) => item.id !== testAsset.id)].slice(0, 80);
  try {
    const saved = await apiJson<{ settings: { appSettings?: Record<string, unknown>; mediaLibrary?: typeof nextMediaLibrary } }>('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        appSettings: {
          ...(originalAppSettings || {}),
          appName: "Alom's English Center QA",
          logoUrl: testAsset.url,
          splashLogoUrl: testAsset.url,
        },
        mediaLibrary: nextMediaLibrary,
      },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.settings.appSettings?.appName, "Alom's English Center QA");
    assert.ok(saved.data.settings.mediaLibrary?.some((asset) => asset.id === testAsset.id && asset.url === testAsset.url));

    const after = await apiJson<{ settings: { appSettings?: Record<string, unknown>; mediaLibrary?: typeof nextMediaLibrary } }>('/api/bootstrap');
    assert.equal(after.status, 200);
    assert.equal(after.data.settings.appSettings?.logoUrl, testAsset.url);
    assert.equal(after.data.settings.appSettings?.splashLogoUrl, testAsset.url);
    assert.ok(after.data.settings.mediaLibrary?.some((asset) => asset.id === testAsset.id));
  } finally {
    const restored = await apiJson('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        appSettings: originalAppSettings || {},
        mediaLibrary: originalMediaLibrary.filter((item) => item.id !== testAsset.id),
      },
    });
    assert.equal(restored.status, 200);
  }
});

test('6d. Admin branch CMS supports create, update and safe archive with database synchronization', async () => {
  const before = await apiJson<{ settings: { campuses?: Array<Record<string, unknown>> } }>('/api/bootstrap');
  assert.equal(before.status, 200);
  const originalCampuses = before.data.settings.campuses || [];
  // A clean seed may intentionally contain no public branch until verified campus details are configured.
  const branchId = 'native-admin-branch-crud-' + Date.now();
  const branch = {
    id: branchId, nameBn: 'পরীক্ষামূলক শাখা', nameEn: 'Native Admin QA Branch',
    addressBn: 'পরীক্ষার ঠিকানা', addressEn: 'QA Address', city: 'Chattogram',
    phone: '+8801700000099', active: true, suspended: false,
  };
  try {
    const created = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { campuses: [...originalCampuses, branch] },
    });
    assert.equal(created.status, 200);
    let row = await db.get<{ name_en: string; city: string; active: number }>(
      'SELECT name_en, city, active FROM branches WHERE id = ?', [branchId]
    );
    assert.equal(row?.name_en, 'Native Admin QA Branch');
    assert.equal(row?.city, 'Chattogram');
    assert.equal(Number(row?.active), 1);

    const updatedBranch = { ...branch, nameBn: 'আপডেট শাখা', nameEn: 'Updated QA Branch', city: 'Dhaka', active: false };
    const updated = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { campuses: [...originalCampuses, updatedBranch] },
    });
    assert.equal(updated.status, 200);
    row = await db.get<{ name_en: string; city: string; active: number }>(
      'SELECT name_en, city, active FROM branches WHERE id = ?', [branchId]
    );
    assert.equal(row?.name_en, 'Updated QA Branch');
    assert.equal(row?.city, 'Dhaka');
    assert.equal(Number(row?.active), 0);

    const deleted = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { campuses: originalCampuses },
    });
    assert.equal(deleted.status, 200);
    row = await db.get<{ name_en: string; active: number }>(
      'SELECT name_en, active FROM branches WHERE id = ?', [branchId]
    );
    assert.equal(row?.name_en, 'Updated QA Branch', 'archiving must preserve branch history and identity');
    assert.equal(Number(row?.active), 0, 'a branch removed from the CMS must be inactive, not deleted');

    const cleared = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { campuses: [] },
    });
    assert.equal(cleared.status, 200);
    const remaining = await db.all<{ id: string; active: number }>('SELECT id, active FROM branches');
    assert.ok(remaining.length > 0, 'clearing CMS branches must preserve branch records');
    assert.ok(remaining.every((item) => Number(item.active) === 0), 'clearing CMS branches must archive all records');
  } finally {
    const restored = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { campuses: originalCampuses },
    });
    assert.equal(restored.status, 200);
  }
});

test('6e. Admin legal pages are PIN-protected, validated, and persisted across bootstrap reloads', async () => {
  const before = await apiJson<{ settings: { legalPages?: Array<Record<string, unknown>> } }>('/api/bootstrap');
  assert.equal(before.status, 200);
  const originalPages = before.data.settings.legalPages || [];
  const pageId = 'native-legal-page-qa-' + Date.now();
  const page = {
    id: pageId,
    slug: 'qa-legal-page-' + Date.now(),
    titleBn: 'পরীক্ষামূলক নীতিমালা',
    titleEn: 'QA Legal Page',
    contentBn: 'পরীক্ষার বাংলা কনটেন্ট',
    contentEn: 'Persisted English legal content',
    metaTitle: 'QA Legal Page SEO',
    metaDescription: 'Legal page persistence integration test',
    published: true,
    showInFooter: true,
    order: 900,
  };
  try {
    const noPin = await apiJsonRaw<{ error: string }>('/api/admin/settings', {
      method: 'PUT', token: adminToken, body: { legalPages: [page] },
    });
    assert.equal(noPin.status, 403, 'legal page writes must require the Admin PIN');

    const saved = await apiJson<{ ok?: boolean }>('/api/admin/settings', {
      method: 'PUT', token: adminToken, body: { legalPages: [...originalPages, page] },
    });
    assert.equal(saved.status, 200);

    const stored = await db.get<{ setting_json: string }>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
    );
    assert.ok(stored, 'main site settings row must exist');
    const persistedSettings = JSON.parse(stored.setting_json) as { legalPages?: Array<Record<string, unknown>> };
    assert.ok(persistedSettings.legalPages?.some((item) =>
      item.id === pageId && item.slug === page.slug &&
      item.contentEn === page.contentEn && item.published === true && item.showInFooter === true
    ), 'legal page content and publication flags must be persisted in MySQL/SQLite settings JSON');

    const reloaded = await apiJson<{ settings: { legalPages?: Array<Record<string, unknown>> } }>('/api/bootstrap');
    assert.equal(reloaded.status, 200);
    const reloadedPage = reloaded.data.settings.legalPages?.find((item) => item.id === pageId);
    assert.ok(reloadedPage, 'saved legal page must survive a fresh bootstrap read');
    assert.equal(reloadedPage.slug, page.slug);
    assert.equal(reloadedPage.contentBn, page.contentBn);
    assert.equal(reloadedPage.contentEn, page.contentEn);
    assert.equal(reloadedPage.published, true);
    assert.equal(reloadedPage.showInFooter, true);

    const duplicateSlug = await apiJson<{ error: string }>('/api/admin/settings', {
      method: 'PUT', token: adminToken,
      body: { legalPages: [page, { ...page, id: pageId + '-duplicate' }] },
    });
    assert.equal(duplicateSlug.status, 400, 'duplicate legal page slugs must be rejected');

    const reservedSlug = await apiJson<{ error: string }>('/api/admin/settings', {
      method: 'PUT', token: adminToken,
      body: { legalPages: [{ ...page, id: pageId + '-reserved', slug: 'admin-secret' }] },
    });
    assert.equal(reservedSlug.status, 400, 'reserved application routes must not be shadowed by legal pages');
  } finally {
    const restored = await apiJson('/api/admin/settings', {
      method: 'PUT', token: adminToken, body: { legalPages: originalPages },
    });
    assert.equal(restored.status, 200, 'test must restore original legal pages');
  }
});

test('6f. Admin course stats are PIN-protected and exclude trashed/store products', async () => {
  const activeId = 'native-course-stats-active-' + Date.now();
  const trashId = activeId + '-trash';
  const storeId = activeId + '-store';
  const highEnrollmentId = activeId + '-high-enrollment';
  const enrollmentIds: string[] = [];
  const lowStockId = activeId + '-low-stock';
  const highStockId = activeId + '-high-stock';
  const trashedLowStockId = activeId + '-trashed-low-stock';
  const now = new Date().toISOString();
  const draftId = activeId + '-draft';
  const insert = async (id: string, category: string, trashed: number, published = 1) => db.run(
    'INSERT INTO courses (id, title, subtitle, category, level, instructor_name, published, trashed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, id, 'Integration test fixture', category, 'Intermediate', 'AEC QA Teacher', published, trashed, now, now]
  );
  const before = await apiJson<{ totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; lowEnrolmentThreshold: number; lowEnrolmentCount: number; lowEnrolmentCourses: Array<{ id: string; title: string; activeEnrollments: number }>; categoryCounts: Record<string, number> }>(
    '/api/admin/course-stats', { token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(before.status, 200);
  try {
    await insert(activeId, '  IELTS  ', 0);
    await db.run("UPDATE courses SET title = '000 AEC Low Enrolment Fixture' WHERE id = ?", [activeId]);
    await insert(highEnrollmentId, 'IELTS', 0);
    await insert(trashId, 'IELTS', 1);
    await insert(storeId, 'Book Store', 0);
    for (let i = 0; i < 6; i += 1) {
      const enrollmentId = activeId + '-high-enrollment-' + i;
      enrollmentIds.push(enrollmentId);
      await db.run(
        "INSERT INTO enrollments (id, user_id, course_id, enrolled_at, progress_percent, amount_paid_bdt, status) VALUES (?, ?, ?, ?, 0, 0, 'active')",
        [enrollmentId, 'course-stats-user-' + i, highEnrollmentId, new Date().toISOString()]
      );
    }
    await insert(lowStockId, 'Book Store', 0);
    await insert(highStockId, 'Book Store', 0);
    await insert(trashedLowStockId, 'Book Store', 1);
    await insert(draftId, 'IELTS', 0, 0);
    await db.run('UPDATE courses SET stock_quantity = 2, low_stock_threshold = 5 WHERE id = ?', [lowStockId]);
    await db.run('UPDATE courses SET stock_quantity = 12, low_stock_threshold = 5 WHERE id = ?', [highStockId]);
    await db.run('UPDATE courses SET stock_quantity = 1, low_stock_threshold = 5 WHERE id = ?', [trashedLowStockId]);
    const locked = await apiJson('/api/admin/course-stats', { token: adminToken, skipPinToken: true });
    assert.equal(locked.status, 403, 'course stats must require an Admin PIN grant');
    const result = await apiJson<{ totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; lowEnrolmentThreshold: number; lowEnrolmentCount: number; lowEnrolmentCourses: Array<{ id: string; title: string; activeEnrollments: number }>; categoryCounts: Record<string, number> }>(
      '/api/admin/course-stats', { token: adminToken, pinToken: adminPinToken }
    );
    assert.equal(result.status, 200);
    assert.ok(result.data.totalCourses >= before.data.totalCourses + 2, 'the two published non-store fixtures must increase the global course count even if another parallel test adds a course');
    assert.ok(result.data.categoryCounts.ielts >= (before.data.categoryCounts.ielts || 0) + 2, 'the two IELTS fixtures must be counted even if another parallel test adds a course');
    assert.equal(result.data.publishedCount, before.data.publishedCount + 2);
    assert.equal(result.data.draftCount, before.data.draftCount + 1);
    assert.equal(result.data.trashedCount, before.data.trashedCount + 2);
    assert.equal(result.data.storeProductsCount, before.data.storeProductsCount + 3);
    assert.equal(result.data.lowStockCount, before.data.lowStockCount + 1);
    assert.equal(result.data.lowEnrolmentThreshold, 5);
    assert.equal(result.data.lowEnrolmentCount, before.data.lowEnrolmentCount + 1, 'published non-store courses at or below the active-enrolment threshold are counted');
    assert.ok(result.data.lowEnrolmentCourses.some((item) => item.id === activeId && item.activeEnrollments === 0));
    assert.equal(result.data.lowEnrolmentCourses.some((item) => item.id === highEnrollmentId || item.id === trashId || item.id === draftId), false, 'high-enrolment, trashed and draft courses must not appear in low-enrolment alerts');
    assert.ok(result.data.lowStockProducts.some((item) => item.id === lowStockId && item.stockQuantity === 2 && item.lowStockThreshold === 5));
    assert.equal(result.data.lowStockProducts.some((item) => item.id === highStockId || item.id === trashedLowStockId), false, 'well-stocked and trashed products must not appear in low-stock alerts');
  } finally {
    for (const enrollmentId of enrollmentIds) await db.run('DELETE FROM enrollments WHERE id = ?', [enrollmentId]);
    await db.run('DELETE FROM courses WHERE id IN (?, ?, ?, ?, ?, ?, ?, ?)', [activeId, highEnrollmentId, trashId, storeId, draftId, lowStockId, highStockId, trashedLowStockId]);
  }
});

test('6f. Admin course options are PIN-protected, searchable and bounded', async () => {
  const courseId = 'native-course-options-' + Date.now();
  await db.run(
    'INSERT INTO courses (id, title, subtitle, category, level, instructor_name, published, trashed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)',
    [courseId, 'AEC Course Options Search Fixture', 'Integration test fixture', 'IELTS', 'Intermediate', 'AEC QA Teacher', new Date().toISOString(), new Date().toISOString()]
  );
  try {
    const locked = await apiJson('/api/admin/course-options?search=Options', { token: adminToken, skipPinToken: true });
    assert.equal(locked.status, 403, 'course options must require an Admin PIN grant');

    const invalidLimit = await apiJson('/api/admin/course-options?limit=101', {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(invalidLimit.status, 400);

    const searched = await apiJson<{ courses: Array<{ id: string; title: string; category: string; published: boolean }> }>(
      '/api/admin/course-options?search=' + encodeURIComponent('Options'), {
        token: adminToken, pinToken: adminPinToken,
      }
    );
    assert.equal(searched.status, 200);
    assert.ok(searched.data.courses.some((course) => course.id === courseId));
    const option = searched.data.courses.find((course) => course.id === courseId)!;
    assert.deepEqual(Object.keys(option).sort(), ['category', 'id', 'published', 'title']);
  } finally {
    await db.run('DELETE FROM courses WHERE id = ?', [courseId]);
  }
});

test('6f. Admin user options are PIN-protected, role-filtered, searchable and bounded', async () => {
  const suffix = Date.now();
  const activeUid = 'native-user-options-active-' + suffix;
  const inactiveUid = activeUid + '-inactive';
  const now = new Date().toISOString();
  const insert = (uid: string, role: string, active: number, name: string) => db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    [uid, uid, uid + '@options.test', 'test-hash', name, '', role, '', active, now]
  );
  try {
    await insert(activeUid, 'student', 1, 'AEC User Options Fixture');
    await insert(inactiveUid, 'student', 0, 'AEC Inactive Options Fixture');
    const locked = await apiJson('/api/admin/user-options?role=student', { token: adminToken, skipPinToken: true });
    assert.equal(locked.status, 403, 'user options must require an Admin PIN grant');
    const invalidLimit = await apiJson('/api/admin/user-options?limit=101', { token: adminToken, pinToken: adminPinToken });
    assert.equal(invalidLimit.status, 400);
    const invalidRole = await apiJson('/api/admin/user-options?role=superadmin', { token: adminToken, pinToken: adminPinToken });
    assert.equal(invalidRole.status, 400);
    const result = await apiJson<{ users: Array<{ uid: string; email: string; displayName: string; role: string; active: boolean }> }>(
      '/api/admin/user-options?role=student&activeOnly=true&search=' + encodeURIComponent('AEC User Options Fixture'),
      { token: adminToken, pinToken: adminPinToken }
    );
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.users.map((user) => user.uid), [activeUid]);
    assert.equal(result.data.users[0].displayName, 'AEC User Options Fixture');
  } finally {
    await db.run('DELETE FROM users WHERE uid IN (?, ?)', [activeUid, inactiveUid]);
  }
});

test('6f. Admin course CRUD supports create, update and recoverable archive', async () => {
  const courseId = 'native-admin-crud-course-' + Date.now();
  const draft = {
    id: courseId,
    title: 'Native Admin CRUD Course',
    titleBn: 'পরীক্ষামূলক কোর্স',
    subtitle: 'Initial course description',
    subtitleBn: 'প্রাথমিক বিবরণ',
    category: 'IELTS',
    level: 'Intermediate',
    instructorName: 'AEC QA Teacher',
    priceBdt: 1200,
    originalPriceBdt: 1500,
    durationLabel: '8 Weeks',
    thumbnailUrl: '',
    published: true,
  };
  const created = await apiJson<{ course: { id: string; title: string; published: boolean; trashed: boolean } }>('/api/admin/courses', {
    method: 'POST', token: adminToken, pinToken: adminPinToken, body: draft,
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.course.id, courseId);
  assert.equal(created.data.course.title, draft.title);

  const updated = await apiJson<{ course: { id: string; title: string; priceBdt: number } }>('/api/admin/courses', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { ...draft, title: 'Updated Native Admin CRUD Course', priceBdt: 1350, published: false },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.course.title, 'Updated Native Admin CRUD Course');
  assert.equal(Number(updated.data.course.priceBdt), 1350);

  const archived = await apiJson<{ id: string; permanent: boolean }>(`/api/admin/courses/${courseId}`, {
    method: 'DELETE', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.data.permanent, false);
  let row = await db.get<{ published: number; trashed: number }>('SELECT published, trashed FROM courses WHERE id = ?', [courseId]);
  assert.equal(Number(row?.published), 0);
  assert.equal(Number(row?.trashed), 1);

  const restored = await apiJson('/api/admin/courses', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { ...draft, title: 'Restored Native Admin CRUD Course', published: true, trashed: false },
  });
  assert.equal(restored.status, 200);
  row = await db.get<{ published: number; trashed: number }>('SELECT published, trashed FROM courses WHERE id = ?', [courseId]);
  assert.equal(Number(row?.published), 1);
  assert.equal(Number(row?.trashed), 0);
  await db.run('DELETE FROM courses WHERE id = ?', [courseId]);
});

test('6e. Admin batch CRUD supports create/update and blocks deletion while referenced', async () => {
  const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE trashed = 0 ORDER BY id LIMIT 1');
  assert.ok(course, 'The integration seed must include a course');
  const created = await apiJson<{ batch: { id: string; name: string; active: boolean } }>('/api/admin/batches', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { courseId: course.id, name: 'Native Admin CRUD Batch' },
  });
  assert.equal(created.status, 201);
  const batchId = created.data.batch.id;
  const lessonId = 'batch-delete-guard-' + Date.now();
  try {
    const updated = await apiJson<{ id: string; name: string; active: boolean }>(`/api/admin/batches/${batchId}`, {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken,
      body: { name: 'Updated Native Admin CRUD Batch', active: false, startsAt: '2026-12-15', endsAt: '2027-02-15' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.name, 'Updated Native Admin CRUD Batch');
    assert.equal(updated.data.active, false);

    await db.run(
      'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, is_free_preview, quiz_json, batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [lessonId, course.id, 'Batch delete guard lesson', 'Batch Guard', 1, 10, '', '', 0, '[]', batchId],
    );
    const blocked = await apiJson<{ error: string; references?: { lessons: number } }>(`/api/admin/batches/${batchId}`, {
      method: 'DELETE', token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(blocked.status, 409);
    assert.ok(Number(blocked.data.references?.lessons) > 0);

    await db.run('DELETE FROM lessons WHERE id = ?', [lessonId]);
    const deleted = await apiJson<{ deleted: string }>(`/api/admin/batches/${batchId}`, {
      method: 'DELETE', token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.data.deleted, batchId);
    assert.equal(await db.get('SELECT id FROM course_batches WHERE id = ?', [batchId]), undefined);
  } finally {
    await db.run('DELETE FROM lessons WHERE id = ?', [lessonId]);
    await db.run('DELETE FROM course_batches WHERE id = ?', [batchId]);
  }
});

test('6f. Admin enrollment directory includes its batch label without overview batch data', async () => {
  const course = await db.get<{ id: string }>('SELECT id FROM courses WHERE trashed = 0 ORDER BY id LIMIT 1');
  assert.ok(course, 'The integration seed must include a course');
  const batch = await apiJson<{ batch: { id: string } }>('/api/admin/batches', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { courseId: course.id, name: 'Enrollment Batch Label QA' },
  });
  assert.equal(batch.status, 201);
  const batchId = batch.data.batch.id;
  const enrollmentId = 'batch-label-enrollment-' + Date.now();
  try {
    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id, batch_id, enrolled_at, status) VALUES (?, ?, ?, ?, ?, ?)',
      [enrollmentId, studentUid, course.id, batchId, new Date().toISOString(), 'active'],
    );
    const listed = await apiJson<{ enrollments: Array<{ id: string; batchId: string | null; batchName?: string; studentName?: string; studentEmail?: string }> }>(
      '/api/admin/enrollments?page=1&limit=100',
      { token: adminToken, pinToken: adminPinToken },
    );
    assert.equal(listed.status, 200);
    const enrollment = listed.data.enrollments.find((item) => item.id === enrollmentId);
    assert.ok(enrollment, 'The enrollment should be present in the admin directory');
    assert.equal(enrollment?.batchId, batchId);
    assert.equal(enrollment?.batchName, 'Enrollment Batch Label QA');
    assert.equal(enrollment?.studentName, 'Nabila Rahman');
    assert.equal(enrollment?.studentEmail, 'nabila.student@example.com');
  } finally {
    await db.run('DELETE FROM enrollments WHERE id = ?', [enrollmentId]);
    await db.run('DELETE FROM course_batches WHERE id = ?', [batchId]);
  }
});

test('6g. Admin certificate edit and revoke/restore actions persist', async () => {
  const certId = 'AEC-NATIVE-ADMIN-' + Date.now();
  const rowId = 'native-admin-cert-row-' + Date.now();
  await db.run(
    'INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [rowId, certId, studentUid, 'Original QA Student', 'spoken-english-fluency-pro', 'Original QA Course', 92, '01 Dec 2026', 0],
  );
  try {
    const listed = await apiJson<{
      certificates: Array<{ certId: string; studentName: string; revoked: boolean }>;
      page: number; limit: number; total: number; totalPages: number;
    }>(`/api/admin/certificates?page=1&limit=10&search=${encodeURIComponent(certId)}&status=active`, {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.data.total, 1);
    assert.equal(listed.data.certificates[0]?.certId, certId);
    assert.equal(listed.data.certificates[0]?.studentName, 'Original QA Student');
    const publicVerification = await apiJson<{ valid: boolean; certificate: Record<string, unknown> }>(
      '/api/certificates/verify/' + encodeURIComponent(certId),
    );
    assert.equal(publicVerification.status, 200);
    assert.equal(publicVerification.data.valid, true);
    assert.equal('id' in publicVerification.data.certificate, false, 'public verification must not expose the internal certificate row id');
    assert.equal('userId' in publicVerification.data.certificate, false, 'public verification must not expose the student uid');
    assert.equal('courseId' in publicVerification.data.certificate, false, 'public verification must not expose the internal course id');
    assert.equal(listed.data.page, 1);
    assert.equal(listed.data.limit, 10);

    const invalidStatus = await apiJson('/api/admin/certificates?status=unknown', {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(invalidStatus.status, 400);

    const updated = await apiJson<{ certId: string }>('/api/admin/certificates/' + encodeURIComponent(certId), {
      method: 'PUT', token: adminToken, pinToken: adminPinToken,
      body: { studentName: 'Updated QA Student', courseTitle: 'Updated QA Course', issuedAtLabel: '11 Dec 2026' },
    });
    assert.equal(updated.status, 200);
    const edited = await db.get<{ student_name: string; course_title: string; issued_at_label: string }>(
      'SELECT student_name, course_title, issued_at_label FROM certificates WHERE cert_id = ?', [certId]
    );
    assert.equal(edited?.student_name, 'Updated QA Student');
    assert.equal(edited?.course_title, 'Updated QA Course');
    assert.equal(edited?.issued_at_label, '11 Dec 2026');

    const revoked = await apiJson<{ revoked: boolean }>('/api/admin/certificates/' + encodeURIComponent(certId) + '/revoke', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { revoked: true },
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.data.revoked, true);
    let status = await db.get<{ revoked: number }>('SELECT revoked FROM certificates WHERE cert_id = ?', [certId]);
    assert.equal(Number(status?.revoked), 1);

    const revokedList = await apiJson<{ certificates: Array<{ certId: string; revoked: boolean }>; total: number }>(
      `/api/admin/certificates?page=1&limit=25&search=${encodeURIComponent(certId)}&status=revoked`,
      { token: adminToken, pinToken: adminPinToken },
    );
    assert.equal(revokedList.status, 200);
    assert.equal(revokedList.data.total, 1);
    assert.equal(revokedList.data.certificates[0]?.revoked, true);

    const restored = await apiJson<{ revoked: boolean }>('/api/admin/certificates/' + encodeURIComponent(certId) + '/revoke', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { revoked: false },
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.revoked, false);
    status = await db.get<{ revoked: number }>('SELECT revoked FROM certificates WHERE cert_id = ?', [certId]);
    assert.equal(Number(status?.revoked), 0);

    const invalidId = certId + '-missing';
    const missing = await apiJson('/api/admin/certificates/' + encodeURIComponent(invalidId) + '/revoke', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { revoked: true },
    });
    assert.equal(missing.status, 404);

    const invalidValue = await apiJson('/api/admin/certificates/' + encodeURIComponent(certId) + '/revoke', {
      method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { revoked: 'yes' },
    });
    assert.equal(invalidValue.status, 400);

    const audit = await db.all<{ action_type: string }>(
      "SELECT action_type FROM activity_logs WHERE summary LIKE ?",
      [`%certificate ${certId}%`]
    );
    assert.ok(audit.some((entry) => entry.action_type === 'certificate_updated'));
    assert.ok(audit.some((entry) => entry.action_type === 'certificate_revoked'));
    assert.ok(audit.some((entry) => entry.action_type === 'certificate_restored'));
  } finally {
    await db.run('DELETE FROM certificates WHERE cert_id = ?', [certId]);
    await db.run('DELETE FROM activity_logs WHERE summary LIKE ?', [`%certificate ${certId}%`]);
  }
});

test('6h. Admin coupon directory supports bounded pagination, search and activation filters', async () => {
  const id = 'native-admin-coupon-' + Date.now();
  const code = 'AECQA' + Date.now().toString().slice(-8);
  const now = new Date().toISOString();
  await db.run('INSERT INTO coupons (id, code, discount_percent, active, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', [id, code, 15, 1, '', now]);
  try {
    const listed = await apiJson<{ coupons: Array<{ id: string; code: string; active: boolean }>; page: number; limit: number; total: number; totalPages: number }>(`/api/admin/coupons?page=1&limit=10&search=${encodeURIComponent(code)}&status=active`, { token: adminToken, pinToken: adminPinToken });
    assert.equal(listed.status, 200); assert.equal(listed.data.total, 1); assert.equal(listed.data.coupons[0]?.id, id); assert.equal(listed.data.coupons[0]?.active, true);
    assert.equal(listed.data.page, 1); assert.equal(listed.data.limit, 10);
    const invalidStatus = await apiJson('/api/admin/coupons?status=unknown', { token: adminToken, pinToken: adminPinToken });
    assert.equal(invalidStatus.status, 400);
    const updated = await apiJson<{ id: string; discountPercent: number }>('/api/admin/coupons', { method: 'POST', token: adminToken, pinToken: adminPinToken, body: { code, discountPercent: 25, expiresAt: '', active: false } });
    assert.equal(updated.status, 200); assert.equal(updated.data.id, id); assert.equal(updated.data.discountPercent, 25);
    const inactive = await apiJson<{ coupons: Array<{ code: string; active: boolean }>; total: number }>(`/api/admin/coupons?page=1&limit=25&search=${encodeURIComponent(code)}&status=inactive`, { token: adminToken, pinToken: adminPinToken });
    assert.equal(inactive.status, 200); assert.equal(inactive.data.total, 1); assert.equal(inactive.data.coupons[0]?.active, false);
    const deleted = await apiJson<{ deleted: string }>('/api/admin/coupons/' + encodeURIComponent(id), { method: 'DELETE', token: adminToken, pinToken: adminPinToken });
    assert.equal(deleted.status, 200); assert.equal(deleted.data.deleted, id);
  } finally {
    await db.run('DELETE FROM coupons WHERE id = ?', [id]);
    await db.run('DELETE FROM activity_logs WHERE summary LIKE ?', [`%${code}%`]);
  }
});

test('6i. Free trial bookings persist and Admin can search, paginate and update their status', async () => {
  const suffix = String(Date.now());
  const phone = '017' + suffix.slice(-8);
  const name = 'QA Trial Student ' + suffix.slice(-5);
  const submitted = await apiJson<{ booked: boolean; bookingId: string; status: string }>('/api/trials', {
    method: 'POST',
    body: { name, phone, track: 'Spoken English', branch: 'QA Campus' },
  });
  assert.equal(submitted.status, 201);
  assert.equal(submitted.data.booked, true);
  assert.equal(submitted.data.status, 'pending');
  assert.ok(submitted.data.bookingId);

  try {
    const noPin = await apiJson('/api/admin/trial-bookings?page=1', {
      token: adminToken, skipPinToken: true,
    });
    assert.equal(noPin.status, 403);

    const listed = await apiJson<{
      bookings: Array<{ id: string; studentName: string; phone: string; status: string; track: string; branch: string }>;
      page: number; limit: number; total: number;
    }>(`/api/admin/trial-bookings?page=1&limit=5&search=${encodeURIComponent(phone)}&status=pending`, {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.data.total, 1);
    assert.equal(listed.data.bookings[0]?.id, submitted.data.bookingId);
    assert.equal(listed.data.bookings[0]?.studentName, name);
    assert.equal(listed.data.bookings[0]?.track, 'Spoken English');
    assert.equal(listed.data.bookings[0]?.branch, 'QA Campus');

    const invalidStatus = await apiJson('/api/admin/trial-bookings?status=unknown', {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(invalidStatus.status, 400);

    const updated = await apiJson<{ booking: { id: string; status: string; adminNote: string } }>(
      '/api/admin/trial-bookings/' + encodeURIComponent(submitted.data.bookingId),
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'scheduled', adminNote: 'Call student tomorrow.' } }
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.data.booking.status, 'scheduled');
    assert.equal(updated.data.booking.adminNote, 'Call student tomorrow.');

    const scheduled = await apiJson<{ bookings: Array<{ id: string; status: string }>; total: number }>(
      `/api/admin/trial-bookings?page=1&limit=5&search=${encodeURIComponent(phone)}&status=scheduled`,
      { token: adminToken, pinToken: adminPinToken }
    );
    assert.equal(scheduled.status, 200);
    assert.equal(scheduled.data.total, 1);
    assert.equal(scheduled.data.bookings[0]?.status, 'scheduled');
    const audit = await db.get<{ total: number | string }>(
      "SELECT COUNT(*) AS total FROM activity_logs WHERE action_type = 'trial_booking_updated' AND summary LIKE ?",
      [`%${submitted.data.bookingId}%`]
    );
    assert.equal(Number(audit?.total), 1);
  } finally {
    await db.run('DELETE FROM trial_bookings WHERE id = ?', [submitted.data.bookingId]);
    await db.run('DELETE FROM activity_logs WHERE summary LIKE ?', [`%${submitted.data.bookingId}%`]);
    await db.run('DELETE FROM activity_logs WHERE actor_email = ? AND action_type = ?', [phone, 'free_trial_booking']);
  }
});

test('6a. Public bootstrap exposes active batches only for published courses', async () => {
  const course = await db.get<{ id: string }>(
    'SELECT id FROM courses WHERE published = 1 AND trashed = 0 ORDER BY id ASC LIMIT 1'
  );
  assert.ok(course, 'Expected at least one published course in the test catalog');
  const now = new Date().toISOString();
  await db.run(
    'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ['public-filter-batch-test', course.id, 'Phase 1', '2026-03-01', '2026-06-30', 1, now]
  );
  try {
    const bootstrap = await apiJson<{
      courseBatches: Array<{ id: string; courseId: string; name: string; startsAt: string; active: boolean }>;
    }>('/api/bootstrap');
    assert.equal(bootstrap.status, 200);
    assert.ok(bootstrap.data.courseBatches.some((batch) =>
      batch.id === 'public-filter-batch-test' &&
      batch.courseId === course.id &&
      batch.name === 'Phase 1' &&
      batch.startsAt === '2026-03-01' &&
      batch.active
    ));
  } finally {
    await db.run('DELETE FROM course_batches WHERE id = ?', ['public-filter-batch-test']);
  }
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

  // A checksum mismatch must be rejected before creating a pre-restore snapshot or mutating data.
  const checksumBackup = await apiJson<{ backup: { id: string } }>('/api/admin/updates/backups', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { label: 'Checksum rejection regression' },
  });
  assert.equal(checksumBackup.status, 201);
  const usersBeforeChecksumReject = Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0);
  const validDownload = await apiJson<{ tables: Record<string, unknown> }>(
    `/api/admin/updates/backups/${checksumBackup.data.backup.id}/download`,
    { token: adminToken, pinToken: adminPinToken },
  );
  assert.equal(validDownload.status, 200);
  assert.ok(validDownload.data.tables, 'valid snapshots should remain downloadable as JSON');

  const backupsBeforeChecksumReject = Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM system_backups'))?.total || 0);
  await db.run('UPDATE system_backups SET checksum_sha256 = ? WHERE id = ?', ['invalid-checksum', checksumBackup.data.backup.id]);
  const corruptedDownload = await apiJson<{ error: string }>(
    `/api/admin/updates/backups/${checksumBackup.data.backup.id}/download`,
    { token: adminToken, pinToken: adminPinToken },
  );
  assert.equal(corruptedDownload.status, 400);
  assert.match(corruptedDownload.data.error, /integrity check failed/i);
  const checksumRestore = await apiJson<{ error: string }>(`/api/admin/updates/backups/${checksumBackup.data.backup.id}/restore`, {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(checksumRestore.status, 400);
  assert.match(checksumRestore.data.error, /integrity check failed/i);
  assert.equal(Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0), usersBeforeChecksumReject);
  assert.equal(Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM system_backups'))?.total || 0), backupsBeforeChecksumReject,
    'invalid checksums must not create an automatic pre-restore snapshot');

  // A valid checksum does not make an incomplete snapshot safe to restore.
  const incompleteBackup = await apiJson<{ backup: { id: string } }>('/api/admin/updates/backups', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { label: 'Incomplete restore payload rejection regression' },
  });
  assert.equal(incompleteBackup.status, 201);
  const incompleteRow = await db.get<{ payload_json: string }>(
    'SELECT payload_json FROM system_backups WHERE id = ?', [incompleteBackup.data.backup.id]
  );
  assert.ok(incompleteRow?.payload_json);
  const incompletePayload = JSON.parse(incompleteRow.payload_json) as { tables: Record<string, unknown> };
  delete incompletePayload.tables.categories;
  const incompletePayloadJson = JSON.stringify(incompletePayload);
  const incompleteChecksum = crypto.createHash('sha256').update(incompletePayloadJson).digest('hex');
  await db.run('UPDATE system_backups SET payload_json = ?, checksum_sha256 = ? WHERE id = ?', [
    incompletePayloadJson, incompleteChecksum, incompleteBackup.data.backup.id,
  ]);
  const usersBeforeIncompleteReject = Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0);
  const backupsBeforeIncompleteReject = Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM system_backups'))?.total || 0);
  const incompleteRestore = await apiJson<{ error: string }>(
    `/api/admin/updates/backups/${incompleteBackup.data.backup.id}/restore`,
    { method: 'POST', token: adminToken, pinToken: adminPinToken }
  );
  assert.equal(incompleteRestore.status, 400);
  assert.match(incompleteRestore.data.error, /payload validation failed.*categories/i);
  assert.equal(Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0), usersBeforeIncompleteReject,
    'incomplete snapshots must not delete or replace live user records');
  assert.equal(Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM system_backups'))?.total || 0), backupsBeforeIncompleteReject,
    'incomplete snapshots must be rejected before creating an automatic pre-restore snapshot');
  assert.equal(await db.get('SELECT id FROM system_backups WHERE label = ?', [
    `Auto-safety before restoring ${incompleteBackup.data.backup.id}`,
  ]), undefined);

  // Force a SQL error after restore has started. The transaction must roll back all table changes.
  const atomicBackup = await apiJson<{ backup: { id: string } }>('/api/admin/updates/backups', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { label: 'Atomic restore rollback regression' },
  });
  assert.equal(atomicBackup.status, 201);
  const atomicRow = await db.get<{ payload_json: string }>('SELECT payload_json FROM system_backups WHERE id = ?', [atomicBackup.data.backup.id]);
  assert.ok(atomicRow?.payload_json);
  const atomicPayload = JSON.parse(atomicRow.payload_json) as { tables: Record<string, Record<string, unknown>[]> };
  atomicPayload.tables.users.push({ definitely_invalid_restore_column: 'trigger transaction failure' });
  const invalidPayloadJson = JSON.stringify(atomicPayload);
  const invalidPayloadChecksum = crypto.createHash('sha256').update(invalidPayloadJson).digest('hex');
  await db.run('UPDATE system_backups SET payload_json = ?, checksum_sha256 = ? WHERE id = ?', [
    invalidPayloadJson, invalidPayloadChecksum, atomicBackup.data.backup.id,
  ]);
  const usersBeforeAtomicRestore = Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0);
  const atomicRestore = await apiJson<{ error: string }>(`/api/admin/updates/backups/${atomicBackup.data.backup.id}/restore`, {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(atomicRestore.status, 400);
  assert.match(atomicRestore.data.error, /column|insert/i);
  assert.equal(Number((await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users'))?.total || 0), usersBeforeAtomicRestore,
    'failed restore transactions must leave the original users table intact');
  assert.ok(await db.get('SELECT id FROM system_backups WHERE label = ?', [`Auto-safety before restoring ${atomicBackup.data.backup.id}`]),
    'the automatic pre-restore safety snapshot must survive a failed restore');

  // Explicit backup snapshot restore
  const restoreRes = await apiJson<{ restored: boolean }>(`/api/admin/updates/backups/${createdBackupId}/restore`, {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.data.restored, true);
  const restoredUser = await db.get<{ uid: string }>('SELECT uid FROM users WHERE uid = ?', [backupUserUid]);
  assert.equal(restoredUser?.uid, backupUserUid, 'database restore must recover user accounts');
});

test('8. Admin PIN rate-limiting and single-Admin policy are enforced', async () => {
  // Registration always creates a student; the API must reject promotion when the unified Admin exists.
  const regAdmin2 = await apiJson<{ user: { uid: string } }>('/api/auth/register', {
    method: 'POST',
    body: {
      displayName: 'Second Admin Candidate',
      email: 'sec.admin@alomsenglishcenter.com',
      password: 'AdminTwoPass!2026',
    },
  });
  assert.equal(regAdmin2.status, 201);
  const secUid = regAdmin2.data.user.uid;

  const promotion = await apiJson<{ error: string }>(`/api/admin/users/${secUid}/role`, {
    method: 'PATCH',
    token: adminToken,
    pinToken: adminPinToken,
    body: { role: 'admin', active: true },
  });
  assert.equal(promotion.status, 409);
  assert.match(promotion.data.error, /Only one Admin account is allowed/i);
  const unchanged = await db.get<{ role: string }>('SELECT role FROM users WHERE uid = ?', [secUid]);
  assert.equal(unchanged?.role, 'student');

  // Exercise PIN throttling with the single legitimate Admin account.
  for (let i = 0; i < 5; i += 1) {
    const attempt = await apiJson('/api/admin/verify-pin', {
      method: 'POST',
      token: adminToken,
      body: { pin: '999999' },
    });
    assert.equal(attempt.status, 403);
  }

  const locked = await apiJson('/api/admin/verify-pin', {
    method: 'POST',
    token: adminToken,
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



test('11. Admin module rename and move update all lessons atomically', async () => {
  const courseId = 'spoken-english-fluency-pro';
  const lessonIds = ['module-atomic-a', 'module-atomic-b'];
  for (const [index, id] of lessonIds.entries()) {
    await db.run(
      'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, is_free_preview, quiz_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, courseId, `Atomic module lesson ${index + 1}`, 'Atomic Source Module', index + 1, 10, '', '', 0, '[]']
    );
  }
  await db.exec("CREATE TRIGGER fail_atomic_module_update BEFORE UPDATE OF module_title ON lessons WHEN OLD.id = 'module-atomic-b' BEGIN SELECT RAISE(ABORT, 'simulated module update failure'); END");
  const failed = await apiJson('/api/teacher/courses/' + courseId + '/modules', {
    method: 'PATCH', token: adminToken,
    body: { sourceTitle: 'Atomic Source Module', targetTitle: 'Partially Renamed Module' },
  });
  assert.equal(failed.status, 500);
  const unchanged = await db.all<{ id: string; module_title: string }>(
    'SELECT id, module_title FROM lessons WHERE id IN (?, ?) ORDER BY id', lessonIds
  );
  assert.equal(unchanged.length, 2);
  assert.ok(unchanged.every((lesson) => lesson.module_title === 'Atomic Source Module'));

  await db.exec('DROP TRIGGER fail_atomic_module_update');
  const succeeded = await apiJson<{ updatedCount: number }>('/api/teacher/courses/' + courseId + '/modules', {
    method: 'PATCH', token: adminToken,
    body: { sourceTitle: 'Atomic Source Module', targetTitle: 'Merged Module' },
  });
  assert.equal(succeeded.status, 200);
  assert.equal(succeeded.data.updatedCount, 2);
  const moved = await db.all<{ module_title: string }>(
    'SELECT module_title FROM lessons WHERE id IN (?, ?)', lessonIds
  );
  assert.ok(moved.every((lesson) => lesson.module_title === 'Merged Module'));
  for (const id of lessonIds) await db.run('DELETE FROM lessons WHERE id = ?', [id]);
});


test('10. Admin admission review links approved applications to existing unique course enrollments', async () => {
  // The integration database is intentionally isolated and starts with no seeded branches.
  // Create a real branch so the new branch-existence validation is tested without
  // weakening the production API guard or relying on legacy fixture IDs.
  await db.run(
    'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 9999)',
    [admissionTestBranchId, 'ভর্তি পরীক্ষামূলক শাখা', 'Admission Test Branch', 'Test address', 'Test address', 'Dhaka', ''],
  );
  const denied = await apiJson('/api/admin/admission-applications', {
    method: 'POST', token: studentToken,
    body: { applicantName: 'Denied Student', phone: '+8801711000000' },
  });
  assert.equal(denied.status, 403);

  const invalidBranch = await apiJson<{ error: string }>('/api/admin/admission-applications', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { applicantName: 'Invalid Branch Applicant', phone: '+8801711000099', branchId: 'missing-branch-id' },
  });
  assert.equal(invalidBranch.status, 400);
  assert.match(invalidBranch.data.error, /Selected branch does not exist/i);

  const created = await apiJson<{ id: string; status: string }>('/api/admin/admission-applications', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: {
      applicantName: 'Nabila Admission Record',
      phone: '+8801711223344',
      email: 'nabila.student@example.com',
      schoolName: 'Uttara Model School',
      className: '10',
      rollNumber: '27',
      photoUrl: 'https://example.com/student-photo.jpg',
      guardianName: 'Guardian Rahman',
      guardianPhone: '+8801711223345',
      guardianRelation: 'Parent',
      address: 'Uttara, Dhaka',
      quota: 'General',
      branchId: admissionTestBranchId,
      courseId: 'spoken-english-fluency-pro',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.status, 'pending');

  // Approval must not create access for a disabled account.
  await db.run('UPDATE users SET active = 0 WHERE uid = ?', [studentUid]);
  const inactiveApproval = await apiJson<{ error: string }>(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: studentUid } }
  );
  assert.equal(inactiveApproval.status, 400);
  assert.match(inactiveApproval.data.error, /active Student account/i);
  await db.run('UPDATE users SET active = 1 WHERE uid = ?', [studentUid]);

  const approved = await apiJson<{ status: string; linkedUserId: string; enrollmentId: string }>(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: studentUid, reviewNote: 'Documents reviewed' } }
  );
  assert.equal(approved.status, 200);
  assert.equal(approved.data.status, 'approved');
  assert.equal(approved.data.linkedUserId, studentUid);
  assert.ok(approved.data.enrollmentId);

  const linked = await db.get<{ id: string; status: string; payment_method: string }>(
    'SELECT id, status, payment_method FROM enrollments WHERE user_id = ? AND course_id = ?',
    [studentUid, 'spoken-english-fluency-pro']
  );
  assert.equal(linked?.id, approved.data.enrollmentId);
  assert.equal(linked?.status, 'active');
  assert.equal(linked?.payment_method, 'offline', 'reusing an existing enrollment must preserve its original payment metadata');

  const admissionCard = await apiJson<{
    issued: boolean;
    student: { photoUrl: string };
    cards: Array<{ courseId: string; enrollmentId: string; verifyUrl: string }>;
  }>('/api/student/id-card', { token: studentToken });
  assert.equal(admissionCard.status, 200);
  assert.equal(admissionCard.data.issued, true);
  assert.equal(admissionCard.data.student.photoUrl, 'https://example.com/student-photo.jpg');
  assert.ok(admissionCard.data.cards.some((card) => card.courseId === 'spoken-english-fluency-pro' && card.enrollmentId === approved.data.enrollmentId));

  const duplicateApproval = await apiJson(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: studentUid } }
  );
  assert.equal(duplicateApproval.status, 200);
  const adminUidRow = await db.get<{ uid: string }>(
    "SELECT uid FROM users WHERE email = 'owner@alomsenglishcenter.com' LIMIT 1"
  );
  assert.ok(adminUidRow?.uid);
  const relinkAttempt = await apiJson<{ error: string }>(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: adminUidRow.uid } }
  );
  assert.equal(relinkAttempt.status, 409, 'an approved application must not be relinked to another account');
  assert.match(relinkAttempt.data.error, /cannot be linked to a different student/i);
  const count = await db.get<{ total: number }>(
    'SELECT COUNT(*) AS total FROM enrollments WHERE user_id = ? AND course_id = ?',
    [studentUid, 'spoken-english-fluency-pro']
  );
  assert.equal(Number(count?.total), 1, 'approving the same application must not duplicate the enrollment');

  const approvedCannotBeReversed = await apiJson<{ error: string }>(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'rejected', reviewNote: 'Invalid reversal' } }
  );
  assert.equal(approvedCannotBeReversed.status, 409);
  assert.match(approvedCannotBeReversed.data.error, /linked enrollment separately/i);

  const priorEnrollment = await db.get<{ status: string }>(
    'SELECT status FROM enrollments WHERE id = ?', [approved.data.enrollmentId]
  );
  await db.run("UPDATE enrollments SET status = 'completed' WHERE id = ?", [approved.data.enrollmentId]);
  const repeatedApproval = await apiJson(
    `/api/admin/admission-applications/${created.data.id}`,
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: studentUid } }
  );
  assert.equal(repeatedApproval.status, 200);
  const preservedEnrollment = await db.get<{ status: string }>(
    'SELECT status FROM enrollments WHERE id = ?', [approved.data.enrollmentId]
  );
  assert.equal(preservedEnrollment?.status, 'completed', 're-approval must preserve completed learning progress');
  await db.run('UPDATE enrollments SET status = ? WHERE id = ?', [priorEnrollment?.status || 'active', approved.data.enrollmentId]);
});


test('10a. Concurrent Admin admission reviews cannot link one application to two students', async () => {
  const secondStudent = await apiJson<{ user: { uid: string; role: string } }>('/api/auth/register', {
    method: 'POST',
    body: {
      displayName: 'Concurrent Review Student',
      email: 'admission.concurrent.second@example.com',
      password: 'StudentPass!2026',
      phone: '+8801711998877',
      branchId: admissionTestBranchId,
    },
  });
  assert.equal(secondStudent.status, 201);
  assert.equal(secondStudent.data.user.role, 'student');

  const course = await db.get<{ id: string }>(
    'SELECT c.id FROM courses c WHERE c.published = 1 AND c.trashed = 0 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = ? AND e.course_id = c.id) ORDER BY c.id LIMIT 1',
    [studentUid]
  );
  assert.ok(course);
  const created = await apiJson<{ id: string }>('/api/admin/admission-applications', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: {
      applicantName: 'Concurrent Admission Applicant',
      phone: '+8801711887766',
      email: 'admission.concurrent.applicant@example.com',
      courseId: course.id,
      branchId: admissionTestBranchId,
    },
  });
  assert.equal(created.status, 201);

  const reviews = await Promise.all([
    apiJson<{ status?: string; linkedUserId?: string; error?: string }>(
      `/api/admin/admission-applications/${created.data.id}`,
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: studentUid } }
    ),
    apiJson<{ status?: string; linkedUserId?: string; error?: string }>(
      `/api/admin/admission-applications/${created.data.id}`,
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved', userId: secondStudent.data.user.uid } }
    ),
  ]);
  assert.equal(reviews.filter((result) => result.status === 200).length, 1,
    'only one concurrent review may approve and link the application');
  assert.equal(reviews.filter((result) => result.status === 409).length, 1,
    'the competing review must receive a conflict and refresh');
  const winner = reviews.find((result) => result.status === 200)!;
  const savedApplication = await db.get<{ status: string; linked_user_id: string; enrollment_id: string }>(
    'SELECT status, linked_user_id, enrollment_id FROM admission_applications WHERE id = ?',
    [created.data.id]
  );
  assert.equal(savedApplication?.status, 'approved');
  assert.equal(savedApplication?.linked_user_id, winner.data.linkedUserId);
  assert.ok(savedApplication?.enrollment_id);
  const links = await db.get<{ total: number | string }>(
    'SELECT COUNT(*) AS total FROM enrollments WHERE course_id = ? AND user_id IN (?, ?)',
    [course.id, studentUid, secondStudent.data.user.uid]
  );
  assert.equal(Number(links?.total), 1,
    'the losing transaction must not leave a second enrollment behind');
});



test('10b. Admin admission directory paginates every application beyond the old 500-row feed cap', async () => {
  const prefix = 'admission-page-fixture-';
  const createdAt = '2099-01-01T00:00:00.000Z';
  const ids = Array.from({ length: 501 }, (_, index) => prefix + String(index).padStart(4, '0'));
  try {
    for (const id of ids) {
      await db.run(
        'INSERT INTO admission_applications (id, applicant_name, phone, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [id, 'Admission Pagination Fixture', '+8801700000000', id + '@example.test', createdAt, createdAt]
      );
    }
    const noPin = await apiJson('/api/admin/admission-applications?page=1&limit=100&search=Admission%20Pagination%20Fixture', {
      token: adminToken, skipPinToken: true,
    });
    assert.equal(noPin.status, 403, 'the directory must remain protected by the Admin PIN');

    const firstPage = await apiJson<{
      applications: Array<{ id: string }>; page: number; limit: number; total: number; totalPages: number;
    }>('/api/admin/admission-applications?page=1&limit=100&search=Admission%20Pagination%20Fixture', {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(firstPage.status, 200);
    assert.equal(firstPage.data.total, 501);
    assert.equal(firstPage.data.applications.length, 100);
    assert.equal(firstPage.data.totalPages, 6);

    const sixthPage = await apiJson<{
      applications: Array<{ id: string }>; page: number; limit: number; total: number; totalPages: number;
    }>('/api/admin/admission-applications?page=6&limit=100&search=Admission%20Pagination%20Fixture', {
      token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(sixthPage.status, 200);
    assert.equal(sixthPage.data.applications.length, 1);
    assert.equal(sixthPage.data.applications[0]?.id, prefix + '0000',
      'records beyond the previous 500-row cap must remain reachable on later pages');

    const invalidPage = await apiJson<{ error: string }>(
      '/api/admin/admission-applications?page=0&limit=100', { token: adminToken, pinToken: adminPinToken }
    );
    assert.equal(invalidPage.status, 400);
  } finally {
    await db.run('DELETE FROM admission_applications WHERE id LIKE ?', [prefix + '%']);
  }
});


test('11. Admission application rejects unsafe student photo URLs', async () => {
  const invalidPhotoUrls = [
    'javascript:alert(1)',
    'data:image/svg+xml,<svg onload=alert(1)>',
    '/relative/student-photo.jpg',
    'not-a-url',
    'https://user:password@example.com/student.jpg',
  ];
  for (const [index, photoUrl] of invalidPhotoUrls.entries()) {
    const response = await apiJson('/api/admin/admission-applications', {
      method: 'POST', token: adminToken, pinToken: adminPinToken,
      body: { applicantName: `Unsafe Photo Applicant ${index}`, phone: `+88017112233${String(index).padStart(2, '0')}`, photoUrl },
    });
    assert.equal(response.status, 400, `photo URL should be rejected: ${photoUrl}`);
  }
});


test('Admin analytics summary counts every record beyond dashboard feed limits', async () => {
  const course = await db.get<{ id: string; category: string; published: number; trashed: number }>('SELECT id, category, published, trashed FROM courses ORDER BY id LIMIT 1');
  assert.ok(course, 'seed course is required for the analytics fixture');
  const today = new Date().toISOString().slice(0, 10);
  await db.run('UPDATE courses SET published = 1, trashed = 1 WHERE id = ?', [course.id]);
  const insertedEnrollmentIds: string[] = [];
  const insertedPaymentIds: string[] = [];
  const insertedAttendanceIds: string[] = [];
  const insertedTeacherUids: string[] = [];
  const teacherRunId = crypto.randomUUID().slice(0, 10);
  for (let i = 0; i < 305; i += 1) {
    const id = `analytics-enrollment-${i}`;
    insertedEnrollmentIds.push(id);
    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, progress_percent, amount_paid_bdt, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, `analytics-user-${i}`, course.id, `${today}T10:00:00.000Z`, 50, 7, i === 304 ? 'completed' : 'active']
    );
  }
  for (let i = 0; i < 205; i += 1) {
    const id = `analytics-payment-${i}`;
    insertedPaymentIds.push(id);
    await db.run(
      'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, id, `analytics-user-${i}`, 'Analytics Test Student', `analytics-${i}@example.test`, course.id, 'Analytics Test Course', 'test', 11, 11, i % 3 === 0 ? 'verified' : i % 3 === 1 ? 'pending' : 'rejected', `${today}T10:00:00.000Z`]
    );
  }
  for (let i = 0; i < 205; i += 1) {
    const id = `analytics-attendance-${i}`;
    insertedAttendanceIds.push(id);
    await db.run(
      'INSERT INTO attendance_records (id, student_name, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, 'Analytics Test Student', 'Analytics Test Course', `${today}T10:00:00.000Z`, (['online', 'offline', 'hybrid'] as const)[i % 3], (['present', 'late', 'absent', 'excused'] as const)[i % 4], 'admin-test', `${today}T10:00:00.000Z`]
    );
  }
  for (let i = 0; i < 105; i += 1) {
    const uid = `analytics-pending-teacher-${teacherRunId}-${i}`;
    insertedTeacherUids.push(uid);
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [uid, uid, `${uid}@analytics.test`, 'test-hash', 'Pending Analytics Teacher ' + i, '', 'teacher', '', `${today}T10:00:00.000Z`]
    );
    await db.run(
      "UPDATE users SET teacher_verification_status = 'pending', teacher_document_url = ? WHERE uid = ?",
      [`https://example.test/teacher-documents/${uid}`, uid]
    );
  }

  const response = await apiJson<{ analytics: {
    activeEnrollments: number; completedEnrollments: number; totalPaymentTransactions: number; verifiedPaymentCount: number; verifiedRevenueBdt: number;
    pendingPaymentCount: number; pendingRevenueBdt: number; rejectedPaymentCount: number; paymentGatewayBreakdown: Array<{ gateway: string; count: number; amountBdt: number }>; attendanceTotalToday: number; attendanceCourseCountToday: number; pendingTeacherVerificationCount: number; totalAttendanceRecords: number;
    approvedAdmissionApplications: number; rejectedAdmissionApplications: number; attendancePresentToday: number; attendanceLateToday: number; attendanceAbsentToday: number; attendanceExcusedToday: number; attendanceOnlineRecords: number; attendanceOfflineRecords: number; attendanceHybridRecords: number; todayLiveClassCount: number; totalAdmissionApplications: number; pendingAdmissionApplications: number; revenueByCategory: Array<{ category: string; count: number; revenueBdt: number }>;
  }; branchManagers: unknown[]; guardianReports: unknown[]; attendance: unknown[]; payments: Array<{ status: string }>; liveClassCount: number }>(`/api/admin/overview?today=${today}`, { token: adminToken, pinToken: adminPinToken });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.branchManagers, [], 'Branch managers are loaded only by the paginated workspace endpoint');
  assert.deepEqual(response.data.guardianReports, [], 'Guardian reports are loaded only by the paginated workspace endpoint');
  assert.ok(response.data.attendance.length <= 200, 'overview attendance is a bounded preview, not a complete total');
  assert.ok(response.data.payments.length <= 200, 'overview payments are a bounded preview, not a complete total');
  const expectedLiveClasses = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM live_classes WHERE active = 1');
  assert.equal(response.data.liveClassCount, Number(expectedLiveClasses?.total || 0), 'liveClassCount reports every active live class, not only the upcoming preview');
  const expectedTodayLiveClasses = await db.get<{ total: number }>(
    'SELECT COUNT(*) AS total FROM live_classes WHERE active = 1 AND scheduled_iso >= ? AND scheduled_iso < ?',
    [new Date(today + 'T00:00:00+06:00').toISOString(), new Date(new Date(today + 'T00:00:00+06:00').getTime() + 24 * 60 * 60 * 1000).toISOString()]
  );
  assert.equal(response.data.analytics.todayLiveClassCount, Number(expectedTodayLiveClasses?.total || 0), 'todayLiveClassCount must include every active class scheduled on the Dhaka-local date, not only the three-item upcoming preview');
  const summary = response.data.analytics;
  const expectedCourseCounts = await db.get<{ published: number; draft: number }>(
    'SELECT SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) AS published, SUM(CASE WHEN published = 0 THEN 1 ELSE 0 END) AS draft FROM courses WHERE trashed = 0'
  );
  assert.equal(summary.publishedCoursesCount, Number(expectedCourseCounts?.published || 0), 'published course analytics must exclude trashed courses');
  assert.equal(summary.draftCoursesCount, Number(expectedCourseCounts?.draft || 0), 'draft course analytics must exclude trashed courses');
  const expectedEnrollments = await db.get<{ active: number; completed: number }>(
    "SELECT SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed FROM enrollments"
  );
  const expectedPayments = await db.get<{ total: number; verifiedCount: number; verified: number; pending: number; pendingAmount: number; rejected: number }>(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verifiedCount, SUM(CASE WHEN status = 'verified' THEN amount_bdt ELSE 0 END) AS verified, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status = 'pending' THEN amount_bdt ELSE 0 END) AS pendingAmount, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected FROM payment_transactions"
  );
  const expectedAttendance = await db.get<{ total: number; present: number; late: number; absent: number; excused: number; courseCount: number; allTimeTotal: number }>(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present, SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late, SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent, SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused, COUNT(DISTINCT COALESCE(NULLIF(course_id, ''), NULLIF(course_title, ''))) AS courseCount, (SELECT COUNT(*) FROM attendance_records) AS allTimeTotal FROM attendance_records WHERE DATE(session_date) = ?", [today]
  );
  const expectedAdmissions = await db.get<{ total: number; pending: number; approved: number; rejected: number }>(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected FROM admission_applications"
  );
  const expectedEmployees = await db.get<{ total: number }>("SELECT COUNT(*) AS total FROM users WHERE role = 'employee'");
  const expectedPendingTeachers = await db.get<{ total: number }>("SELECT COUNT(*) AS total FROM users WHERE role = 'teacher' AND teacher_verification_status = 'pending' AND TRIM(COALESCE(teacher_document_url, '')) <> ''");
  assert.equal(summary.activeEnrollments, Number(expectedEnrollments?.active || 0));
  assert.equal(summary.completedEnrollments, Number(expectedEnrollments?.completed || 0));
  assert.equal(summary.verifiedRevenueBdt, Number(expectedPayments?.verified || 0));
  assert.equal(summary.totalPaymentTransactions, Number(expectedPayments?.total || 0));
  assert.equal(summary.verifiedPaymentCount, Number(expectedPayments?.verifiedCount || 0));
  assert.equal(summary.employeeCount, Number(expectedEmployees?.total || 0));
  assert.equal(summary.pendingTeacherVerificationCount, Number(expectedPendingTeachers?.total || 0));
  assert.ok(summary.pendingTeacherVerificationCount >= 105, 'pending teacher verification count must include records beyond the first 100 teachers');
  const trendStart = new Date(today + 'T00:00:00.000Z');
  trendStart.setUTCDate(1);
  trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);
  const expectedMonthlyRevenue = await db.all<{ month: string; revenue: number }>(
    "SELECT SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, 7) AS month, SUM(amount_bdt) AS revenue FROM payment_transactions WHERE status = 'verified' AND COALESCE(NULLIF(verified_at, ''), created_at) >= ? GROUP BY SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, 7)",
    [trendStart.toISOString()]
  );
  for (const month of summary.verifiedRevenueByMonth) {
    assert.equal(month.revenueBdt, Number(expectedMonthlyRevenue.find((item) => item.month === month.month)?.revenue || 0));
  }
  assert.equal(summary.pendingPaymentCount, Number(expectedPayments?.pending || 0));
  assert.ok(summary.pendingPaymentCount > response.data.payments.filter((payment) => payment.status === 'pending').length,
    'pendingPaymentCount must include pending transactions outside the bounded payments preview');
  assert.equal(summary.pendingRevenueBdt, Number(expectedPayments?.pendingAmount || 0));
  assert.equal(summary.rejectedPaymentCount, Number(expectedPayments?.rejected || 0));
  const expectedGatewayBreakdown = await db.all<{ gateway: string; count: number; amount: number }>("SELECT COALESCE(NULLIF(TRIM(gateway), ''), 'Other') AS gateway, COUNT(*) AS count, SUM(amount_bdt) AS amount FROM payment_transactions GROUP BY COALESCE(NULLIF(TRIM(gateway), ''), 'Other') ORDER BY amount DESC, gateway ASC");
  assert.deepEqual(summary.paymentGatewayBreakdown, expectedGatewayBreakdown.map((row) => ({ gateway: row.gateway, count: Number(row.count), amountBdt: Number(row.amount) })));
  assert.equal(summary.attendanceTotalToday, Number(expectedAttendance?.total || 0));
  assert.equal(summary.attendancePresentToday, Number(expectedAttendance?.present || 0));
  assert.equal(summary.attendanceLateToday, Number(expectedAttendance?.late || 0));
  assert.equal(summary.attendanceAbsentToday, Number(expectedAttendance?.absent || 0));
  assert.equal(summary.attendanceExcusedToday, Number(expectedAttendance?.excused || 0));
  assert.equal(summary.attendanceCourseCountToday, Number(expectedAttendance?.courseCount || 0), 'today course count must be distinct and independent of the bounded attendance preview');
  assert.equal(summary.totalAttendanceRecords, Number(expectedAttendance?.allTimeTotal || 0));
  const expectedAttendanceModes = await db.get<{ online: number; offline: number; hybrid: number }>(
    "SELECT SUM(CASE WHEN mode = 'online' THEN 1 ELSE 0 END) AS online, SUM(CASE WHEN mode = 'offline' THEN 1 ELSE 0 END) AS offline, SUM(CASE WHEN mode = 'hybrid' THEN 1 ELSE 0 END) AS hybrid FROM attendance_records"
  );
  assert.equal(summary.attendanceOnlineRecords, Number(expectedAttendanceModes?.online || 0));
  assert.equal(summary.attendanceOfflineRecords, Number(expectedAttendanceModes?.offline || 0));
  assert.equal(summary.attendanceHybridRecords, Number(expectedAttendanceModes?.hybrid || 0));
  assert.ok(summary.totalAttendanceRecords >= response.data.attendance.length, 'all-time attendance total must cover the bounded overview preview');
  assert.equal(summary.totalAdmissionApplications, Number(expectedAdmissions?.total || 0));
  assert.equal(summary.pendingAdmissionApplications, Number(expectedAdmissions?.pending || 0));
  assert.equal(summary.approvedAdmissionApplications, Number(expectedAdmissions?.approved || 0));
  assert.equal(summary.rejectedAdmissionApplications, Number(expectedAdmissions?.rejected || 0));
  const category = summary.revenueByCategory.find((item) => item.category === course.category);
  const expectedCategory = await db.get<{ total: number; revenue: number }>(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN status <> 'suspended' THEN amount_paid_bdt ELSE 0 END) AS revenue FROM enrollments WHERE course_id = ?", [course.id]
  );
  assert.equal(category?.count, Number(expectedCategory?.total || 0));
  assert.equal(category?.revenueBdt, Number(expectedCategory?.revenue || 0));

  for (const id of insertedEnrollmentIds) await db.run('DELETE FROM enrollments WHERE id = ?', [id]);
  for (const id of insertedPaymentIds) await db.run('DELETE FROM payment_transactions WHERE id = ?', [id]);
  for (const id of insertedAttendanceIds) await db.run('DELETE FROM attendance_records WHERE id = ?', [id]);
  for (const uid of insertedTeacherUids) await db.run('DELETE FROM users WHERE uid = ?', [uid]);
  await db.run('UPDATE courses SET published = ?, trashed = ? WHERE id = ?', [course.published, course.trashed, course.id]);
});


test('Admin analytics trends validate all ranges, empty buckets and verified-only BDT revenue', async () => {
  const course = await db.get<{ id: string }>('SELECT id FROM courses ORDER BY id LIMIT 1');
  assert.ok(course, 'seed course is required for the analytics fixture');
  const now = new Date();
  const dateAt = (daysBack: number, monthsBack = 0) => {
    const date = new Date(now);
    date.setUTCHours(12, 0, 0, 0);
    if (monthsBack) date.setUTCMonth(date.getUTCMonth() - monthsBack);
    if (daysBack) date.setUTCDate(date.getUTCDate() - daysBack);
    return date.toISOString();
  };
  const fixtures = [
    { id: 'analytics-trend-7d', amount: 100, status: 'verified', at: dateAt(2) },
    { id: 'analytics-trend-30d', amount: 200, status: 'verified', at: dateAt(10) },
    { id: 'analytics-trend-3m', amount: 300, status: 'verified', at: dateAt(0, 2) },
    { id: 'analytics-trend-12m', amount: 400, status: 'verified', at: dateAt(0, 6) },
    { id: 'analytics-trend-pending', amount: 500, status: 'pending', at: dateAt(0) },
    { id: 'analytics-trend-rejected', amount: 700, status: 'rejected', at: dateAt(0) },
  ];
  const ranges = ['7d', '30d', '3m', '12m'] as const;
  const baselineRevenue: Record<string, number> = {};
  for (const range of ranges) {
    const start = new Date(now);
    if (range === '3m' || range === '12m') {
      start.setUTCDate(1);
      start.setUTCMonth(start.getUTCMonth() - (range === '3m' ? 2 : 11));
    } else {
      start.setUTCDate(start.getUTCDate() - (range === '7d' ? 6 : 29));
    }
    const baseline = await db.get<{ total: number | string }>(
      "SELECT COALESCE(SUM(amount_bdt), 0) AS total FROM payment_transactions WHERE status = 'verified' AND COALESCE(NULLIF(verified_at, ''), created_at) >= ?",
      [start.toISOString().slice(0, 10)]
    );
    baselineRevenue[range] = Number(baseline?.total || 0);
  }
  try {
    for (const fixture of fixtures) {
      await db.run(
        'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, created_at, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [fixture.id, fixture.id, 'analytics-trend-user', 'Analytics Trend Student', 'analytics-trend@example.test', course.id, 'Analytics Trend Course', 'test', fixture.amount, fixture.amount, fixture.status, fixture.at, fixture.at]
      );
    }

    const noPin = await apiJson('/api/admin/analytics-overview?range=7d', { token: adminToken, skipPinToken: true });
    assert.equal(noPin.status, 403, 'analytics trends must require the Admin PIN grant');
    const unsupported = await apiJson('/api/admin/analytics-overview?range=90d', { token: adminToken });
    assert.equal(unsupported.status, 400, 'unsupported date ranges must be rejected');

    const expected: Record<string, { buckets: number; revenue: number }> = {
      '7d': { buckets: 7, revenue: baselineRevenue['7d'] + 100 },
      '30d': { buckets: 30, revenue: baselineRevenue['30d'] + 300 },
      '3m': { buckets: 3, revenue: baselineRevenue['3m'] + 600 },
      '12m': { buckets: 12, revenue: baselineRevenue['12m'] + 1000 },
    };
    let sawDailyEmptyBucket = false;
    for (const [range, values] of Object.entries(expected)) {
      const response = await apiJson<{ range: string; interval: string; trend: Array<{ bucket: string; students: number; enrollments: number; revenue: number }>; sampledAt: string }>(
        '/api/admin/analytics-overview?range=' + range, { token: adminToken }
      );
      assert.equal(response.status, 200, range + ' analytics range should load');
      assert.equal(response.data.range, range);
      assert.equal(response.data.trend.length, values.buckets);
      assert.equal(response.data.interval, range === '3m' || range === '12m' ? 'month' : 'day');
      assert.equal(response.data.trend.reduce((sum, item) => sum + item.revenue, 0), values.revenue, range + ' must sum verified revenue only');
      const monthly = range === '3m' || range === '12m';
      const bucketLength = monthly ? 7 : 10;
      const start = new Date(now);
      if (monthly) {
        start.setUTCDate(1);
        start.setUTCMonth(start.getUTCMonth() - (range === '3m' ? 2 : 11));
      } else {
        start.setUTCDate(start.getUTCDate() - (range === '7d' ? 6 : 29));
      }
      const grouped = await db.all<{ bucket: string; total: number | string }>(
        `SELECT SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, ${bucketLength}) AS bucket, SUM(amount_bdt) AS total
         FROM payment_transactions
         WHERE status = 'verified' AND COALESCE(NULLIF(verified_at, ''), created_at) >= ?
         GROUP BY SUBSTR(COALESCE(NULLIF(verified_at, ''), created_at), 1, ${bucketLength})`,
        [start.toISOString().slice(0, 10)]
      );
      const byBucket = new Map(grouped.map((item) => [item.bucket, Number(item.total || 0)]));
      for (const item of response.data.trend) {
        assert.equal(item.revenue, byBucket.get(item.bucket) || 0, range + ' bucket must match verified database revenue');
        if (!monthly && !byBucket.has(item.bucket)) sawDailyEmptyBucket = true;
      }
    }
    assert.ok(sawDailyEmptyBucket, 'daily ranges should retain at least one empty zero-value bucket');
  } finally {
    for (const fixture of fixtures) await db.run('DELETE FROM payment_transactions WHERE id = ?', [fixture.id]);
  }
});

test('Session revocation invalidates copied tokens on logout and password change while refreshing the current device', async () => {
  const registered = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Session Test User', email: 'session.revocation@example.com', password: 'SessionPass!2026' },
  });
  assert.equal(registered.status, 201);
  const uid = registered.data.user.uid;
  const firstToken = registered.data.token;

  const restoredSession = await apiJson<{ authenticated: boolean; user: { uid: string } | null }>(
    '/api/auth/session',
    { token: firstToken },
  );
  assert.equal(restoredSession.status, 200);
  assert.equal(restoredSession.data.authenticated, true);
  assert.equal(restoredSession.data.user?.uid, uid);

  const invalidSession = await apiJson<{ authenticated: boolean; user: null }>(
    '/api/auth/session',
    { token: 'invalid.session.token' },
  );
  assert.equal(invalidSession.status, 200);
  assert.equal(invalidSession.data.authenticated, false);
  assert.equal(invalidSession.data.user, null);

  const passwordUpdate = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/profile', {
    method: 'PATCH',
    token: firstToken,
    body: { currentPassword: 'SessionPass!2026', newPassword: 'SessionPass!2027' },
  });
  assert.equal(passwordUpdate.status, 200);
  assert.ok(passwordUpdate.data.token);
  assert.equal(passwordUpdate.data.user.uid, uid);
  assert.equal((await apiJson('/api/auth/me', { token: firstToken })).status, 401);
  assert.equal((await apiJson('/api/auth/me', { token: passwordUpdate.data.token })).status, 200);

  const logout = await apiJson('/api/auth/logout', { method: 'POST', token: passwordUpdate.data.token });
  assert.equal(logout.status, 200);
  assert.equal((await apiJson('/api/auth/me', { token: passwordUpdate.data.token })).status, 401);

  const login = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'session.revocation@example.com', password: 'SessionPass!2027' },
  });
  assert.equal(login.status, 200);
  assert.equal((await apiJson('/api/auth/me', { token: login.data.token })).status, 200);
});



test('11. Teacher verification submission is role-gated and Admin review is PIN-protected and audited', async () => {
  const registration = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Verification Teacher', email: 'verification.teacher@example.com', password: 'VerifyTeacher!2026' },
  });
  assert.equal(registration.status, 201);
  await apiJson(`/api/admin/users/${registration.data.user.uid}/role`, {
    method: 'PATCH',
    token: adminToken,
    pinToken: adminPinToken,
    body: { role: 'teacher', active: true },
  });
  const login = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'verification.teacher@example.com', password: 'VerifyTeacher!2026' },
  });
  const teacherToken = login.data.token;

  const nonTeacher = await apiJson('/api/teacher/verification', {
    method: 'POST', token: studentToken, body: { documentUrl: 'https://private.example/id-card' },
  });
  assert.equal(nonTeacher.status, 403);

  const invalidLink = await apiJson('/api/teacher/verification', {
    method: 'POST', token: teacherToken, body: { documentUrl: 'http://private.example/id-card' },
  });
  assert.equal(invalidLink.status, 400);

  const submitted = await apiJson<{ status: string; documentUrl: string }>('/api/teacher/verification', {
    method: 'POST', token: teacherToken, body: { documentUrl: 'https://private.example/teacher-certificate' },
  });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.status, 'pending');

  const noPin = await apiJson('/api/admin/users/' + registration.data.user.uid + '/verification', {
    method: 'PATCH', token: adminToken, skipPinToken: true, body: { status: 'approved' },
  });
  assert.equal(noPin.status, 403);

  const rejectWithoutReason = await apiJson('/api/admin/users/' + registration.data.user.uid + '/verification', {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'rejected' },
  });
  assert.equal(rejectWithoutReason.status, 400);

  const reviewPath = '/api/admin/users/' + registration.data.user.uid + '/verification';
  const concurrentReviews = await Promise.all([
    apiJson<{ user: { teacherVerificationStatus: string; teacherVerifiedBy: string } }>(
      reviewPath,
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved' } },
    ),
    apiJson<{ user: { teacherVerificationStatus: string; teacherVerifiedBy: string } }>(
      reviewPath,
      { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved' } },
    ),
  ]);
  assert.equal(concurrentReviews.filter((result) => result.status === 200).length, 1,
    'only one concurrent Admin decision may consume a pending verification');
  assert.equal(concurrentReviews.filter((result) => result.status === 409).length, 1,
    'the second concurrent decision must be rejected as already reviewed');
  const approved = concurrentReviews.find((result) => result.status === 200)!;
  assert.equal(approved.data.user.teacherVerificationStatus, 'approved');
  assert.equal(approved.data.user.teacherVerifiedBy, 'owner@alomsenglishcenter.com');

  const duplicateReview = await apiJson(reviewPath, {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'approved' },
  });
  assert.equal(duplicateReview.status, 409, 'a completed decision cannot be repeated without a fresh teacher submission');

  const teacherRow = await db.get<{ teacher_verification_status: string; teacher_document_url: string }>(
    'SELECT teacher_verification_status, teacher_document_url FROM users WHERE uid = ?',
    [registration.data.user.uid],
  );
  assert.equal(teacherRow?.teacher_verification_status, 'approved');
  assert.equal(teacherRow?.teacher_document_url, 'https://private.example/teacher-certificate');

  const resubmitted = await apiJson('/api/teacher/verification', {
    method: 'POST', token: teacherToken, body: { documentUrl: 'https://private.example/updated-certificate' },
  });
  assert.equal(resubmitted.status, 200);
  const rejected = await apiJson<{ user: { teacherVerificationStatus: string; teacherVerificationNote: string } }>(
    '/api/admin/users/' + registration.data.user.uid + '/verification',
    { method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { status: 'rejected', note: 'Please upload a clearer certificate.' } },
  );
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.user.teacherVerificationStatus, 'rejected');
  assert.equal(rejected.data.user.teacherVerificationNote, 'Please upload a clearer certificate.');

  const submissionAudit = await db.get<{ summary: string; actor_email: string }>(
    "SELECT summary, actor_email FROM activity_logs WHERE action_type = 'teacher_verification_submitted' AND actor_email = ? ORDER BY created_at DESC LIMIT 1",
    ['verification.teacher@example.com'],
  );
  assert.ok((submissionAudit?.summary || '').includes(registration.data.user.uid));
  assert.equal(submissionAudit?.actor_email, 'verification.teacher@example.com');

  const auditCount = await db.get<{ total: number }>(
    "SELECT COUNT(*) AS total FROM activity_logs WHERE action_type IN ('teacher_verification_submitted', 'teacher_verification_reviewed')",
  );
  assert.ok(Number(auditCount?.total) >= 4);

  const historyWithoutPin = await apiJson('/api/admin/teacher-verification/history?teacherUid=' + registration.data.user.uid, {
    token: adminToken, skipPinToken: true,
  });
  assert.equal(historyWithoutPin.status, 403, 'verification history must require the Admin PIN grant');

  const teacherEmailBeforeHistoryCheck = 'verification.teacher@example.com';
  await db.run('UPDATE users SET email = ? WHERE uid = ?', [
    'verification.teacher.renamed@example.com',
    registration.data.user.uid,
  ]);
  let history: { status: number; data: { events: Array<{ teacherUid: string; actionType: string; summary: string; actorEmail: string }> } };
  try {
    history = await apiJson<{ events: Array<{ teacherUid: string; actionType: string; summary: string; actorEmail: string }> }>(
      '/api/admin/teacher-verification/history?teacherUid=' + registration.data.user.uid + '&limit=10',
      { token: adminToken, pinToken: adminPinToken },
    );
  } finally {
    await db.run('UPDATE users SET email = ? WHERE uid = ?', [
      teacherEmailBeforeHistoryCheck,
      registration.data.user.uid,
    ]);
  }
  assert.equal(history!.status, 200);
  assert.ok(history!.data.events.length >= 3, 'history includes the initial submission, resubmission, and Admin decisions after an email change');
  assert.ok(history!.data.events.every((event) => event.teacherUid === registration.data.user.uid));
  assert.ok(history!.data.events.some((event) => event.actionType === 'teacher_verification_submitted' && event.summary.includes('updated-certificate')));
  assert.ok(history!.data.events.some((event) => event.actionType === 'teacher_verification_reviewed' && event.summary.includes('Please upload a clearer certificate.')));
  assert.ok(history!.data.events.some((event) => event.actorEmail === 'owner@alomsenglishcenter.com'));

});

test('Admin coupon and branch-manager CRUD requires PIN and persists create/update/delete', async () => {
  const suffix = String(Date.now());
  const couponCode = `QA${suffix.slice(-8)}`;
  const branchManagerId = `qa-branch-manager-${suffix}`;
  const branchManagerEmail = `qa-manager-${suffix}@example.com`;

  const couponWithoutPin = await apiJson('/api/admin/coupons', {
    method: 'POST', token: adminToken, skipPinToken: true,
    body: { code: couponCode, discountPercent: 15 },
  });
  assert.equal(couponWithoutPin.status, 403);

  const createdCoupon = await apiJson<{ id: string; code: string; discountPercent: number }>('/api/admin/coupons', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { code: couponCode.toLowerCase(), discountPercent: 15, active: true },
  });
  assert.equal(createdCoupon.status, 201);
  assert.equal(createdCoupon.data.code, couponCode);
  assert.equal(createdCoupon.data.discountPercent, 15);

  const updatedCoupon = await apiJson<{ id: string; code: string; discountPercent: number }>('/api/admin/coupons', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { code: couponCode, discountPercent: 25, active: false },
  });
  assert.equal(updatedCoupon.status, 200);
  assert.equal(updatedCoupon.data.id, createdCoupon.data.id);
  const couponRow = await db.get<{ discount_percent: number; active: number }>(
    'SELECT discount_percent, active FROM coupons WHERE id = ?', [createdCoupon.data.id],
  );
  assert.equal(Number(couponRow?.discount_percent), 25);
  assert.equal(Number(couponRow?.active), 0);

  const deletedCoupon = await apiJson('/api/admin/coupons/' + encodeURIComponent(createdCoupon.data.id), {
    method: 'DELETE', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(deletedCoupon.status, 200);
  assert.equal(await db.get('SELECT id FROM coupons WHERE id = ?', [createdCoupon.data.id]), undefined);

  const managerWithoutPin = await apiJson('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, skipPinToken: true,
    body: { id: branchManagerId, name: 'QA Manager', email: branchManagerEmail, branchName: 'QA Campus' },
  });
  assert.equal(managerWithoutPin.status, 403);

  const createdManager = await apiJson<{ id: string }>('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { id: branchManagerId, name: 'QA Manager', email: branchManagerEmail.toUpperCase(), branchName: 'QA Campus', city: 'Chattogram', phone: '01700000000' },
  });
  assert.equal(createdManager.status, 201);
  assert.equal(createdManager.data.id, branchManagerId);

  const managerDirectory = await apiJson<{ branchManagers: unknown[]; total: number }>('/api/admin/branch-managers?page=1&limit=1', {
    token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(managerDirectory.status, 200);
  assert.ok(managerDirectory.data.branchManagers.length <= 1, 'branch manager directory returns the requested bounded page');
  assert.ok(managerDirectory.data.total >= 1, 'branch manager directory reports the full total independently of page size');

  const updatedManager = await apiJson<{ id: string }>('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { id: branchManagerId, name: 'QA Manager Updated', email: branchManagerEmail, branchName: 'QA Campus 2', city: 'Dhaka', phone: '01800000000' },
  });
  assert.equal(updatedManager.status, 200);
  const managerRow = await db.get<{ name: string; email: string; branch_name: string; city: string }>(
    'SELECT name, email, branch_name, city FROM branch_managers WHERE id = ?', [branchManagerId],
  );
  assert.equal(managerRow?.name, 'QA Manager Updated');
  assert.equal(managerRow?.email, branchManagerEmail);
  assert.equal(managerRow?.branch_name, 'QA Campus 2');
  assert.equal(managerRow?.city, 'Dhaka');

  const deletedManager = await apiJson('/api/admin/branch-managers/' + encodeURIComponent(branchManagerId), {
    method: 'DELETE', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(deletedManager.status, 200);
  assert.equal(await db.get('SELECT id FROM branch_managers WHERE id = ?', [branchManagerId]), undefined);
});

test('Admin rejection of a previously verified payment decrements enrollment count exactly once', async () => {
  assert.ok(createdPaymentId, 'the checkout integration test must create a payment first');
  assert.ok(adminPinToken, 'the Admin PIN must be verified before payment review');

  const payment = await db.get<{ tx_id: string; user_id: string; course_id: string; status: string }>(
    'SELECT tx_id, user_id, course_id, status FROM payment_transactions WHERE id = ?',
    [createdPaymentId],
  );
  assert.ok(payment);
  assert.equal(payment.status, 'verified');

  const enrollment = await db.get<{ id: string; status: string }>(
    'SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ? AND transaction_id = ?',
    [payment.user_id, payment.course_id, payment.tx_id],
  );
  assert.ok(enrollment);
  assert.ok(['active', 'completed'].includes(enrollment.status));

  const before = await db.get<{ enrolled_count: number }>(
    'SELECT enrolled_count FROM courses WHERE id = ?',
    [payment.course_id],
  );
  const countBefore = Number(before?.enrolled_count || 0);

  // The SQLite integration adapter uses one connection, so exercise repeat rejection
  // sequentially here; the production transition is an atomic conditional UPDATE.
  const rejected = await apiJson<{ status: string }>(`/api/admin/payments/${createdPaymentId}/verify`, {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken,
    body: { status: 'rejected', note: 'Regression test: reverse verified enrollment' },
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.status, 'rejected');

  const suspended = await db.get<{ status: string }>('SELECT status FROM enrollments WHERE id = ?', [enrollment.id]);
  assert.equal(suspended?.status, 'suspended');
  const afterReject = await db.get<{ enrolled_count: number }>(
    'SELECT enrolled_count FROM courses WHERE id = ?',
    [payment.course_id],
  );
  assert.equal(Number(afterReject?.enrolled_count || 0), Math.max(0, countBefore - 1));

  const repeatedReject = await apiJson<{ status: string }>(`/api/admin/payments/${createdPaymentId}/verify`, {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken,
    body: { status: 'rejected', note: 'Repeated rejection must not decrement twice' },
  });
  assert.equal(repeatedReject.status, 200);
  const afterRepeatedReject = await db.get<{ enrolled_count: number }>(
    'SELECT enrolled_count FROM courses WHERE id = ?',
    [payment.course_id],
  );
  assert.equal(Number(afterRepeatedReject?.enrolled_count || 0), Math.max(0, countBefore - 1));

  const reverified = await apiJson<{ status: string }>(`/api/admin/payments/${createdPaymentId}/verify`, {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken,
    body: { status: 'verified', note: 'Restore enrollment after regression check' },
  });
  assert.equal(reverified.status, 200);
  const restored = await db.get<{ status: string }>('SELECT status FROM enrollments WHERE id = ?', [enrollment.id]);
  assert.equal(restored?.status, 'active');
  const afterReverify = await db.get<{ enrolled_count: number }>(
    'SELECT enrolled_count FROM courses WHERE id = ?',
    [payment.course_id],
  );
  assert.equal(Number(afterReverify?.enrolled_count || 0), countBefore);
});

test('Admin can revoke every other user session with PIN protection and an audit record', async () => {
  assert.ok(adminToken && adminPinToken);
  const login = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'nabila.student@example.com', password: 'StudentPass!2026' },
  });
  assert.equal(login.status, 200);
  const noPin = await apiJson('/api/admin/users/' + login.data.user.uid + '/revoke-sessions', {
    method: 'POST', token: adminToken, skipPinToken: true,
  });
  assert.equal(noPin.status, 403, 'session revocation must require Admin PIN');
  const adminUser = await db.get<{ uid: string }>("SELECT uid FROM users WHERE email = 'owner@alomsenglishcenter.com' LIMIT 1");
  assert.ok(adminUser?.uid);
  const selfRevoke = await apiJson('/api/admin/users/' + adminUser.uid + '/revoke-sessions', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(selfRevoke.status, 400, 'Admin cannot revoke their own active session');

  const listed = await apiJson<{ sessions: Array<{ id: string; active: boolean; deviceLabel: string }> }>(
    '/api/admin/users/' + login.data.user.uid + '/sessions',
    { token: adminToken, pinToken: adminPinToken },
  );
  assert.equal(listed.status, 200);
  const noPinList = await apiJson('/api/admin/users/' + login.data.user.uid + '/sessions', {
    token: adminToken, skipPinToken: true,
  });
  assert.equal(noPinList.status, 403, 'device listing must require Admin PIN');
  assert.ok(listed.data.sessions.length >= 1, 'new logins must create persistent device sessions');
  assert.equal(listed.data.sessions[0].active, true, 'the most recent login session should be active');
  assert.ok(listed.data.sessions[0].deviceLabel);

  const revokeOne = await apiJson<{ revoked: boolean }>(
    '/api/admin/users/' + login.data.user.uid + '/sessions/' + listed.data.sessions[0].id + '/revoke',
    { method: 'POST', token: adminToken, pinToken: adminPinToken },
  );
  assert.equal(revokeOne.status, 200);
  assert.equal(revokeOne.data.revoked, true);
  const afterSingleRevoke = await apiJson('/api/auth/me', { token: login.data.token });
  assert.equal(afterSingleRevoke.status, 401, 'revoking one device must invalidate only that device token');
  const remainingDevices = await apiJson<{ sessions: Array<{ active: boolean }> }>(
    '/api/admin/users/' + login.data.user.uid + '/sessions',
    { token: adminToken, pinToken: adminPinToken },
  );
  assert.ok(remainingDevices.data.sessions.some((session) => session.active), 'revoking one device must leave other device sessions active');

  const secondLogin = await apiJson<{ token: string; user: { uid: string } }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'nabila.student@example.com', password: 'StudentPass!2026' },
  });
  assert.equal(secondLogin.status, 200);
  const revoked = await apiJson<{ revoked: boolean; uid: string }>(
    '/api/admin/users/' + secondLogin.data.user.uid + '/revoke-sessions',
    { method: 'POST', token: adminToken, pinToken: adminPinToken },
  );
  assert.equal(revoked.status, 200);
  assert.equal(revoked.data.revoked, true);
  const rejected = await apiJson('/api/auth/me', { token: secondLogin.data.token });
  assert.equal(rejected.status, 401, 'previously issued token must be rejected after Admin revocation');
  const audit = await db.get<{ summary: string }>(
    "SELECT summary FROM activity_logs WHERE action_type = 'user_sessions_revoked' ORDER BY created_at DESC LIMIT 1"
  );
  assert.ok(audit?.summary.includes(secondLogin.data.user.uid));
});

test('admin role or active-state changes revoke previously issued user sessions', async () => {
  assert.ok(adminToken, 'Admin session must be available for the access-control regression test.');
  assert.ok(adminPinToken, 'Admin PIN grant must be available for the access-control regression test.');
  assert.ok(studentToken && studentUid, 'Student session must be available for the access-control regression test.');

  const disabled = await apiJson<{ user: { uid: string; active: boolean } }>(
    `/api/admin/users/${studentUid}/role`,
    {
      method: 'PATCH',
      token: adminToken,
      pinToken: adminPinToken,
      body: { active: false },
    }
  );
  assert.equal(disabled.status, 200);
  assert.equal(disabled.data.user.active, false);

  const revokedSession = await apiJson<{ error: string }>('/api/auth/me', { token: studentToken });
  assert.equal(revokedSession.status, 401, 'the previously issued student token must be rejected immediately');

  const reenabled = await apiJson<{ user: { uid: string; active: boolean } }>(
    `/api/admin/users/${studentUid}/role`,
    {
      method: 'PATCH',
      token: adminToken,
      pinToken: adminPinToken,
      body: { active: true },
    }
  );
  assert.equal(reenabled.status, 200);
  assert.equal(reenabled.data.user.active, true);

  const secondAdminPromotion = await apiJson('/api/admin/users/' + encodeURIComponent(studentUid) + '/role', {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { role: 'admin' },
  });
  assert.equal(secondAdminPromotion.status, 409, 'a second Admin account must never be promoted');
  const currentAdmin = await db.get<{ uid: string }>("SELECT uid FROM users WHERE role = 'admin' AND active = 1 ORDER BY created_at LIMIT 1");
  assert.ok(currentAdmin?.uid, 'the sole active Admin must exist');
  const selfDeactivation = await apiJson('/api/admin/users/' + encodeURIComponent(currentAdmin.uid) + '/role', {
    method: 'PATCH', token: adminToken, pinToken: adminPinToken, body: { active: false },
  });
  assert.equal(selfDeactivation.status, 403, 'the sole Admin cannot deactivate their own account');
  const activeAdminCount = await db.get<{ total: number | string }>("SELECT COUNT(*) AS total FROM users WHERE role IN ('admin', 'super_admin') AND active = 1");
  assert.equal(Number(activeAdminCount?.total || 0), 1, 'there must remain exactly one active Admin account');
});

test('employee accounts stay non-admin, require explicit permissions and remain branch-scoped', async () => {
  assert.ok(adminToken && adminPinToken, 'The single Admin session and PIN grant must be available.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id, 'An active branch is required for employee scope.');
  const otherBranch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 AND id <> ? ORDER BY sort_order, id LIMIT 1", [branch.id]);
  const email = `employee-${Date.now()}@example.com`;
  const created = await apiJson<{ user: { uid: string; role: string; branchId: string }; jobTitle: string; permissions: string[] }>(
    '/api/admin/employees',
    { method: 'POST', token: adminToken, body: { displayName: 'Branch Marketing Officer', email, password: 'EmployeeSecure!2026', jobTitle: 'Marketing Officer', branchId: branch.id, permissions: [] } },
  );
  assert.equal(created.status, 201);
  assert.equal(created.data.user.role, 'employee');
  assert.equal(created.data.user.branchId, branch.id);
  assert.deepEqual(created.data.permissions, []);
  const genericMutation = await apiJson('/api/admin/users/' + encodeURIComponent(created.data.user.uid) + '/role', {
    method: 'PATCH', token: adminToken, body: { branchId: 'online' },
  });
  assert.equal(genericMutation.status, 400, 'employee access must be changed only through the audited employee workflow');
  const activeAdminCount = await db.get<{ total: number | string }>("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1");
  assert.equal(Number(activeAdminCount?.total || 0), 1, 'creating an employee must not create or alter the sole Admin');
  const invalidGrant = await apiJson('/api/admin/employees', {
    method: 'POST', token: adminToken,
    body: { displayName: 'Privilege Escalation Attempt', email: `invalid-employee-${Date.now()}@example.com`, password: 'EmployeeSecure!2026', jobTitle: 'Super Admin', branchId: branch.id, permissions: ['admin', 'admin.access'] },
  });
  assert.equal(invalidGrant.status, 400, 'custom job titles must not turn into privileged permissions');


  const login = await apiJson<{ token: string; user: { role: string; uid: string } }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'employee');
  const employeeToken = login.data.token;

  const profile = await apiJson<{ jobTitle: string; permissions: string[] }>('/api/employee/me', { token: employeeToken });
  assert.equal(profile.status, 200);
  assert.equal(profile.data.jobTitle, 'Marketing Officer');
  assert.deepEqual(profile.data.permissions, []);

  const noCertificatePermission = await apiJson('/api/employee/certificates', { token: employeeToken });
  assert.equal(noCertificatePermission.status, 403, 'employee must not read certificates without the explicit permission');
  const noPermission = await apiJson('/api/employee/students', { token: employeeToken });
  assert.equal(noPermission.status, 403, 'employee must not read students without an explicit grant');
  const noAdmissionReview = await apiJson('/api/employee/admissions/test-id/review', { method: 'PATCH', token: employeeToken, body: { status: 'rejected' } });
  assert.equal(noAdmissionReview.status, 403, 'employee must not review admissions without the explicit permission');
  const noPaymentVerify = await apiJson('/api/employee/payments/test-id/verify', { method: 'PATCH', token: employeeToken, body: { status: 'verified' } });
  assert.equal(noPaymentVerify.status, 403, 'employee must not verify payments without the explicit permission');
  const noPaymentExport = await apiJson('/api/employee/payments/export.csv', { token: employeeToken });
  assert.equal(noPaymentExport.status, 403, 'employee must not export payments without the explicit permission');
  const noAttendanceManage = await apiJson('/api/employee/attendance/test-id', { method: 'PATCH', token: employeeToken, body: { sessionDate: '2026-12-01', mode: 'offline', status: 'present' } });
  assert.equal(noAttendanceManage.status, 403, 'employee must not change attendance without the explicit permission');
  const noAttendanceCreate = await apiJson('/api/employee/attendance', { method: 'POST', token: employeeToken, body: { studentEmail: 'student@example.com', courseTitle: 'Test Course', sessionDate: '2026-12-01', mode: 'offline', status: 'present' } });
  assert.equal(noAttendanceCreate.status, 403, 'employee must not create attendance without the explicit permission');
  const noAttendanceOptions = await apiJson('/api/employee/attendance/options', { token: employeeToken });
  assert.equal(noAttendanceOptions.status, 403, 'attendance roster options must require attendance.manage');
  const adminRouteDenied = await apiJsonRaw('/api/admin/employees', { token: employeeToken, pinToken: adminPinToken });
  assert.equal(adminRouteDenied.status, 403, 'employee must never enter Admin routes even with an Admin-bound PIN token');
  const pinDenied = await apiJsonRaw('/api/admin/verify-pin', { method: 'POST', token: employeeToken, body: { pin: '492817' } });
  assert.equal(pinDenied.status, 403, 'employee must never obtain an Admin PIN grant');

  const granted = await apiJson('/api/admin/employees/' + encodeURIComponent(created.data.user.uid), {
    method: 'PATCH', token: adminToken, body: { permissions: ['students.read', 'students.manage', 'admissions.read', 'admissions.review', 'payments.read', 'payments.verify', 'attendance.read', 'attendance.manage', 'courses.read', 'live_classes.read', 'reports.read', 'branches.read', 'certificates.read'] },
  });
  assert.equal(granted.status, 200);
  const oldSession = await apiJson('/api/auth/me', { token: employeeToken });
  assert.equal(oldSession.status, 401, 'changing employee permissions must revoke the previous session');

  const ownAdmissionId = 'adm-employee-own-' + crypto.randomUUID();
  await db.run(
    'INSERT INTO admission_applications (id, applicant_name, phone, branch_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [ownAdmissionId, 'Own Branch Applicant', '01700000000', branch.id, 'pending', new Date().toISOString(), new Date().toISOString()],
  );
  let otherAdmissionId = '';
  let ownPaymentId = '';
  let otherPaymentId = '';
  if (otherBranch?.id) {
    otherAdmissionId = 'adm-employee-other-' + crypto.randomUUID();
    await db.run(
      'INSERT INTO admission_applications (id, applicant_name, phone, branch_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [otherAdmissionId, 'Other Branch Applicant', '01700000001', otherBranch.id, 'pending', new Date().toISOString(), new Date().toISOString()],
    );
  }
  const testCourse = await db.get<{ id: string; title: string }>("SELECT id, title FROM courses WHERE trashed = 0 AND (branch_id = ? OR COALESCE(branch_id, '') = '') ORDER BY id LIMIT 1", [branch.id]);
  assert.ok(testCourse?.id && testCourse.title, 'A branch or shared course is required for employee payment and attendance tests.');
  const testStudentUid = 'usr-employee-pay-' + crypto.randomUUID();
  const testStudentEmail = `employee-payment-student-${Date.now()}@example.com`;
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    [testStudentUid, testStudentUid, testStudentEmail, 'test-hash-not-used-for-login', 'Employee Payment Student', '', 'student', branch.id, new Date().toISOString()],
  );
  await db.run(
    "INSERT INTO enrollments (id, user_id, course_id, enrolled_at, status) VALUES (?, ?, ?, ?, 'active')",
    ['enr-employee-options-' + crypto.randomUUID(), testStudentUid, testCourse.id, new Date().toISOString()],
  );
  const ownCertificateId = 'cert-employee-own-' + crypto.randomUUID();
  const ownCertificateCode = 'AEC-EMP-OWN-' + crypto.randomUUID().slice(0, 8).toUpperCase();
  await db.run(
    'INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [ownCertificateId, ownCertificateCode, testStudentUid, 'Employee Payment Student', testCourse.id, 'Own Branch Certificate', 95, '17 Dec 2026', 0],
  );
  let otherCertificateCode = '';
  if (otherBranch?.id) {
    const otherCertificateUid = 'usr-employee-cert-other-' + crypto.randomUUID();
    const otherCertificateEmail = `employee-cert-other-${Date.now()}@example.com`;
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [otherCertificateUid, otherCertificateUid, otherCertificateEmail, 'test-hash-not-used-for-login', 'Other Branch Certificate Student', '', 'student', otherBranch.id, new Date().toISOString()],
    );
    otherCertificateCode = 'AEC-EMP-OTHER-' + crypto.randomUUID().slice(0, 8).toUpperCase();
    await db.run(
      'INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['cert-employee-other-' + crypto.randomUUID(), otherCertificateCode, otherCertificateUid, 'Other Branch Certificate Student', testCourse.id, 'Other Branch Certificate', 90, '17 Dec 2026', 0],
    );
  }
  const ownAttendanceId = 'att-employee-own-' + crypto.randomUUID();
  await db.run(
    'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [ownAttendanceId, testStudentUid, 'Employee Payment Student', testStudentEmail, branch.id, 'Own Branch', testCourse.id, 'Test Course', '2026-12-01', 'offline', 'absent', 'test', new Date().toISOString()],
  );
  let otherAttendanceId = '';
  if (otherBranch?.id) {
    otherAttendanceId = 'att-employee-other-' + crypto.randomUUID();
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [otherAttendanceId, testStudentUid, 'Other Branch Student', testStudentEmail, otherBranch.id, 'Other Branch', testCourse.id, 'Test Course', '2026-12-01', 'offline', 'absent', 'test', new Date().toISOString()],
    );
  }
  ownPaymentId = 'pay-employee-own-' + crypto.randomUUID();
  await db.run(
    'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [ownPaymentId, 'TX-EMP-OWN-' + Date.now(), testStudentUid, 'Own Branch Payer', testStudentEmail, testCourse.id, 'Test Course', 'manual', 1000, 1000, branch.id, new Date().toISOString()],
  );
  if (otherBranch?.id) {
    otherPaymentId = 'pay-employee-other-' + crypto.randomUUID();
    await db.run(
      'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [otherPaymentId, 'TX-EMP-OTHER-' + Date.now(), testStudentUid, 'Other Branch Payer', testStudentEmail, testCourse.id, 'Test Course', 'manual', 2000, 2000, otherBranch.id, new Date().toISOString()],
    );
  }
  const relogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(relogin.status, 200);
  const newToken = relogin.data.token;
  const attendanceOptions = await apiJson<{ students: Array<{ uid: string; email: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean; truncated: boolean }>('/api/employee/attendance/options', { token: newToken });
  assert.equal(attendanceOptions.status, 200);
  const eligibleStudent = attendanceOptions.data.students.find((student) => student.uid === testStudentUid);
  assert.ok(eligibleStudent, 'attendance options must include eligible students from the assigned branch');
  assert.ok(eligibleStudent.courses.some((course) => course.id === testCourse.id && course.title === testCourse.title), 'attendance options must include only courses the student is enrolled in');
  assert.equal(attendanceOptions.data.page, 1);
  assert.equal(attendanceOptions.data.limit, 50);
  assert.ok(attendanceOptions.data.total >= 1);
  assert.ok(attendanceOptions.data.totalPages >= 1);
  assert.equal(typeof attendanceOptions.data.hasMore, 'boolean');
  assert.equal(typeof attendanceOptions.data.truncated, 'boolean');
  const searchedAttendanceOptions = await apiJson<{ students: Array<{ uid: string; email: string }>; total: number }>('/api/employee/attendance/options?search=' + encodeURIComponent(testStudentEmail), { token: newToken });
  assert.equal(searchedAttendanceOptions.status, 200);
  assert.equal(searchedAttendanceOptions.data.total, 1, 'employee attendance roster search must filter within the assigned branch');
  assert.ok(searchedAttendanceOptions.data.students.some((student) => student.uid === testStudentUid));
  const invalidEmployeeAttendance = await apiJson('/api/employee/attendance', {
    method: 'POST', token: newToken,
    body: { studentEmail: 'not-an-email', courseTitle: '', sessionDate: '2026-02-30', mode: 'onsite', status: 'unknown' },
  });
  assert.equal(invalidEmployeeAttendance.status, 400, 'employee attendance creation must validate all fields before querying branch data');
  const certificateList = await apiJson<{ certificates: Array<{ certId: string; studentName: string }> }>('/api/employee/certificates', { token: newToken });
  assert.equal(certificateList.status, 200);
  assert.ok(certificateList.data.certificates.some((item) => item.certId === ownCertificateCode), 'employee must see certificates for students in their own branch');
  if (otherCertificateCode) assert.ok(!certificateList.data.certificates.some((item) => item.certId === otherCertificateCode), 'employee must not see certificates for students in another branch');
  const admissionList = await apiJson<{ applications: Array<{ id: string }> }>('/api/employee/admissions', { token: newToken });
  assert.equal(admissionList.status, 200);
  assert.ok(admissionList.data.applications.some((item) => item.id === ownAdmissionId));
  if (otherAdmissionId) assert.ok(!admissionList.data.applications.some((item) => item.id === otherAdmissionId), 'employee must not read admissions from another branch');
  const paymentList = await apiJson<{ payments: Array<{ id: string }> }>('/api/employee/payments', { token: newToken });
  assert.equal(paymentList.status, 200);
  assert.ok(paymentList.data.payments.some((item) => item.id === ownPaymentId));
  if (otherPaymentId) assert.ok(!paymentList.data.payments.some((item) => item.id === otherPaymentId), 'employee must not read payments from another branch');
  const attendanceList = await apiJson<{ attendance: Array<{ id: string }> }>('/api/employee/attendance', { token: newToken });
  assert.equal(attendanceList.status, 200);
  assert.ok(attendanceList.data.attendance.some((item) => item.id === ownAttendanceId), 'employee must see attendance from their assigned branch');
  if (otherAttendanceId) assert.ok(!attendanceList.data.attendance.some((item) => item.id === otherAttendanceId), 'employee must not read attendance from another branch');
  const courseList = await apiJson<{ courses: Array<{ id: string }> }>('/api/employee/courses', { token: newToken });
  assert.equal(courseList.status, 200);
  if (otherBranch?.id) {
    const otherBranchCourse = await db.get<{ id: string }>("SELECT id FROM courses WHERE branch_id = ? AND trashed = 0 LIMIT 1", [otherBranch.id]);
    if (otherBranchCourse?.id) assert.ok(!courseList.data.courses.some((item) => item.id === otherBranchCourse.id), 'employee must not read courses assigned only to another branch');
  }
  const liveClassList = await apiJson('/api/employee/live-classes', { token: newToken });
  assert.equal(liveClassList.status, 200);
  const report = await apiJson<{ branchId: string }>('/api/employee/reports', { token: newToken });
  assert.equal(report.status, 200);
  assert.equal(report.data.branchId, branch.id);
  const branchInfo = await apiJson<{ branch: { id: string } }>('/api/employee/branch', { token: newToken });
  assert.equal(branchInfo.status, 200);
  assert.equal(branchInfo.data.branch.id, branch.id);
  const reviewedAdmission = await apiJson<{ status: string }>(`/api/employee/admissions/${encodeURIComponent(ownAdmissionId)}/review`, {
    method: 'PATCH', token: newToken, body: { status: 'rejected', reviewNote: 'Employee review test' },
  });
  assert.equal(reviewedAdmission.status, 200);
  assert.equal(reviewedAdmission.data.status, 'rejected');
  if (otherAdmissionId) {
    const otherReview = await apiJson(`/api/employee/admissions/${encodeURIComponent(otherAdmissionId)}/review`, {
      method: 'PATCH', token: newToken, body: { status: 'rejected' },
    });
    assert.equal(otherReview.status, 404, 'employee must not review admissions from another branch');
  }
  const verifiedPayment = await apiJson<{ status: string }>(`/api/employee/payments/${encodeURIComponent(ownPaymentId)}/verify`, {
    method: 'PATCH', token: newToken, body: { status: 'verified', note: 'Employee verification test' },
  });
  assert.equal(verifiedPayment.status, 200);
  assert.equal(verifiedPayment.data.status, 'verified');
  const paymentAfterVerify = await db.get<{ status: string }>('SELECT status FROM payment_transactions WHERE id = ?', [ownPaymentId]);
  assert.equal(paymentAfterVerify?.status, 'verified');
  const employeeAttendanceCreate = await apiJson<{ id: string; status: string; updated: boolean }>(
    '/api/employee/attendance',
    { method: 'POST', token: newToken, body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: '2026-12-02', mode: 'offline', status: 'present' } },
  );
  assert.equal(employeeAttendanceCreate.status, 200);
  assert.equal(employeeAttendanceCreate.data.status, 'present');
  assert.equal(employeeAttendanceCreate.data.updated, false);
  const employeeAttendanceDuplicate = await apiJson<{ id: string; updated: boolean }>(
    '/api/employee/attendance',
    { method: 'POST', token: newToken, body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: '2026-12-02', mode: 'offline', status: 'late' } },
  );
  assert.equal(employeeAttendanceDuplicate.status, 200);
  assert.equal(employeeAttendanceDuplicate.data.id, employeeAttendanceCreate.data.id, 'duplicate attendance must update the existing record');
  assert.equal(employeeAttendanceDuplicate.data.updated, true);
  const duplicateAttendanceAudit = await db.get<{ total: number | string }>(
    "SELECT COUNT(*) AS total FROM activity_logs WHERE actor_email = ? AND action_type = 'employee_attendance_recorded' AND summary LIKE ?",
    [email, `%attendance record ${employeeAttendanceCreate.data.id}%`],
  );
  assert.equal(Number(duplicateAttendanceAudit?.total || 0), 2, 'Attendance creation and duplicate update must each create an attributable activity log.');

  if (otherBranch?.id) {
    const foreignDedupAttendanceId = 'att-employee-foreign-dedup-' + crypto.randomUUID();
    const foreignLegacyAttendanceId = 'att-employee-foreign-legacy-' + crypto.randomUUID();
    const foreignBranch = await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [otherBranch.id]);
    const foreignBranchName = foreignBranch?.name_en || otherBranch.id;
    const foreignSessionDate = '2026-12-05';
    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [foreignDedupAttendanceId, testStudentUid, 'Employee Payment Student', testStudentEmail, otherBranch.id, foreignBranchName, testCourse.id, testCourse.title, foreignSessionDate, 'online', 'absent', 'legacy-branch-staff', new Date().toISOString()],
    );
    await db.run(
      'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
      [testStudentUid, testCourse.id, foreignSessionDate, 'online', foreignDedupAttendanceId],
    );
    const foreignDedupAttempt = await apiJson('/api/employee/attendance', {
      method: 'POST', token: newToken,
      body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: foreignSessionDate, mode: 'online', status: 'present' },
    });
    assert.equal(foreignDedupAttempt.status, 409, 'a deduplication key owned by another branch must not be reassigned');
    const untouchedDedupRecord = await db.get<{ branch_id: string; status: string }>('SELECT branch_id, status FROM attendance_records WHERE id = ?', [foreignDedupAttendanceId]);
    assert.deepEqual(untouchedDedupRecord, { branch_id: otherBranch.id, status: 'absent' }, 'foreign-branch attendance must remain unchanged');
    await db.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [foreignDedupAttendanceId]);
    await db.run('DELETE FROM attendance_records WHERE id = ?', [foreignDedupAttendanceId]);

    await db.run(
      'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [foreignLegacyAttendanceId, testStudentUid, 'Employee Payment Student', testStudentEmail, otherBranch.id, foreignBranchName, testCourse.id, testCourse.title, foreignSessionDate, 'hybrid', 'absent', 'legacy-branch-staff', new Date().toISOString()],
    );
    const legacyAttempt = await apiJson<{ id: string; updated: boolean }>('/api/employee/attendance', {
      method: 'POST', token: newToken,
      body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: foreignSessionDate, mode: 'hybrid', status: 'present' },
    });
    assert.equal(legacyAttempt.status, 200, 'legacy records from another branch must not be selected for update');
    assert.equal(legacyAttempt.data.updated, false, 'a new branch-local record should be created instead of moving the legacy record');
    const untouchedLegacyRecord = await db.get<{ branch_id: string; status: string }>('SELECT branch_id, status FROM attendance_records WHERE id = ?', [foreignLegacyAttendanceId]);
    assert.deepEqual(untouchedLegacyRecord, { branch_id: otherBranch.id, status: 'absent' }, 'legacy foreign-branch attendance must remain unchanged');
    await db.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [legacyAttempt.data.id]);
    await db.run('DELETE FROM attendance_records WHERE id = ?', [legacyAttempt.data.id]);
    await db.run('DELETE FROM attendance_records WHERE id = ?', [foreignLegacyAttendanceId]);
  }

  const employeeHybridExcused = await apiJson<{ id: string; mode: string; status: string }>('/api/employee/attendance', {
    method: 'POST', token: newToken,
    body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: '2026-12-03', mode: 'hybrid', status: 'excused' },
  });
  assert.equal(employeeHybridExcused.status, 200);
  assert.equal(employeeHybridExcused.data.mode, 'hybrid');
  assert.equal(employeeHybridExcused.data.status, 'excused');

  const employeeHybridCorrection = await apiJson<{ id: string; mode: string; status: string }>('/api/employee/attendance/' + encodeURIComponent(employeeHybridExcused.data.id), {
    method: 'PATCH', token: newToken,
    body: { sessionDate: '2026-12-04', mode: 'online', status: 'excused' },
  });
  assert.equal(employeeHybridCorrection.status, 200);
  assert.equal(employeeHybridCorrection.data.mode, 'online');
  assert.equal(employeeHybridCorrection.data.status, 'excused');
  const correctedDedupKey = await db.get<{ session_date: string; mode: string }>(
    'SELECT session_date, mode FROM attendance_dedup_keys WHERE record_id = ?',
    [employeeHybridExcused.data.id]
  );
  assert.deepEqual(correctedDedupKey, { session_date: '2026-12-04', mode: 'online' }, 'Employee edits must move the deduplication key in the same transaction.');
  const staleDedupKey = await db.get<{ record_id: string }>(
    'SELECT record_id FROM attendance_dedup_keys WHERE record_id = ? AND session_date = ? AND mode = ?',
    [employeeHybridExcused.data.id, '2026-12-03', 'hybrid']
  );
  assert.equal(staleDedupKey, undefined, 'Employee edits must not leave a stale deduplication key.');
  const duplicateCorrection = await apiJson('/api/employee/attendance/' + encodeURIComponent(employeeHybridExcused.data.id), {
    method: 'PATCH', token: newToken,
    body: { sessionDate: '2026-12-02', mode: 'offline', status: 'present' },
  });
  assert.equal(duplicateCorrection.status, 409, 'Employee attendance correction must reject a session already recorded for the same student and course.');
  const unchangedAttendance = await db.get<{ session_date: string; mode: string; status: string }>(
    'SELECT session_date, mode, status FROM attendance_records WHERE id = ?', [employeeHybridExcused.data.id],
  );
  assert.deepEqual(unchangedAttendance, { session_date: '2026-12-04', mode: 'online', status: 'excused' }, 'A rejected correction must leave the original attendance unchanged.');
  const preservedDedupKey = await db.get<{ session_date: string; mode: string }>(
    'SELECT session_date, mode FROM attendance_dedup_keys WHERE record_id = ?', [employeeHybridExcused.data.id],
  );
  assert.deepEqual(preservedDedupKey, { session_date: '2026-12-04', mode: 'online' }, 'A rejected correction must roll back its attempted deduplication-key change.');

  if (otherPaymentId) {
    const otherVerify = await apiJson(`/api/employee/payments/${encodeURIComponent(otherPaymentId)}/verify`, {
      method: 'PATCH', token: newToken, body: { status: 'verified' },
    });
    assert.equal(otherVerify.status, 404, 'employee must not verify payments from another branch');
  }
  const attendanceUpdate = await apiJson<{ status: string }>(`/api/employee/attendance/${encodeURIComponent(ownAttendanceId)}`, {
    method: 'PATCH', token: newToken, body: { sessionDate: '2026-12-01', mode: 'offline', status: 'present' },
  });
  assert.equal(attendanceUpdate.status, 200);
  assert.equal(attendanceUpdate.data.status, 'present');
  if (otherAttendanceId) {
    const otherAttendanceUpdate = await apiJson(`/api/employee/attendance/${encodeURIComponent(otherAttendanceId)}`, {
      method: 'PATCH', token: newToken, body: { sessionDate: '2026-12-01', mode: 'offline', status: 'present' },
    });
    assert.equal(otherAttendanceUpdate.status, 404, 'employee must not correct attendance from another branch');
  }
  const studentEmail = `employee-student-${Date.now()}@example.com`;
  const studentCreated = await apiJson<{ student: { uid: string; branchId: string } }>('/api/employee/students', {
    method: 'POST', token: newToken,
    body: { displayName: 'Branch Test Student', email: studentEmail, password: 'StudentSecure!2026' },
  });
  assert.equal(studentCreated.status, 201);
  assert.equal(studentCreated.data.student.branchId, branch.id);

  const updatedStudent = await apiJson<{ student: { uid: string; displayName: string; phone: string; email: string } }>(
    '/api/employee/students/' + encodeURIComponent(studentCreated.data.student.uid),
    { method: 'PATCH', token: newToken, body: { displayName: 'Updated Branch Student', phone: '+880 1712-345678' } },
  );
  assert.equal(updatedStudent.status, 200);
  assert.equal(updatedStudent.data.student.displayName, 'Updated Branch Student');
  assert.equal(updatedStudent.data.student.phone, '+880 1712-345678');
  assert.equal(updatedStudent.data.student.email, studentEmail, 'Employee edits must not change the student login email.');
  const updatedStudentRow = await db.get<{ display_name: string; phone: string }>(
    'SELECT display_name, phone FROM users WHERE uid = ?', [studentCreated.data.student.uid],
  );
  assert.deepEqual(updatedStudentRow, { display_name: 'Updated Branch Student', phone: '+880 1712-345678' });
  const invalidStudentEdit = await apiJson('/api/employee/students/' + encodeURIComponent(studentCreated.data.student.uid), {
    method: 'PATCH', token: newToken, body: { displayName: 'X', phone: 'not-a-number' },
  });
  assert.equal(invalidStudentEdit.status, 400, 'Invalid student profile data must be rejected.');
  const readOnlyStudentEdit = await apiJson('/api/employee/students/' + encodeURIComponent(studentCreated.data.student.uid), {
    method: 'PATCH', token: studentToken, body: { displayName: 'Unauthorized Change', phone: '' },
  });
  assert.ok(readOnlyStudentEdit.status === 401 || readOnlyStudentEdit.status === 403, 'Student accounts must not use employee profile editing routes.');

  if (otherBranch?.id) {
    const otherUid = 'usr-employee-scope-' + crypto.randomUUID();
    const otherEmail = `other-branch-${Date.now()}@example.com`;
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [otherUid, otherUid, otherEmail, 'test-hash-not-used-for-login', 'Other Branch Student', '', 'student', otherBranch.id, new Date().toISOString()],
    );
    const list = await apiJson<{ students: Array<{ uid: string }> }>('/api/employee/students', { token: newToken });
    assert.equal(list.status, 200);
    assert.ok(list.data.students.some((student) => student.uid === studentCreated.data.student.uid));
    assert.ok(!list.data.students.some((student) => student.uid === otherUid), 'employee must not read students from another branch');
    const crossBranchStudentEdit = await apiJson('/api/employee/students/' + encodeURIComponent(otherUid), {
      method: 'PATCH', token: newToken, body: { displayName: 'Cross Branch Tampering', phone: '' },
    });
    assert.equal(crossBranchStudentEdit.status, 404, 'Employee must not update students assigned to another branch.');
    const untouchedOtherStudent = await db.get<{ display_name: string }>('SELECT display_name FROM users WHERE uid = ?', [otherUid]);
    assert.equal(untouchedOtherStudent?.display_name, 'Other Branch Student');
  } else {
    const list = await apiJson<{ students: Array<{ uid: string }> }>('/api/employee/students', { token: newToken });
    assert.equal(list.status, 200);
    assert.ok(list.data.students.some((student) => student.uid === studentCreated.data.student.uid));
  }

  const manageOnly = await apiJson('/api/admin/employees/' + encodeURIComponent(created.data.user.uid), {
    method: 'PATCH', token: adminToken, body: { permissions: ['attendance.manage'] },
  });
  assert.equal(manageOnly.status, 200);
  const manageOnlyLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(manageOnlyLogin.status, 200);
  const manageOnlyRead = await apiJson('/api/employee/attendance', { token: manageOnlyLogin.data.token });
  assert.equal(manageOnlyRead.status, 200, 'attendance.manage must imply attendance.read');
  const manageOnlyEdit = await apiJson('/api/employee/attendance/' + encodeURIComponent(ownAttendanceId), {
    method: 'PATCH', token: manageOnlyLogin.data.token,
    body: { sessionDate: '2026-12-01', mode: 'offline', status: 'late' },
  });
  assert.equal(manageOnlyEdit.status, 200, 'attendance.manage must allow attendance corrections');

  const readOnly = await apiJson('/api/admin/employees/' + encodeURIComponent(created.data.user.uid), {
    method: 'PATCH', token: adminToken, body: { permissions: ['attendance.read'] },
  });
  assert.equal(readOnly.status, 200);
  const readOnlyLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(readOnlyLogin.status, 200);
  const readOnlyList = await apiJson('/api/employee/attendance', { token: readOnlyLogin.data.token });
  assert.equal(readOnlyList.status, 200, 'attendance.read must allow viewing records');
  const readOnlyEdit = await apiJson('/api/employee/attendance/' + encodeURIComponent(ownAttendanceId), {
    method: 'PATCH', token: readOnlyLogin.data.token,
    body: { sessionDate: '2026-12-01', mode: 'offline', status: 'present' },
  });
  assert.equal(readOnlyEdit.status, 403, 'attendance.read alone must not allow corrections');
  const readOnlyCreate = await apiJson('/api/employee/attendance', {
    method: 'POST', token: readOnlyLogin.data.token,
    body: { studentEmail: testStudentEmail, courseTitle: testCourse.title, sessionDate: '2026-12-04', mode: 'offline', status: 'present' },
  });
  assert.equal(readOnlyCreate.status, 403, 'attendance.read alone must not allow creating records');

  const deactivated = await apiJson<{ user: { active: boolean } }>('/api/admin/employees/' + encodeURIComponent(created.data.user.uid), {
    method: 'PATCH', token: adminToken, body: { active: false },
  });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.data.user.active, false);
  const revokedEmployeeSession = await apiJson('/api/auth/me', { token: readOnlyLogin.data.token });
  assert.equal(revokedEmployeeSession.status, 401, 'deactivating an employee must immediately revoke existing sessions');
  const inactiveEmployeeLogin = await apiJson('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(inactiveEmployeeLogin.status, 401, 'inactive employees must not sign in');
  const reactivated = await apiJson<{ user: { active: boolean } }>('/api/admin/employees/' + encodeURIComponent(created.data.user.uid), {
    method: 'PATCH', token: adminToken, body: { active: true },
  });
  assert.equal(reactivated.status, 200);
  assert.equal(reactivated.data.user.active, true);
  const reactivatedLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'EmployeeSecure!2026' },
  });
  assert.equal(reactivatedLogin.status, 200, 'reactivated employees must be able to sign in again');
});

test('website password recovery sends a generic response, consumes the code once and revokes existing sessions', async () => {
  const email = `password-recovery-${Date.now()}@example.com`;
  const initial = await apiJson<{ token: string; user: { email: string } }>('/api/auth/register', {
    method: 'POST',
    body: { displayName: 'Password Recovery', email, password: 'OldSecurePass!2026' },
  });
  assert.equal(initial.status, 201);
  assert.ok(initial.data.token);

  const requested = await apiJsonRaw<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
    method: 'POST', body: { email },
  });
  assert.equal(requested.status, 200);
  assert.equal(requested.data.sent, true);
  assert.match(requested.data.message, /if an active account exists/i);
  const code = latestVerificationCode;
  assert.match(code, /^\d{6}$/);

  const wrong = await apiJsonRaw('/api/auth/reset-password', {
    method: 'POST', body: { email, code: '000000', password: 'NewSecurePass!2026' },
  });
  assert.equal(wrong.status, 400);

  const reset = await apiJsonRaw<{ reset: boolean }>('/api/auth/reset-password', {
    method: 'POST', body: { email, code, password: 'NewSecurePass!2026' },
  });
  assert.equal(reset.status, 200);
  assert.equal(reset.data.reset, true);

  const oldSession = await apiJsonRaw('/api/auth/me', { token: initial.data.token });
  assert.equal(oldSession.status, 401, 'password recovery must revoke all previously issued sessions');

  const newLogin = await apiJsonRaw<{ token?: string }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'NewSecurePass!2026' },
  });
  assert.equal(newLogin.status, 200);
  assert.ok(newLogin.data.token);

  const reused = await apiJsonRaw('/api/auth/reset-password', {
    method: 'POST', body: { email, code, password: 'AnotherSecurePass!2026' },
  });
  assert.equal(reused.status, 400, 'a recovery code can only be used once');

  const unknown = await apiJsonRaw<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
    method: 'POST', body: { email: `unknown-${Date.now()}@example.com` },
  });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.data.message, requested.data.message, 'unknown and known accounts must receive the same public response');
});


test('AEC cPanel classroom enforces batch enrollment and relays authenticated signaling', async () => {
  // The preceding session-revocation regression test intentionally invalidates the shared student token.
  // Re-authenticate here so this test exercises batch authorization rather than a stale-session 401.
  const freshStudentLogin = await apiJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'nabila.student@example.com', password: 'StudentPass!2026' },
  });
  assert.equal(freshStudentLogin.status, 200);
  studentToken = freshStudentLogin.data.token;
  const course = await db.get<{ id: string }>(
    'SELECT c.id, c.instructor_id FROM courses c WHERE c.published = 1 AND c.trashed = 0 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = ? AND e.course_id = c.id) ORDER BY c.id LIMIT 1',
    [studentUid]
  );
  assert.ok(course, 'A published course without an existing student enrollment is required');
  const now = new Date().toISOString();
  const scheduledIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const batchId = `classroom-batch-${Date.now()}`;
  let actualClassId = '';
  let wrongBatchClassId = '';
  const wrongBatchId = `${batchId}-not-enrolled`;
  await db.run(
    'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [batchId, course.id, 'AEC WebRTC Test Batch', now, '', now]
  );
  await db.run(
    'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [wrongBatchId, course.id, 'AEC Unassigned Test Batch', now, '', now]
  );
  await db.run(
    'INSERT INTO enrollments (id, user_id, course_id, batch_id, enrolled_at, status) VALUES (?, ?, ?, ?, ?, ?)',
    [`classroom-enrollment-${Date.now()}`, studentUid, course.id, batchId, now, 'active']
  );
  try {
    const created = await apiJson<{ liveClass: { id: string; active: boolean; classMode: string; batchId: string; seatsTotal: number } }>(
      '/api/teacher/live-classes',
      {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'AEC In-App Classroom Test',
          classMode: 'p2p',
          instructorId: course.instructor_id,
          courseId: course.id,
          batchId,
          scheduledAtLabel: 'Now',
          scheduledIso,
          durationMinutes: 45,
          seatsTotal: 6,
        },
      }
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.liveClass.classMode, 'p2p');
    assert.equal(created.data.liveClass.batchId, batchId);
    assert.equal(created.data.liveClass.active, false);
    assert.equal(created.data.liveClass.seatsTotal, 6, 'native P2P classroom capacity must match its six-person limit');

    const scheduledSfuClass = await apiJson<{ liveClass: { id: string; classMode: string; seatsTotal: number; courseId: string; batchId: string } }>(
      '/api/teacher/live-classes',
      {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'AEC LiveKit SFU Scheduled Class Test',
          classMode: 'livekit',
          instructorId: course.instructor_id,
          courseId: course.id,
          batchId,
          seatsTotal: 99,
          scheduledAtLabel: 'Future SFU test',
          scheduledIso: '2030-01-01T12:00:00.000Z',
          durationMinutes: 60,
        },
      }
    );
    assert.equal(scheduledSfuClass.status, 201, 'internal LiveKit classes must be schedulable without an external meeting URL');
    assert.equal(scheduledSfuClass.data.liveClass.classMode, 'livekit');
    assert.equal(scheduledSfuClass.data.liveClass.seatsTotal, 99, '100 total SFU participants reserves 99 learner seats plus the teacher');
    assert.equal(scheduledSfuClass.data.liveClass.courseId, course.id);
    assert.equal(scheduledSfuClass.data.liveClass.batchId, batchId);
    const updatedSfuClass = await apiJson<{ liveClass: { classMode: string; seatsTotal: number } }>(
      '/api/teacher/live-classes/' + scheduledSfuClass.data.liveClass.id,
      { method: 'PUT', token: adminToken, body: { title: 'AEC LiveKit SFU Scheduled Class Test — Updated', seatsTotal: 150 } }
    );
    assert.equal(updatedSfuClass.status, 200);
    assert.equal(updatedSfuClass.data.liveClass.classMode, 'livekit');
    assert.equal(updatedSfuClass.data.liveClass.seatsTotal, 99, 'editing a LiveKit class must preserve its 99 learner booking seats');
    const deleteSfuClass = await apiJson('/api/teacher/live-classes/' + scheduledSfuClass.data.liveClass.id, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deleteSfuClass.status, 200);

    // Native P2P classrooms have no external meeting URL; title edits must still work.
    const renamedP2pClass = await apiJson<{ liveClass: { title: string } }>(
      '/api/teacher/live-classes/' + created.data.liveClass.id,
      { method: 'PUT', token: adminToken, body: { title: 'AEC In-App Classroom Test — Updated' } }
    );
    assert.equal(renamedP2pClass.status, 200);
    assert.equal(renamedP2pClass.data.liveClass.title, 'AEC In-App Classroom Test — Updated');

    actualClassId = created.data.liveClass.id;
    const started = await apiJson<{ status: string; mode: string }>(
      '/api/live-classroom/' + actualClassId + '/start',
      { method: 'POST', token: adminToken }
    );
    assert.equal(started.status, 200);
    assert.equal(started.data.status, 'live');

    assert.equal(started.data.mode, 'p2p');

    const previousStartLiveKitEnv = {
      url: process.env.LIVEKIT_URL,
      key: process.env.LIVEKIT_API_KEY,
      secret: process.env.LIVEKIT_API_SECRET,
    };
    try {
      delete process.env.LIVEKIT_URL;
      delete process.env.LIVEKIT_API_KEY;
      delete process.env.LIVEKIT_API_SECRET;
      const blockedStart = await apiJson<{ error: string }>(
        '/api/live-classroom/' + actualClassId + '/start',
        { method: 'POST', token: adminToken, body: { mode: 'livekit' } }
      );
      assert.equal(blockedStart.status, 503, 'large-class mode must not start without configured SFU credentials');

      process.env.LIVEKIT_URL = 'wss://live.example.test';
      process.env.LIVEKIT_API_KEY = 'aec-test-api-key';
      process.env.LIVEKIT_API_SECRET = 'aec-test-secret-that-is-at-least-thirty-two-characters';
      const liveKitRoomCalls: Array<{ method: string; body: Record<string, unknown> }> = [];
      setLiveKitApiRequestOverrideForTests(async (_config, method, body) => {
        liveKitRoomCalls.push({ method, body });
        if (method === 'ListRooms') {
          const created = liveKitRoomCalls.some((call) => call.method === 'CreateRoom');
          const data = { rooms: created ? [{ name: `aec-${actualClassId}`, maxParticipants: 100 }] : [] };
          return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
        }
        const data = { name: `aec-${actualClassId}`, maxParticipants: 100 };
        return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
      });
      try {
        const startedLiveKit = await apiJson<{ status: string; mode: string; room: { maxParticipants: number } }>(
          '/api/live-classroom/' + actualClassId + '/start',
          { method: 'POST', token: adminToken, body: { mode: 'livekit' } }
        );
        assert.equal(startedLiveKit.status, 200);
        assert.equal(startedLiveKit.data.status, 'live');
        assert.equal(startedLiveKit.data.mode, 'livekit');
        assert.equal(startedLiveKit.data.room.maxParticipants, 100);
        const liveKitSeatCount = await db.get<{ seats_total: number }>(
          'SELECT seats_total FROM live_classes WHERE id = ?',
          [actualClassId]
        );
        assert.equal(Number(liveKitSeatCount?.seats_total), 99, '100 total SFU participants means 99 learner booking seats plus the teacher');
        assert.deepEqual(liveKitRoomCalls.map((call) => call.method), ['ListRooms', 'CreateRoom', 'ListRooms']);
        assert.equal(liveKitRoomCalls[1].body.maxParticipants, 100);
      const liveKitJoin = await apiJson<{ mode: string; peers: unknown[]; iceServers: unknown[] }>(
        '/api/live-classroom/' + actualClassId + '/join',
        { method: 'POST', token: studentToken }
      );
      assert.equal(liveKitJoin.status, 200);
      assert.equal(liveKitJoin.data.mode, 'livekit');
      assert.deepEqual(liveKitJoin.data.peers, [], 'SFU clients must not create a P2P peer mesh');
      assert.deepEqual(liveKitJoin.data.iceServers, [], 'SFU clients use LiveKit ICE configuration, not the legacy P2P TURN list');

      } finally {
        setLiveKitApiRequestOverrideForTests();
      }
    } finally {
      if (previousStartLiveKitEnv.url === undefined) delete process.env.LIVEKIT_URL; else process.env.LIVEKIT_URL = previousStartLiveKitEnv.url;
      if (previousStartLiveKitEnv.key === undefined) delete process.env.LIVEKIT_API_KEY; else process.env.LIVEKIT_API_KEY = previousStartLiveKitEnv.key;
      if (previousStartLiveKitEnv.secret === undefined) delete process.env.LIVEKIT_API_SECRET; else process.env.LIVEKIT_API_SECRET = previousStartLiveKitEnv.secret;
    }

    // The LiveKit token route is fail-closed until the AEC-owned SFU is configured.
    await db.run("UPDATE live_classes SET class_mode = 'livekit' WHERE id = ?", [actualClassId]);
    const previousLiveKitEnv = {
      url: process.env.LIVEKIT_URL,
      key: process.env.LIVEKIT_API_KEY,
      secret: process.env.LIVEKIT_API_SECRET,
    };
    try {
      delete process.env.LIVEKIT_URL;
      delete process.env.LIVEKIT_API_KEY;
      delete process.env.LIVEKIT_API_SECRET;
      const unconfigured = await apiJson<{ error: string }>(
        '/api/live-classroom/' + actualClassId + '/livekit-token',
        { method: 'POST', token: studentToken }
      );
      assert.equal(unconfigured.status, 503, 'LiveKit token issuance must fail closed without private SFU credentials');

      process.env.LIVEKIT_URL = 'wss://live.example.test';
      process.env.LIVEKIT_API_KEY = 'aec-test-api-key';
      const testLiveKitSecret = 'aec-test-secret-that-is-at-least-thirty-two-characters';
      process.env.LIVEKIT_API_SECRET = testLiveKitSecret;
      const issued = await apiJson<{ url: string; roomName: string; token: string; expiresAt: string }>(
        '/api/live-classroom/' + actualClassId + '/livekit-token',
        { method: 'POST', token: studentToken }
      );
      assert.equal(issued.status, 200);
      assert.equal(issued.data.url, 'wss://live.example.test');
      assert.equal(issued.data.roomName, 'aec-' + actualClassId);
      const [jwtHeader, jwtPayload, jwtSignature] = issued.data.token.split('.');
      assert.ok(jwtHeader && jwtPayload && jwtSignature, 'LiveKit token must be a compact JWT');
      const unsigned = jwtHeader + '.' + jwtPayload;
      const expectedSignature = crypto.createHmac('sha256', testLiveKitSecret)
        .update(unsigned).digest('base64url');
      assert.equal(jwtSignature, expectedSignature, 'LiveKit JWT signature must use the private server secret');
      const claims = JSON.parse(Buffer.from(jwtPayload, 'base64url').toString('utf8')) as {
        iss: string; sub: string; exp: number; video: { roomJoin: boolean; room: string; canPublish: boolean; canSubscribe: boolean };
      };
      assert.equal(claims.iss, 'aec-test-api-key');
      assert.equal(claims.sub, studentUid);
      assert.equal(claims.video.roomJoin, true);
      assert.equal(claims.video.room, 'aec-' + actualClassId);
      assert.equal(claims.video.canPublish, false, 'students must join LiveKit rooms listen-only until staff grants speaking permission');
      assert.equal(claims.video.canSubscribe, true);
      assert.ok(claims.exp > Math.floor(Date.now() / 1000) && claims.exp <= Math.floor(Date.now() / 1000) + 5 * 60);

      let selfPermissionRequest: Record<string, unknown> | undefined;
      setLiveKitApiRequestOverrideForTests(async (_config, method, body) => {
        assert.equal(method, 'GetParticipant');
        selfPermissionRequest = body;
        const data = { participant: { permission: { canPublish: false } } };
        return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
      });
      try {
        const selfPermission = await apiJson<{ connected: boolean; canPublish: boolean }>(
          '/api/live-classroom/' + actualClassId + '/livekit-self-permission',
          { token: studentToken }
        );
        assert.equal(selfPermission.status, 200);
        assert.equal(selfPermission.data.connected, true);
        assert.equal(selfPermission.data.canPublish, false);
        assert.deepEqual(selfPermissionRequest, { room: 'aec-' + actualClassId, identity: studentUid });
      } finally {
        setLiveKitApiRequestOverrideForTests();
      }

      const liveKitLeave = await apiJson<{ left: boolean }>(
        '/api/live-classroom/' + actualClassId + '/leave',
        { method: 'POST', token: studentToken }
      );
      assert.equal(liveKitLeave.status, 200);
      assert.equal(liveKitLeave.data.left, true);

      // Rejoining an existing membership must not bypass the 100-seat SFU cap.
      const sfuCapacityTestUsers = Array.from({ length: 100 }, (_, index) => `sfu-cap-test-${actualClassId}-${index}`);
      const capacityTestNow = new Date().toISOString();
      try {
        for (const [index, userId] of sfuCapacityTestUsers.entries()) {
          await db.run(
            'INSERT INTO live_classroom_members (uid, live_class_id, user_id, display_name, role, joined_at, last_seen_at, left_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
            [`lcm-sfu-cap-${actualClassId}-${index}`, actualClassId, userId, 'SFU Capacity Test', 'student', capacityTestNow, capacityTestNow]
          );
        }
        const blockedSfuRejoin = await apiJson<{ error: string }>(
          '/api/live-classroom/' + actualClassId + '/join',
          { method: 'POST', token: studentToken }
        );
        assert.equal(blockedSfuRejoin.status, 409);
        assert.match(blockedSfuRejoin.data.error, /100-participant/i);
      } finally {
        await db.run('DELETE FROM live_classroom_members WHERE live_class_id = ? AND user_id LIKE ?', [actualClassId, `sfu-cap-test-${actualClassId}-%`]);
      }

      // Verify staff-only speaking permission changes and both grant/revoke calls.
      // Use the fresh login token from this test; it carries the current sessionVersion.
      // Perform this HTTP request before mocking fetch, because fetch also carries the test API request.
      const studentGrant = await apiJsonRaw<{ error: string }>(
        '/api/live-classroom/' + actualClassId + '/participants/' + studentUid + '/speaking-permission',
        { method: 'POST', token: studentToken, body: { canPublish: true } }
      );
      assert.equal(studentGrant.status, 403, 'students cannot grant their own microphone permission');

      const roomServiceCalls: Array<{ method: string; body: any; authorization: string }> = [];
      setLiveKitApiRequestOverrideForTests(async (_config, method, body, bearerToken) => {
        if (method === 'ListRooms') {
          const data = { rooms: [{ name: 'aec-' + actualClassId, numParticipants: 12, maxParticipants: 100 }] };
          return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
        }
        roomServiceCalls.push({ method, body, authorization: `Bearer ${bearerToken}` });
        const data = method === 'ListParticipants'
          ? { participants: [{
              identity: studentUid,
              name: 'AEC Test Student',
              metadata: JSON.stringify({ role: 'student' }),
              joinedAt: '2026-12-11T06:00:00.000Z',
              permission: { canPublish: false, canSubscribe: true },
            }] }
          : {};
        return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
      });
      try {
        const studentRoster = await apiJsonRaw<{ error: string }>(
          '/api/live-classroom/' + actualClassId + '/livekit-participants',
          { token: studentToken }
        );
        assert.equal(studentRoster.status, 403, 'students must not access the staff-only SFU participant roster');

        const roster = await apiJson<{ participants: Array<{ userId: string; displayName: string; canPublish: boolean }> }>(
          '/api/live-classroom/' + actualClassId + '/livekit-participants',
          { token: adminToken }
        );
        assert.equal(roster.status, 200);
        assert.equal(roster.data.participants.length, 1);
        assert.equal(roster.data.participants[0].userId, studentUid);
        assert.equal(roster.data.participants[0].displayName, 'AEC Test Student');
        assert.equal(roster.data.participants[0].canPublish, false);

        const studentHealth = await apiJsonRaw<{ error: string }>(
          '/api/live-classroom/admin-status',
          { token: studentToken }
        );
        assert.equal(studentHealth.status, 403, 'students must not access infrastructure monitoring');

        const health = await apiJson<{
          configured: boolean; reachable: boolean; activeRooms: number; connectedParticipants: number;
          participantCapacity: number; classes: Array<{ state: string; capacityVerified: boolean; connectedParticipants: number }>;
        }>('/api/live-classroom/admin-status', { token: adminToken });
        assert.equal(health.status, 200);
        assert.equal(health.data.configured, true);
        assert.equal(health.data.reachable, true);
        assert.equal(health.data.activeRooms, 1);
        assert.equal(health.data.connectedParticipants, 12);
        assert.equal(health.data.participantCapacity, 100);
        assert.equal(health.data.classes[0].state, 'connected');
        assert.equal(health.data.classes[0].capacityVerified, true);
        assert.equal(JSON.stringify(health.data).includes(testLiveKitSecret), false, 'monitoring response must never expose private SFU credentials');

        const grant = await apiJson<{ updated: boolean; canPublish: boolean }>(
          '/api/live-classroom/' + actualClassId + '/participants/' + studentUid + '/speaking-permission',
          { method: 'POST', token: adminToken, body: { canPublish: true } }
        );
        assert.equal(grant.status, 200);
        assert.equal(grant.data.updated, true);
        assert.equal(grant.data.canPublish, true);

        const revoke = await apiJson<{ updated: boolean; canPublish: boolean }>(
          '/api/live-classroom/' + actualClassId + '/participants/' + studentUid + '/speaking-permission',
          { method: 'POST', token: adminToken, body: { canPublish: false } }
        );
        assert.equal(revoke.status, 200);
        assert.equal(revoke.data.canPublish, false);
        assert.equal(roomServiceCalls.length, 3);
        assert.deepEqual(roomServiceCalls.map((call) => call.method), ['ListParticipants', 'UpdateParticipant', 'UpdateParticipant']);
        assert.ok(roomServiceCalls.every((call) => call.authorization.startsWith('Bearer ')));
        const permissionUpdates = roomServiceCalls.filter((call) => call.method === 'UpdateParticipant');
        assert.deepEqual(permissionUpdates.map((call) => call.body.permission.canPublish), [true, false]);
      } finally {
        setLiveKitApiRequestOverrideForTests();
      }
    } finally {
      await db.run("UPDATE live_classes SET class_mode = 'p2p' WHERE id = ?", [actualClassId]);
      if (previousLiveKitEnv.url === undefined) delete process.env.LIVEKIT_URL; else process.env.LIVEKIT_URL = previousLiveKitEnv.url;
      if (previousLiveKitEnv.key === undefined) delete process.env.LIVEKIT_API_KEY; else process.env.LIVEKIT_API_KEY = previousLiveKitEnv.key;
      if (previousLiveKitEnv.secret === undefined) delete process.env.LIVEKIT_API_SECRET; else process.env.LIVEKIT_API_SECRET = previousLiveKitEnv.secret;
    }

    const wrongBatchClass = await apiJson<{ liveClass: { id: string } }>('/api/teacher/live-classes', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'AEC Unassigned Batch Access Test',
        classMode: 'p2p',
        instructorId: course.instructor_id,
        courseId: course.id,
        batchId: wrongBatchId,
        scheduledAtLabel: 'Now',
        scheduledIso,
        durationMinutes: 45,
        seatsTotal: 6,
      },
    });
    assert.equal(wrongBatchClass.status, 201, JSON.stringify(wrongBatchClass.data));
    wrongBatchClassId = wrongBatchClass.data.liveClass.id;
    const wrongBatchStarted = await apiJson('/api/live-classroom/' + wrongBatchClassId + '/start', {
      method: 'POST', token: adminToken,
    });
    assert.equal(wrongBatchStarted.status, 200);
    const wrongBatchJoin = await apiJson<{ error: string }>('/api/live-classroom/' + wrongBatchClassId + '/join', {
      method: 'POST', token: studentToken,
    });
    assert.equal(wrongBatchJoin.status, 403, 'A student enrolled in another batch of the same course must be denied');
    assert.match(wrongBatchJoin.data.error, /not allowed|অনুমতি/i);

    // An enrolled learner who is currently not joined must not be able to spoof a peer-left event.
    const peerLeftBeforeUnauthorizedLeave = await db.get<{ total: number }>(
      "SELECT COUNT(*) AS total FROM live_classroom_signals WHERE live_class_id = ? AND from_user_id = ? AND signal_type = 'peer-left'",
      [actualClassId, studentUid]
    );
    const leaveWithoutJoining = await apiJson<{ error: string }>(
      '/api/live-classroom/' + actualClassId + '/leave',
      { method: 'POST', token: studentToken }
    );
    assert.equal(leaveWithoutJoining.status, 403);
    const spoofedLeaveSignals = await db.get<{ total: number }>(
      "SELECT COUNT(*) AS total FROM live_classroom_signals WHERE live_class_id = ? AND from_user_id = ? AND signal_type = 'peer-left'",
      [actualClassId, studentUid]
    );
    assert.equal(
      Number(spoofedLeaveSignals?.total || 0),
      Number(peerLeftBeforeUnauthorizedLeave?.total || 0),
      'An unauthorized leave request must not create an additional peer-left signal',
    );

    const previousTurnUrls = process.env.AEC_TURN_URLS;
    const previousTurnSecret = process.env.AEC_TURN_SHARED_SECRET;
    const turnTestSecret = 'aec-test-turn-shared-secret-that-is-long-enough';
    process.env.AEC_TURN_URLS = 'turn:turn.example.test:3478?transport=udp,turns:turn.example.test:5349?transport=tcp';
    process.env.AEC_TURN_SHARED_SECRET = turnTestSecret;
    const studentJoin = await (async () => {
      try {
        return await apiJson<{
          peers: Array<{ user_id: string }>;
          iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
        }>(
          '/api/live-classroom/' + actualClassId + '/join',
          { method: 'POST', token: studentToken }
        );
      } finally {
        if (previousTurnUrls === undefined) delete process.env.AEC_TURN_URLS;
        else process.env.AEC_TURN_URLS = previousTurnUrls;
        if (previousTurnSecret === undefined) delete process.env.AEC_TURN_SHARED_SECRET;
        else process.env.AEC_TURN_SHARED_SECRET = previousTurnSecret;
      }
    })();
    assert.equal(studentJoin.status, 200);
    const turnServer = studentJoin.data.iceServers.find((server) => Array.isArray(server.urls) && server.urls.some((url) => url.startsWith('turn:')));
    assert.ok(turnServer, 'Configured TURN servers should be returned to an authenticated classroom participant');
    assert.match(turnServer.username || '', /^\d+:.+$/);
    const turnExpiry = Number((turnServer.username || '').split(':', 1)[0]);
    assert.ok(turnExpiry > Math.floor(Date.now() / 1000), 'TURN username expiry must be in the future');
    assert.ok(turnExpiry <= Math.floor(Date.now() / 1000) + 60 * 60 + 5, 'TURN credentials must expire within one hour');
    assert.ok(Array.isArray(turnServer.urls) && turnServer.urls.length === 2, 'Both configured TURN transports should be returned');
    assert.equal(
      turnServer.credential,
      crypto.createHmac('sha1', turnTestSecret).update(turnServer.username || '').digest('base64'),
      'TURN credentials must be short-lived coturn REST HMAC credentials, not the shared secret',
    );
    assert.ok((turnServer.username || '').endsWith(`:${studentUid}`), 'TURN credentials must be scoped to the authenticated user');
    assert.equal(JSON.stringify(studentJoin.data).includes(turnTestSecret), false, 'the private TURN shared secret must never be returned to clients');
    const fallbackJoin = await apiJson<{
      iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
    }>(
      '/api/live-classroom/' + actualClassId + '/join',
      { method: 'POST', token: studentToken },
    );
    assert.equal(fallbackJoin.status, 200);
    assert.equal(fallbackJoin.data.iceServers.length, 1, 'Without TURN configuration, the join API must return only the STUN fallback');
    assert.deepEqual(fallbackJoin.data.iceServers[0].urls, ['stun:stun.l.google.com:19302']);
    assert.equal(fallbackJoin.data.iceServers[0].credential, undefined);
    const adminJoin = await apiJson<{ self: { userId: string } }>('/api/live-classroom/' + actualClassId + '/join', {
      method: 'POST', token: adminToken,
    });
    assert.equal(adminJoin.status, 200);
    const peerJoined = await apiJson<{ signals: Array<{ type: string; payload: { userId?: string } }> }>(
      '/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()),
      { token: studentToken }
    );
    assert.equal(peerJoined.status, 200);
    assert.ok(peerJoined.data.signals.some((signal) => signal.type === 'peer-joined' && signal.payload.userId === adminJoin.data.self.userId));

    // Simulate five minutes of verified classroom heartbeats without waiting in real time.
    const attendanceSessionDate = new Date().toISOString().slice(0, 10);
    await db.run(
      'UPDATE live_classroom_members SET joined_at = ?, last_seen_at = ?, left_at = NULL WHERE live_class_id = ? AND user_id = ?',
      [new Date(Date.now() - 6 * 60 * 1000).toISOString(), new Date().toISOString(), actualClassId, studentUid]
    );
    const attendancePoll = await apiJson('/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()), {
      token: studentToken,
    });
    assert.equal(attendancePoll.status, 200);
    const autoAttendance = await db.get<{ count: number; status: string; recorded_by: string }>(
      'SELECT COUNT(*) AS count, MAX(status) AS status, MAX(recorded_by) AS recorded_by FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ?',
      [studentUid, course.id, attendanceSessionDate, 'online']
    );
    assert.equal(Number(autoAttendance?.count || 0), 1, 'Five minutes of live-class presence should create one attendance record');
    assert.equal(autoAttendance?.status, 'present');
    assert.equal(autoAttendance?.recorded_by, 'AEC Live Classroom (automatic)');
    await apiJson('/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()), {
      token: studentToken,
    });
    const duplicateAttendance = await db.get<{ count: number }>(
      'SELECT COUNT(*) AS count FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ?',
      [studentUid, course.id, attendanceSessionDate, 'online']
    );
    assert.equal(Number(duplicateAttendance?.count || 0), 1, 'Repeated heartbeats must not duplicate attendance');

    // A heartbeat gap longer than two minutes must restart the presence window.
    await db.run(
      'UPDATE live_classroom_members SET joined_at = ?, last_seen_at = ?, left_at = NULL WHERE live_class_id = ? AND user_id = ?',
      [new Date(Date.now() - 10 * 60 * 1000).toISOString(), new Date(Date.now() - 3 * 60 * 1000).toISOString(), actualClassId, studentUid]
    );
    const staleHeartbeatPoll = await apiJson('/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()), {
      token: studentToken,
    });
    assert.equal(staleHeartbeatPoll.status, 200);
    const refreshedMembership = await db.get<{ joined_at: string }>(
      'SELECT joined_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ?',
      [actualClassId, studentUid]
    );
    assert.ok(Date.now() - Date.parse(String(refreshedMembership?.joined_at || '')) < 60_000,
      'A stale heartbeat must reset joined_at instead of counting the disconnected interval');
    const attendanceAfterStaleGap = await db.get<{ count: number }>(
      'SELECT COUNT(*) AS count FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ?',
      [studentUid, course.id, attendanceSessionDate, 'online']
    );
    assert.equal(Number(attendanceAfterStaleGap?.count || 0), 1,
      'A stale reconnect must not create a second attendance record');

    const sent = await apiJson<{ accepted: boolean }>(
      '/api/live-classroom/' + actualClassId + '/signals',
      { method: 'POST', token: studentToken, body: { type: 'chat', payload: { text: 'Hello AEC classroom' } } }
    );
    assert.equal(sent.status, 202);
    const polled = await apiJson<{ signals: Array<{ type: string; payload: { text?: string } }> }>(
      '/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()),
      { token: adminToken }
    );
    assert.equal(polled.status, 200);
    assert.ok(polled.data.signals.some((signal) => signal.type === 'chat' && signal.payload.text === 'Hello AEC classroom'));

    // A learner cannot enter a second room, and concurrent joins to two rooms must have exactly one winner.
    const createConcurrentClass = async (title: string) => {
      const created = await apiJson<{ liveClass: { id: string } }>('/api/teacher/live-classes', {
        method: 'POST',
        token: adminToken,
        body: {
          title,
          classMode: 'p2p',
          instructorId: course.instructor_id,
          courseId: course.id,
          batchId,
          scheduledAtLabel: 'Now',
          scheduledIso,
          durationMinutes: 45,
          seatsTotal: 6,
        },
      });
      assert.equal(created.status, 201);
      const classId = created.data.liveClass.id;
      const started = await apiJson('/api/live-classroom/' + classId + '/start', {
        method: 'POST', token: adminToken,
      });
      assert.equal(started.status, 200);
      return classId;
    };
    const secondClassId = await createConcurrentClass('AEC Second Live Classroom Test');
    const thirdClassId = await createConcurrentClass('AEC Third Live Classroom Test');
    try {
      const blockedSecondJoin = await apiJson<{ error: string }>('/api/live-classroom/' + secondClassId + '/join', {
        method: 'POST', token: studentToken,
      });
      assert.equal(blockedSecondJoin.status, 409);
      assert.match(blockedSecondJoin.data.error, /অন্য একটি লাইভ ক্লাসে যুক্ত আছেন/);

      const leaveFirst = await apiJson('/api/live-classroom/' + actualClassId + '/leave', {
        method: 'POST', token: studentToken,
      });
      assert.equal(leaveFirst.status, 200);
      const peerLeft = await apiJson<{ signals: Array<{ type: string; payload: { userId?: string } }> }>(
        '/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()),
        { token: adminToken }
      );
      assert.equal(peerLeft.status, 200);
      assert.ok(peerLeft.data.signals.some((signal) => signal.type === 'peer-left' && signal.payload.userId === studentUid));
      const rejoinedFirst = await apiJson('/api/live-classroom/' + actualClassId + '/join', {
        method: 'POST', token: studentToken,
      });
      assert.equal(rejoinedFirst.status, 200);
      const peerRejoined = await apiJson<{ signals: Array<{ type: string; payload: { userId?: string } }> }>(
        '/api/live-classroom/' + actualClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()),
        { token: adminToken }
      );
      assert.ok(peerRejoined.data.signals.some((signal) => signal.type === 'peer-joined' && signal.payload.userId === studentUid));
      const leaveAfterRejoin = await apiJson('/api/live-classroom/' + actualClassId + '/leave', {
        method: 'POST', token: studentToken,
      });
      assert.equal(leaveAfterRejoin.status, 200);

      const simultaneousJoins = await Promise.all([
        apiJson('/api/live-classroom/' + secondClassId + '/join', { method: 'POST', token: studentToken }),
        apiJson('/api/live-classroom/' + thirdClassId + '/join', { method: 'POST', token: studentToken }),
      ]);
      assert.deepEqual(simultaneousJoins.map((result) => result.status).sort(), [200, 409]);
      const winningClassId = simultaneousJoins[0].status === 200 ? secondClassId : thirdClassId;
      const losingClassId = winningClassId === secondClassId ? thirdClassId : secondClassId;
      const blockedConcurrentJoin = simultaneousJoins[0].status === 409 ? simultaneousJoins[0] : simultaneousJoins[1];
      assert.match(String((blockedConcurrentJoin.data as { error?: string }).error || ''), /অন্য একটি লাইভ ক্লাসে যুক্ত আছেন/);

      const winningEnded = await apiJson<{ status: string }>('/api/live-classroom/' + winningClassId + '/end', {
        method: 'POST', token: adminToken,
      });
      assert.equal(winningEnded.status, 200);
      const classEndedSignal = await apiJson<{ signals: Array<{ type: string }> }>(
        '/api/live-classroom/' + winningClassId + '/signals?after=' + encodeURIComponent(new Date(Date.now() - 60000).toISOString()),
        { token: studentToken }
      );
      assert.ok(classEndedSignal.data.signals.some((signal) => signal.type === 'class-ended'));
      const leaveWinning = await apiJson('/api/live-classroom/' + winningClassId + '/leave', {
        method: 'POST', token: studentToken,
      });
      assert.equal(leaveWinning.status, 200);
      const allowedAfterLeave = await apiJson('/api/live-classroom/' + losingClassId + '/join', {
        method: 'POST', token: studentToken,
      });
      assert.equal(allowedAfterLeave.status, 200, 'After leaving the ended room, the student may join another class');
      const leaveAllowedRoom = await apiJson('/api/live-classroom/' + losingClassId + '/leave', {
        method: 'POST', token: studentToken,
      });
      assert.equal(leaveAllowedRoom.status, 200);

      // A client that disappears without sending Leave must not hold the
      // student's single-room lock forever. Reclaim it after the 2-minute heartbeat timeout.
      const staleMembershipJoin = await apiJson('/api/live-classroom/' + actualClassId + '/join', {
        method: 'POST', token: studentToken,
      });
      assert.equal(staleMembershipJoin.status, 200);
      await db.run(
        'UPDATE live_classroom_members SET last_seen_at = ?, left_at = NULL WHERE live_class_id = ? AND user_id = ?',
        [new Date(Date.now() - 3 * 60 * 1000).toISOString(), actualClassId, studentUid]
      );
      const reclaimedStaleRoom = await apiJson('/api/live-classroom/' + losingClassId + '/join', {
        method: 'POST', token: studentToken,
      });
      assert.equal(reclaimedStaleRoom.status, 200, 'A stale classroom heartbeat must release the old room lock');
      const leaveReclaimedRoom = await apiJson('/api/live-classroom/' + losingClassId + '/leave', {
        method: 'POST', token: studentToken,
      });
      assert.equal(leaveReclaimedRoom.status, 200);
    } finally {
      for (const classId of [secondClassId, thirdClassId]) {
        await db.run('DELETE FROM live_classroom_student_locks WHERE live_class_id = ?', [classId]);
        await db.run('DELETE FROM live_classroom_signals WHERE live_class_id = ?', [classId]);
        await db.run('DELETE FROM live_classroom_members WHERE live_class_id = ?', [classId]);
        await db.run('DELETE FROM live_classes WHERE id = ?', [classId]);
      }
    }

    await db.run("UPDATE live_classes SET class_mode = 'livekit' WHERE id = ?", [actualClassId]);
    const previousEndLiveKitEnv = {
      url: process.env.LIVEKIT_URL,
      key: process.env.LIVEKIT_API_KEY,
      secret: process.env.LIVEKIT_API_SECRET,
    };
    const deletedLiveKitRooms: Array<Record<string, unknown>> = [];
    process.env.LIVEKIT_URL = 'wss://live.example.test';
    process.env.LIVEKIT_API_KEY = 'aec-test-api-key';
    process.env.LIVEKIT_API_SECRET = 'aec-test-secret-that-is-at-least-thirty-two-characters';
    setLiveKitApiRequestOverrideForTests(async (_config, method, body) => {
      assert.equal(method, 'DeleteRoom', 'ending an SFU class must delete its LiveKit room');
      deletedLiveKitRooms.push(body);
      return { status: 200, ok: true, json: async () => ({}), text: async () => '{}' };
    });
    let ended: Awaited<ReturnType<typeof apiJson<{ status: string; mediaRoomClosed?: boolean }>>>;
    try {
      ended = await apiJson<{ status: string; mediaRoomClosed?: boolean }>(
        '/api/live-classroom/' + actualClassId + '/end',
        { method: 'POST', token: adminToken }
      );
    } finally {
      setLiveKitApiRequestOverrideForTests();
      if (previousEndLiveKitEnv.url === undefined) delete process.env.LIVEKIT_URL; else process.env.LIVEKIT_URL = previousEndLiveKitEnv.url;
      if (previousEndLiveKitEnv.key === undefined) delete process.env.LIVEKIT_API_KEY; else process.env.LIVEKIT_API_KEY = previousEndLiveKitEnv.key;
      if (previousEndLiveKitEnv.secret === undefined) delete process.env.LIVEKIT_API_SECRET; else process.env.LIVEKIT_API_SECRET = previousEndLiveKitEnv.secret;
    }
    assert.equal(ended.status, 200);
    assert.equal(ended.data.status, 'ended');
    assert.equal(ended.data.mediaRoomClosed, true);
    assert.deepEqual(deletedLiveKitRooms, [{ room: 'aec-' + actualClassId }]);
    const afterEnd = await apiJson('/api/live-classroom/' + actualClassId + '/join', {
      method: 'POST', token: studentToken,
    });
    assert.equal(afterEnd.status, 409);
  } finally {
    if (wrongBatchClassId) {
      await db.run('DELETE FROM live_classroom_student_locks WHERE live_class_id = ?', [wrongBatchClassId]);
      await db.run('DELETE FROM live_classroom_signals WHERE live_class_id = ?', [wrongBatchClassId]);
      await db.run('DELETE FROM live_classroom_members WHERE live_class_id = ?', [wrongBatchClassId]);
      await db.run('DELETE FROM live_classes WHERE id = ?', [wrongBatchClassId]);
    }
    const autoAttendanceKeys = await db.all<{ record_id: string }>(
      'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND mode = ?',
      [studentUid, course.id, 'online']
    );
    for (const key of autoAttendanceKeys) {
      await db.run('DELETE FROM attendance_records WHERE id = ?', [key.record_id]);
    }
    await db.run(
      'DELETE FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND mode = ?',
      [studentUid, course.id, 'online']
    );
    await db.run('DELETE FROM live_classroom_signals WHERE live_class_id = ?', [actualClassId]);
    await db.run('DELETE FROM live_classroom_members WHERE live_class_id = ?', [actualClassId]);
    await db.run('DELETE FROM live_classes WHERE id = ?', [actualClassId]);
    await db.run('DELETE FROM enrollments WHERE user_id = ? AND course_id = ?', [studentUid, course.id]);
    await db.run('DELETE FROM course_batches WHERE id IN (?, ?)', [batchId, wrongBatchId]);
  }
});

test('lesson quiz endpoint hides answer keys from learners until submission', async () => {
  const availableCourse = await db.get<{ id: string }>(
    'SELECT c.id FROM courses c WHERE c.published = 1 AND c.trashed = 0 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = ? AND e.course_id = c.id) ORDER BY c.id LIMIT 1',
    [studentUid],
  );
  assert.ok(availableCourse, 'Expected a published course without an existing student enrollment');
  const courseId = availableCourse.id;
  const lessonId = 'lesson-quiz-answer-redaction-test';
  const enrollmentId = 'lesson-quiz-answer-redaction-enrollment';
  await db.run(
    'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, status) VALUES (?, ?, ?, ?, ?)',
    [enrollmentId, studentUid, courseId, new Date().toISOString(), 'active'],
  );
  await db.run(
    'INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, is_published, video_url, lecture_notes, is_free_preview, quiz_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      lessonId,
      courseId,
      'Quiz Answer Redaction Test',
      'Module 1',
      999,
      5,
      1,
      '',
      '',
      1,
      JSON.stringify([{
        id: 'redaction-question-1',
        question: 'Which option is correct?',
        options: ['Option A', 'Option B'],
        correctIndex: 1,
        explanation: 'Option B is correct because this is a test fixture.',
      }]),
    ],
  );

  try {
    const learnerResponse = await apiJson<{
      lessons: Array<{ id: string; quizQuestions: Array<Record<string, unknown>> }>;
    }>(`/api/courses/${courseId}/lessons`);
    assert.equal(learnerResponse.status, 200);
    const learnerQuestion = learnerResponse.data.lessons.find((lesson) => lesson.id === lessonId)?.quizQuestions[0];
    assert.ok(learnerQuestion, 'Expected the public free-preview quiz question');
    assert.deepEqual(learnerQuestion.options, ['Option A', 'Option B']);
    assert.equal(Object.hasOwn(learnerQuestion, 'correctIndex'), false);
    assert.equal(Object.hasOwn(learnerQuestion, 'explanation'), false);

    const enrolledLearnerResponse = await apiJson<{
      lessons: Array<{ id: string; quizQuestions: Array<Record<string, unknown>> }>;
    }>(`/api/courses/${courseId}/lessons`, { token: studentToken });
    assert.equal(enrolledLearnerResponse.status, 200);
    const enrolledQuestion = enrolledLearnerResponse.data.lessons.find((lesson) => lesson.id === lessonId)?.quizQuestions[0];
    assert.ok(enrolledQuestion, 'Expected the enrolled learner to receive the quiz question');
    assert.deepEqual(enrolledQuestion.options, ['Option A', 'Option B']);
    assert.equal(Object.hasOwn(enrolledQuestion, 'correctIndex'), false);
    assert.equal(Object.hasOwn(enrolledQuestion, 'explanation'), false);

    const staffResponse = await apiJson<{
      lessons: Array<{ id: string; quizQuestions: Array<Record<string, unknown>> }>;
    }>(`/api/courses/${courseId}/lessons`, { token: adminToken });
    assert.equal(staffResponse.status, 200);
    const staffQuestion = staffResponse.data.lessons.find((lesson) => lesson.id === lessonId)?.quizQuestions[0];
    assert.ok(staffQuestion, 'Expected Admin to retain the full quiz authoring payload');
    assert.equal(staffQuestion.correctIndex, 1);
    assert.equal(staffQuestion.explanation, 'Option B is correct because this is a test fixture.');
  } finally {
    await db.run('DELETE FROM lessons WHERE id = ?', [lessonId]);
    await db.run('DELETE FROM enrollments WHERE id = ?', [enrollmentId]);
  }
});

test('Admin coupon and branch-manager CRUD requires PIN and persists create/update/delete', async () => {
  const suffix = String(Date.now());
  const couponCode = `QA${suffix.slice(-8)}`;
  const branchManagerId = `qa-branch-manager-${suffix}`;
  const branchManagerEmail = `qa-manager-${suffix}@example.com`;

  const couponWithoutPin = await apiJson('/api/admin/coupons', {
    method: 'POST', token: adminToken, skipPinToken: true,
    body: { code: couponCode, discountPercent: 15 },
  });
  assert.equal(couponWithoutPin.status, 403);

  const createdCoupon = await apiJson<{ id: string; code: string; discountPercent: number }>('/api/admin/coupons', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { code: couponCode.toLowerCase(), discountPercent: 15, active: true },
  });
  assert.equal(createdCoupon.status, 201);
  assert.equal(createdCoupon.data.code, couponCode);
  assert.equal(createdCoupon.data.discountPercent, 15);

  const updatedCoupon = await apiJson<{ id: string; code: string; discountPercent: number }>('/api/admin/coupons', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { code: couponCode, discountPercent: 25, active: false },
  });
  assert.equal(updatedCoupon.status, 200);
  assert.equal(updatedCoupon.data.id, createdCoupon.data.id);
  const couponRow = await db.get<{ discount_percent: number; active: number }>(
    'SELECT discount_percent, active FROM coupons WHERE id = ?', [createdCoupon.data.id],
  );
  assert.equal(Number(couponRow?.discount_percent), 25);
  assert.equal(Number(couponRow?.active), 0);

  const deletedCoupon = await apiJson('/api/admin/coupons/' + encodeURIComponent(createdCoupon.data.id), {
    method: 'DELETE', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(deletedCoupon.status, 200);
  assert.equal(await db.get('SELECT id FROM coupons WHERE id = ?', [createdCoupon.data.id]), undefined);

  const managerWithoutPin = await apiJson('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, skipPinToken: true,
    body: { id: branchManagerId, name: 'QA Manager', email: branchManagerEmail, branchName: 'QA Campus' },
  });
  assert.equal(managerWithoutPin.status, 403);

  const createdManager = await apiJson<{ id: string }>('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { id: branchManagerId, name: 'QA Manager', email: branchManagerEmail.toUpperCase(), branchName: 'QA Campus', city: 'Chattogram', phone: '01700000000' },
  });
  assert.equal(createdManager.status, 201);
  assert.equal(createdManager.data.id, branchManagerId);

  const updatedManager = await apiJson<{ id: string }>('/api/admin/branch-managers', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { id: branchManagerId, name: 'QA Manager Updated', email: branchManagerEmail, branchName: 'QA Campus 2', city: 'Dhaka', phone: '01800000000' },
  });
  assert.equal(updatedManager.status, 200);
  const managerRow = await db.get<{ name: string; email: string; branch_name: string; city: string }>(
    'SELECT name, email, branch_name, city FROM branch_managers WHERE id = ?', [branchManagerId],
  );
  assert.equal(managerRow?.name, 'QA Manager Updated');
  assert.equal(managerRow?.email, branchManagerEmail);
  assert.equal(managerRow?.branch_name, 'QA Campus 2');
  assert.equal(managerRow?.city, 'Dhaka');

  const deletedManager = await apiJson('/api/admin/branch-managers/' + encodeURIComponent(branchManagerId), {
    method: 'DELETE', token: adminToken, pinToken: adminPinToken,
  });
  assert.equal(deletedManager.status, 200);
  assert.equal(await db.get('SELECT id FROM branch_managers WHERE id = ?', [branchManagerId]), undefined);
});

test('6h. Website and Native Admin share homepage Page Builder, teacher, testimonial, navigation, SEO and Media Library settings', async () => {
  type SharedCmsSettings = {
    settings: {
      logoUrl?: string;
      announcementText?: string;
      homeSectionOrder?: string[];
      homeSectionVisibility?: Record<string, boolean>;
      homeSectionVisibilityEdited?: string[];
      landingPageCopy?: Record<string, Record<string, string>>;
      landingPageSeo?: Record<string, Record<string, string>>;
      customHomepageSections?: Array<Record<string, unknown>>;
      teachers?: Array<Record<string, unknown>>;
      testimonials?: Array<Record<string, unknown>>;
      navigationMenus?: Array<Record<string, unknown>>;
      mediaLibrary?: Array<{ id: string; name: string; url: string; folder: string; addedAtIso: string }>;
      categories?: Array<Record<string, unknown>>;
    };
  };
  const before = await apiJson<SharedCmsSettings>('/api/bootstrap');
  assert.equal(before.status, 200);
  const original = before.data.settings;
  const marker = 'native-admin-page-builder-' + Date.now();
  const asset = {
    id: marker + '-asset',
    name: 'Native Admin Page Builder QA image',
    url: '/uploads/native-admin-page-builder-qa.png',
    folder: 'page-builder',
    addedAtIso: new Date().toISOString(),
  };
  const section = {
    id: marker + '-section',
    titleBn: 'পরীক্ষামূলক হোমপেজ সেকশন',
    titleEn: 'Native Admin Page Builder QA Section',
    descriptionBn: 'বাংলা বিবরণ',
    descriptionEn: 'Shared website and app preview test',
    imageUrl: asset.url,
    backgroundColor: '#111827',
    borderColor: '#f97316',
    glowEnabled: true,
    hoverLightEnabled: true,
    active: true,
    order: 1,
  };
  const teacher = {
    id: marker + '-teacher',
    name: 'AEC QA Teacher',
    nameBn: 'এ ই সি শিক্ষক',
    title: 'English Mentor',
    titleBn: 'ইংরেজি মেন্টর',
    imageUrl: asset.url,
    active: true,
  };
  const testimonial = {
    id: marker + '-testimonial',
    quoteBn: 'চমৎকার শেখার অভিজ্ঞতা।',
    quoteEn: 'A shared CMS testimonial.',
    nameBn: 'পরীক্ষার্থী',
    nameEn: 'QA Learner',
    roleBn: 'শিক্ষার্থী',
    roleEn: 'Student',
    imageUrl: asset.url,
    active: true,
  };
  const menu = {
    id: marker + '-menu',
    group: 'primary',
    view: 'landing-english',
    labelBn: 'ইংরেজি কোর্স',
    labelEn: 'English Courses',
    active: true,
    order: 1,
  };
  const nextOrder = ['catalog', 'teachers', 'testimonials', 'footer'];
  const category = {
    id: marker + '-category', slug: marker + '-category', nameBn: 'পরীক্ষামূলক ক্যাটাগরি',
    nameEn: 'Native Admin Category QA', badge: 'QA', icon: 'book', colorFrom: '#38BDF8',
    colorTo: '#2563EB', active: false, order: 1, featured: true,
    descriptionBn: 'ক্যাটাগরি সংরক্ষণ পরীক্ষা', descriptionEn: 'Category settings persistence test',
  };
  try {
    const saved = await apiJson('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        logoUrl: asset.url,
        announcementText: 'Native Admin shared announcement QA',
        homeSectionOrder: nextOrder,
        homeSectionVisibility: { ...(original.homeSectionVisibility || {}), teachers: false, catalog: true },
        homeSectionVisibilityEdited: ['teachers', 'catalog'],
        landingPageCopy: {
          ...(original.landingPageCopy || {}),
          'landing-english': {
            titleBn: 'ইংরেজি শিখুন',
            titleEn: 'QA English Landing Page',
            descriptionBn: 'বাংলা পেজ বিবরণ',
            descriptionEn: 'Shared landing page copy',
          },
        },
        landingPageSeo: {
          ...(original.landingPageSeo || {}),
          'landing-english': {
            title: 'QA English SEO title',
            description: 'Shared website and app SEO metadata',
            canonicalUrl: 'https://alomsenglishcenter.com/?view=landing-english',
            ogImageUrl: asset.url,
            robots: 'index, follow',
          },
        },
        customHomepageSections: [section],
        teachers: [teacher],
        testimonials: [testimonial],
        navigationMenus: [menu],
        mediaLibrary: [asset, ...(original.mediaLibrary || []).filter((item) => item.id !== asset.id)].slice(0, 80),
        categories: [category, ...(original.categories || []).filter((item) => item.id !== category.id)],
      },
    });
    assert.equal(saved.status, 200);

    const shared = await apiJson<SharedCmsSettings>('/api/bootstrap');
    assert.equal(shared.status, 200);
    assert.equal(shared.data.settings.logoUrl, asset.url);
    assert.equal(shared.data.settings.announcementText, 'Native Admin shared announcement QA');
    assert.deepEqual(shared.data.settings.homeSectionOrder, nextOrder);
    assert.equal(shared.data.settings.homeSectionVisibility?.teachers, false);
    assert.equal(shared.data.settings.landingPageCopy?.['landing-english']?.titleEn, 'QA English Landing Page');
    assert.equal(shared.data.settings.landingPageSeo?.['landing-english']?.canonicalUrl, 'https://alomsenglishcenter.com/?view=landing-english');
    assert.equal(shared.data.settings.customHomepageSections?.[0]?.id, section.id);
    assert.equal(shared.data.settings.customHomepageSections?.[0]?.imageUrl, asset.url);
    assert.equal(shared.data.settings.teachers?.[0]?.id, teacher.id);
    assert.equal(shared.data.settings.teachers?.[0]?.imageUrl, asset.url);
    assert.equal(shared.data.settings.testimonials?.[0]?.id, testimonial.id);
    assert.equal(shared.data.settings.navigationMenus?.[0]?.view, 'landing-english');
    assert.ok(shared.data.settings.mediaLibrary?.some((item) => item.id === asset.id && item.url === asset.url));
    const savedCategory = shared.data.settings.categories?.find((item) => item.id === category.id);
    assert.ok(savedCategory, 'Admin Category Builder changes must persist through the shared settings API');
    assert.equal(savedCategory?.slug, category.slug);
    assert.equal(savedCategory?.nameEn, category.nameEn);
    assert.equal(savedCategory?.active, false, 'hidden category state must persist');
    assert.equal(savedCategory?.order, 1, 'category ordering must persist');
  } finally {
    const restored = await apiJson('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        logoUrl: original.logoUrl || '',
        announcementText: original.announcementText || '',
        homeSectionOrder: original.homeSectionOrder || [],
        homeSectionVisibility: original.homeSectionVisibility || {},
        homeSectionVisibilityEdited: original.homeSectionVisibilityEdited || [],
        landingPageCopy: original.landingPageCopy || {},
        landingPageSeo: original.landingPageSeo || {},
        customHomepageSections: original.customHomepageSections || [],
        teachers: original.teachers || [],
        testimonials: original.testimonials || [],
        navigationMenus: original.navigationMenus || [],
        mediaLibrary: (original.mediaLibrary || []).filter((item) => item.id !== asset.id),
        categories: original.categories || [],
      },
    });
    assert.equal(restored.status, 200);
  }
});


test('employee student and payment workspaces are isolated to the assigned active branch', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required for employee branch-scope tests.');
  const branches = await db.all<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.equal(branches.length, 1, 'An active branch is required for employee branch-scope tests.');
  const assignedBranch = branches[0];
  const marker = crypto.randomUUID();
  const otherBranch = { id: 'qa-branch-' + marker };
  await db.run(
    'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 9999)',
    [otherBranch.id, 'পরীক্ষামূলক শাখা', 'QA Isolation Branch', 'QA address', 'QA address', 'Rangpur', '',]
  );
  const employeeEmail = 'branch-scope-' + marker + '@example.com';
  const studentOneEmail = 'branch-student-one-' + marker + '@example.com';
  const studentTwoEmail = 'branch-student-two-' + marker + '@example.com';
  const employeePaymentId = 'branch-payment-one-' + marker;
  const otherPaymentId = 'branch-payment-two-' + marker;
  let employeeUid = '';
  let studentOneUid = '';
  let studentTwoUid = '';
  try {
    const created = await apiJson<{ user: { uid: string; role: string } }>('/api/admin/employees', {
      method: 'POST', token: adminToken,
      body: {
        displayName: 'Branch Scope QA Officer', email: employeeEmail, password: 'BranchScopeSecure!2026',
        jobTitle: 'Accounts and Student Officer', branchId: assignedBranch.id,
        permissions: ['students.read', 'students.manage', 'payments.read', 'payments.verify'],
      },
    });
    assert.equal(created.status, 201);
    employeeUid = created.data.user.uid;
    assert.equal(created.data.user.role, 'employee');

    const login = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: employeeEmail, password: 'BranchScopeSecure!2026' },
    });
    assert.equal(login.status, 200);
    const employeeToken = login.data.token;

    const firstStudent = await apiJson<{ student: { uid: string } }>('/api/employee/students', {
      method: 'POST', token: employeeToken,
      body: { displayName: 'Branch One Student', email: studentOneEmail, password: 'StudentSecure!2026', phone: '' },
    });
    assert.equal(firstStudent.status, 201);
    studentOneUid = firstStudent.data.student.uid;

    const secondStudent = await apiJson<{ student: { uid: string } }>('/api/employee/students', {
      method: 'POST', token: employeeToken,
      body: { displayName: 'Branch Two Student', email: studentTwoEmail, password: 'StudentSecure!2026', phone: '' },
    });
    assert.equal(secondStudent.status, 201);
    studentTwoUid = secondStudent.data.student.uid;
    await db.run('UPDATE users SET branch_id = ? WHERE uid = ? AND role = ?', [otherBranch.id, studentTwoUid, 'student']);

    const students = await apiJson<{ students: Array<{ uid: string }> }>('/api/employee/students', { token: employeeToken });
    assert.equal(students.status, 200);
    assert.ok(students.data.students.some((student) => student.uid === studentOneUid));
    assert.ok(!students.data.students.some((student) => student.uid === studentTwoUid), 'Employee student list must exclude students assigned to another branch.');

    const now = new Date().toISOString();
    const paymentInsert = "INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)";
    await db.run(paymentInsert, [employeePaymentId, 'TX-' + marker + '-A', studentOneUid, 'Branch One Student', studentOneEmail, '', 'branch-course-a', 'Branch A QA Course', 'bKash', 1000, 1000, assignedBranch.id, now]);
    await db.run(paymentInsert, [otherPaymentId, 'TX-' + marker + '-B', studentTwoUid, 'Branch Two Student', studentTwoEmail, '', 'branch-course-b', 'Branch B QA Course', 'bKash', 2000, 2000, otherBranch.id, now]);

    const payments = await apiJson<{ payments: Array<{ id: string }> }>('/api/employee/payments', { token: employeeToken });
    assert.equal(payments.status, 200);
    assert.ok(payments.data.payments.some((payment) => payment.id === employeePaymentId));
    assert.ok(!payments.data.payments.some((payment) => payment.id === otherPaymentId), 'Employee payment list must exclude transactions from another branch.');

    const crossBranchVerify = await apiJson('/api/employee/payments/' + encodeURIComponent(otherPaymentId) + '/verify', {
      method: 'PATCH', token: employeeToken, body: { status: 'verified', note: 'Cross-branch access test' },
    });
    assert.equal(crossBranchVerify.status, 404, 'Employee must not verify a payment from another branch.');
    const unchanged = await db.get<{ status: string }>('SELECT status FROM payment_transactions WHERE id = ?', [otherPaymentId]);
    assert.equal(unchanged?.status, 'pending', 'Cross-branch payment must remain unchanged.');

    await db.run('UPDATE branches SET active = 0 WHERE id = ?', [assignedBranch.id]);
    const inactiveBranchAccess = await apiJson('/api/employee/students', { token: employeeToken });
    assert.equal(inactiveBranchAccess.status, 403, 'An employee whose assigned branch is inactive must lose branch-scoped access.');
  } finally {
    await db.run('UPDATE branches SET active = 1 WHERE id = ?', [assignedBranch.id]);
    await db.run('DELETE FROM payment_transactions WHERE id IN (?, ?)', [employeePaymentId, otherPaymentId]);
    await db.run('DELETE FROM branches WHERE id = ?', [otherBranch.id]);
    if (studentOneUid) await db.run("DELETE FROM users WHERE uid = ? AND role = 'student'", [studentOneUid]);
    if (studentTwoUid) await db.run("DELETE FROM users WHERE uid = ? AND role = 'student'", [studentTwoUid]);
    if (employeeUid) {
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [employeeUid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [employeeUid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [employeeUid]);
    }
  }
});



test('HR staff directory is permission-gated, branch-scoped, and excludes personal contact fields', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required for HR directory tests.');
  const branches = await db.all<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branches.length >= 1, 'An active branch is required to verify HR branch isolation.');
  const marker = crypto.randomUUID();
  const otherBranchId = 'qa-hr-isolation-' + marker;
  const hrEmail = 'hr-directory-' + marker + '@example.com';
  const otherEmail = 'hr-other-branch-' + marker + '@example.com';
  const noPermissionEmail = 'hr-no-permission-' + marker + '@example.com';
  const password = 'HrDirectorySecure!2026';
  const createdUids: string[] = [];
  try {
    await db.run(
      'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [otherBranchId, 'পরীক্ষা HR শাখা', 'QA HR Isolation Branch', '', '', 'Dhaka', '', 1, 9997],
    );
    const createEmployee = async (displayName: string, email: string, branchId: string, permissions: string[]) => {
      const response = await apiJson<{ user: { uid: string } }>('/api/admin/employees', {
        method: 'POST', token: adminToken,
        body: { displayName, email, password, jobTitle: 'HR Directory QA', branchId, permissions },
      });
      assert.equal(response.status, 201);
      createdUids.push(response.data.user.uid);
      return response.data.user.uid;
    };
    const hrUid = await createEmployee('HR Directory QA', hrEmail, branches[0].id, ['hr.directory.read']);
    await createEmployee('Other Branch HR QA', otherEmail, otherBranchId, ['hr.directory.read']);
    await createEmployee('No Permission HR QA', noPermissionEmail, branches[0].id, []);

    const hrLogin = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: hrEmail, password },
    });
    assert.equal(hrLogin.status, 200);
    const directory = await apiJson<{ staff: Array<Record<string, unknown>> }>('/api/employee/hr/staff-directory', { token: hrLogin.data.token });
    assert.equal(directory.status, 200);
    assert.ok(directory.data.staff.some((staff) => staff.uid === hrUid), 'HR should see employees assigned to their own branch.');
    assert.ok(!directory.data.staff.some((staff) => staff.uid === createdUids[1]), 'HR must not see employees assigned to another branch.');
    for (const staff of directory.data.staff) {
      assert.deepEqual(Object.keys(staff).sort(), ['active', 'displayName', 'jobTitle', 'uid']);
      assert.equal('email' in staff, false);
      assert.equal('phone' in staff, false);
      assert.equal('salary' in staff, false);
    }

    const noPermissionLogin = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: noPermissionEmail, password },
    });
    assert.equal(noPermissionLogin.status, 200);
    const denied = await apiJson('/api/employee/hr/staff-directory', { token: noPermissionLogin.data.token });
    assert.equal(denied.status, 403, 'Employee without hr.directory.read must not access the HR directory.');
  } finally {
    for (const uid of createdUids) {
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM user_sessions WHERE user_uid = ?', [uid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [uid]);
    }
    await db.run('DELETE FROM branches WHERE id = ?', [otherBranchId]);
  }
});


test('student overview returns only the authenticated student payment transactions', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required for student payment privacy tests.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id);
  const marker = crypto.randomUUID();
  const employeeEmail = 'student-payment-scope-' + marker + '@example.com';
  const studentOneEmail = 'student-payment-one-' + marker + '@example.com';
  const studentTwoEmail = 'student-payment-two-' + marker + '@example.com';
  const paymentOneId = 'student-private-payment-one-' + marker;
  const paymentTwoId = 'student-private-payment-two-' + marker;
  let employeeUid = '';
  let studentOneUid = '';
  let studentTwoUid = '';
  try {
    const employee = await apiJson<{ user: { uid: string } }>('/api/admin/employees', {
      method: 'POST', token: adminToken,
      body: {
        displayName: 'Student Payment Privacy QA', email: employeeEmail, password: 'StudentPaymentSecure!2026',
        jobTitle: 'Student Records Officer', branchId: branch.id, permissions: ['students.manage'],
      },
    });
    assert.equal(employee.status, 201);
    employeeUid = employee.data.user.uid;
    const employeeLogin = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: employeeEmail, password: 'StudentPaymentSecure!2026' },
    });
    assert.equal(employeeLogin.status, 200);

    const createStudent = async (displayName: string, email: string) => apiJson<{ student: { uid: string } }>('/api/employee/students', {
      method: 'POST', token: employeeLogin.data.token,
      body: { displayName, email, password: 'StudentPaymentSecure!2026', phone: '' },
    });
    const first = await createStudent('Private Payment Student One', studentOneEmail);
    assert.equal(first.status, 201);
    studentOneUid = first.data.student.uid;
    const second = await createStudent('Private Payment Student Two', studentTwoEmail);
    assert.equal(second.status, 201);
    studentTwoUid = second.data.student.uid;

    const now = new Date().toISOString();
    const insertPayment = "INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)";
    await db.run(insertPayment, [paymentOneId, 'TX-PRIVATE-' + marker + '-1', studentOneUid, 'Private Payment Student One', studentOneEmail, '', 'private-course-1', 'Private Course One', 'bKash', 900, 900, branch.id, now]);
    await db.run(insertPayment, [paymentTwoId, 'TX-PRIVATE-' + marker + '-2', studentTwoUid, 'Private Payment Student Two', studentTwoEmail, '', 'private-course-2', 'Private Course Two', 'Nagad', 1200, 1200, branch.id, now]);

    const studentLogin = await apiJson<{ token: string; user: { role: string } }>('/api/auth/login', {
      method: 'POST', body: { email: studentOneEmail, password: 'StudentPaymentSecure!2026' },
    });
    assert.equal(studentLogin.status, 200);
    assert.equal(studentLogin.data.user.role, 'student');
    const overview = await apiJson<{ transactions: Array<{ id: string; userId: string }> }>('/api/student/overview', { token: studentLogin.data.token });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.transactions.some((transaction) => transaction.id === paymentOneId && transaction.userId === studentOneUid));
    assert.ok(!overview.data.transactions.some((transaction) => transaction.id === paymentTwoId || transaction.userId === studentTwoUid), 'Student overview must never expose another student payment or receipt data.');
  } finally {
    await db.run('DELETE FROM payment_transactions WHERE id IN (?, ?)', [paymentOneId, paymentTwoId]);
    if (studentOneUid) await db.run("DELETE FROM users WHERE uid = ? AND role = 'student'", [studentOneUid]);
    if (studentTwoUid) await db.run("DELETE FROM users WHERE uid = ? AND role = 'student'", [studentTwoUid]);
    if (employeeUid) {
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [employeeUid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [employeeUid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [employeeUid]);
    }
  }
});



test('marketing workspace enforces SEO-only fields and Admin campaign budget approval', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required for marketing tests.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id);
  const email = 'marketing-' + crypto.randomUUID() + '@example.com';
  const created = await apiJson<{ user: { uid: string; role: string } }>('/api/admin/employees', {
    method: 'POST', token: adminToken,
    body: { displayName: 'Marketing Test Officer', email, password: 'MarketingSecure!2026', jobTitle: 'Marketing Officer', branchId: branch.id, permissions: ['seo.manage', 'marketing.promote'] },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.user.role, 'employee');

  const login = await apiJson<{ token: string; user: { role: string } }>('/api/auth/login', {
    method: 'POST', body: { email, password: 'MarketingSecure!2026' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'employee');
  const employeeToken = login.data.token;

  const seoRead = await apiJson<{ seo: { siteTitle: string; metaDescription: string; metaKeywords: string; canonicalUrl: string; ogImageUrl: string; landingPageSeo: Record<string, unknown>; categories: unknown[]; mixpanelToken?: string }; campaigns: unknown[] }>('/api/employee/marketing', { token: employeeToken });
  assert.equal(seoRead.status, 200);
  assert.equal(seoRead.data.seo.siteTitle, '', 'Marketing Officers must not receive global website SEO settings');
  assert.equal(seoRead.data.seo.metaDescription, '', 'Marketing Officers must not receive global meta description');
  assert.equal(seoRead.data.seo.metaKeywords, '', 'Marketing Officers must not receive global meta keywords');
  assert.equal(seoRead.data.seo.canonicalUrl, '', 'Marketing Officers must not receive the global canonical URL');
  assert.equal(seoRead.data.seo.ogImageUrl, '', 'Marketing Officers must not receive the global social image URL');
  assert.deepEqual(seoRead.data.seo.landingPageSeo, {}, 'Marketing Officers must not receive landing-page SEO configuration');
  assert.equal(seoRead.data.seo.mixpanelToken, undefined, 'private analytics credentials must never be exposed to Marketing Officers');

  const originalRow = await db.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
  assert.ok(originalRow?.setting_json);
  try {
    const safeSeo = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token: employeeToken,
      body: { categories: seoRead.data.seo.categories },
    });
    assert.equal(safeSeo.status, 200);
    const beforeGlobalSeo = JSON.parse(originalRow!.setting_json) as { seoMeta?: unknown; landingPageSeo?: unknown };
    const attemptedGlobalSeoChange = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token: employeeToken,
      body: { siteTitle: 'Unauthorized website title', metaDescription: 'Unauthorized global description', categories: seoRead.data.seo.categories },
    });
    assert.equal(attemptedGlobalSeoChange.status, 400, 'seo.manage employees must not edit global website or landing-page SEO');
    const afterGlobalSeo = await db.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
    const afterGlobalSettings = JSON.parse(String(afterGlobalSeo?.setting_json || '{}')) as { seoMeta?: unknown; landingPageSeo?: unknown };
    assert.deepEqual(afterGlobalSettings.seoMeta, beforeGlobalSeo.seoMeta, 'employee category SEO save must preserve global website SEO');
    assert.deepEqual(afterGlobalSettings.landingPageSeo, beforeGlobalSeo.landingPageSeo, 'employee category SEO save must preserve landing-page SEO');
    const attemptedCategoryRename = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token: employeeToken,
      body: { categories: seoRead.data.seo.categories.map((category, index) => index === 0 ? { ...category, nameEn: 'Unauthorized rename' } : category) },
    });
    assert.equal(attemptedCategoryRename.status, 400, 'SEO staff may edit category metadata but cannot rename categories');
    const unsafeSeo = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token: employeeToken,
      body: { siteTitle: 'Unsafe', mixpanelToken: 'attacker-controlled-secret' },
    });
    assert.equal(unsafeSeo.status, 400, 'the employee SEO endpoint must reject fields outside the public SEO allowlist');

    const campaign = await apiJson<{ campaign: { id: string; status: string; requestedBudgetBdt: number; approvedBudgetBdt: number } }>('/api/employee/marketing/campaigns', {
      method: 'POST', token: employeeToken,
      body: { title: 'IELTS Admission Campaign', platform: 'facebook', objective: 'Generate IELTS course enquiries', content: 'Admissions are open', startDate: '2026-12-20', endDate: '2026-12-31', requestedBudgetBdt: 5000, submitForApproval: true },
    });
    assert.equal(campaign.status, 201);
    assert.equal(campaign.data.campaign.status, 'pending_approval');
    assert.equal(campaign.data.campaign.approvedBudgetBdt, 0);

    const unauthorizedApproval = await apiJson('/api/employee/marketing/campaigns/' + encodeURIComponent(campaign.data.campaign.id), {
      method: 'PATCH', token: employeeToken, body: { status: 'approved', approvedBudgetBdt: 5000 },
    });
    assert.equal(unauthorizedApproval.status, 403, 'Marketing Officer must not approve a campaign or set approved spend');

    const adminList = await apiJson<{ campaigns: Array<{ id: string; status: string }> }>('/api/admin/marketing', { token: adminToken });
    assert.equal(adminList.status, 200);
    assert.ok(adminList.data.campaigns.some((item) => item.id === campaign.data.campaign.id));

    const adminApproval = await apiJson<{ campaign: { status: string; approvedBudgetBdt: number } }>('/api/admin/marketing/campaigns/' + encodeURIComponent(campaign.data.campaign.id), {
      method: 'PATCH', token: adminToken, body: { status: 'approved', approvedBudgetBdt: 4000, adminNote: 'Approved within budget.' },
    });
    assert.equal(adminApproval.status, 200);
    assert.equal(adminApproval.data.campaign.status, 'approved');
    assert.equal(adminApproval.data.campaign.approvedBudgetBdt, 4000);
  } finally {
    await db.run("UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'", [originalRow!.setting_json, new Date().toISOString()]);
  }

  const noSeoPermissionEmail = 'marketing-no-seo-' + crypto.randomUUID() + '@example.com';
  const noSeo = await apiJson<{ user: { uid: string } }>('/api/admin/employees', {
    method: 'POST', token: adminToken,
    body: { displayName: 'Promotion Only Officer', email: noSeoPermissionEmail, password: 'MarketingSecure!2026', jobTitle: 'Promotion Officer', branchId: branch.id, permissions: ['marketing.promote'] },
  });
  assert.equal(noSeo.status, 201);
  const noSeoLogin = await apiJson<{ token: string }>('/api/auth/login', { method: 'POST', body: { email: noSeoPermissionEmail, password: 'MarketingSecure!2026' } });
  assert.equal(noSeoLogin.status, 200);
  const deniedSeo = await apiJson('/api/employee/marketing', { token: noSeoLogin.data.token });
  assert.equal(deniedSeo.status, 403, 'SEO access must require seo.manage independently from promotion access');
});


test('permanent course deletion is blocked while financial or historical records exist', async () => {
  assert.ok(adminToken && adminPinToken && studentUid, 'Admin and student fixtures are required.');
  const courseId = 'course-delete-guard-' + crypto.randomUUID();
  const paymentId = 'payment-delete-guard-' + crypto.randomUUID();
  const student = await db.get<{ email: string; display_name: string; branch_id: string }>('SELECT email, display_name, branch_id FROM users WHERE uid = ?', [studentUid]);
  assert.ok(student);
  const created = await apiJson<{ course: { id: string } }>('/api/admin/courses', {
    method: 'POST', token: adminToken, pinToken: adminPinToken,
    body: { id: courseId, title: 'Course Delete Guard QA', subtitle: 'Historical data protection', category: 'IELTS', level: 'Intermediate', instructorName: 'AEC QA Teacher', priceBdt: 1000, published: false },
  });
  assert.equal(created.status, 201);
  await db.run(
    'INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [paymentId, 'TX-DELETE-GUARD-' + Date.now(), studentUid, student.display_name, student.email, courseId, 'Course Delete Guard QA', 'manual', 1000, 1000, 'verified', student.branch_id || '', new Date().toISOString()],
  );
  try {
    const blocked = await apiJson<{ error: string; references: { payments: number } }>(`/api/admin/courses/${encodeURIComponent(courseId)}?permanent=true`, {
      method: 'DELETE', token: adminToken, pinToken: adminPinToken,
    });
    assert.equal(blocked.status, 409);
    assert.match(blocked.data.error, /archive it instead/i);
    assert.equal(blocked.data.references.payments, 1);
    const retainedCourse = await db.get<{ id: string }>('SELECT id FROM courses WHERE id = ?', [courseId]);
    const retainedPayment = await db.get<{ id: string }>('SELECT id FROM payment_transactions WHERE id = ?', [paymentId]);
    assert.equal(retainedCourse?.id, courseId, 'the course must remain available for historical records');
    assert.equal(retainedPayment?.id, paymentId, 'the financial record must never be orphaned or deleted');
  } finally {
    await db.run('DELETE FROM payment_transactions WHERE id = ?', [paymentId]);
    await db.run('DELETE FROM courses WHERE id = ?', [courseId]);
  }
});


test('Admin legal pages validate safe unique slugs, persist publication state, and control sitemap visibility', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin fixtures are required.');
  const originalRow = await db.get<{ setting_json: string; updated_at: string }>(
    "SELECT setting_json, updated_at FROM site_settings WHERE setting_key = 'main'",
  );
  assert.ok(originalRow, 'The main site settings fixture must exist.');
  const originalSettings = JSON.parse(originalRow.setting_json) as { legalPages?: Array<Record<string, unknown>> };
  const originalPages = originalSettings.legalPages || [];
  const slug = 'qa-legal-' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const page = {
    id: 'qa-legal-page-' + crypto.randomUUID(),
    slug,
    titleBn: 'পরীক্ষামূলক নীতি',
    titleEn: 'QA Legal Policy',
    contentBn: 'পরীক্ষামূলক বাংলা নীতিমালা।',
    contentEn: 'QA legal page content.',
    metaTitle: 'QA Legal Policy | AEC',
    metaDescription: 'A temporary legal page used by automated integration tests.',
    published: true,
    showInFooter: true,
    order: originalPages.length + 1,
  };

  const earlierPage = { ...page, id: page.id + '-earlier', slug: slug + '-earlier', order: page.order - 10 };
  const laterPage = { ...page, id: page.id + '-later', slug: slug + '-later', order: page.order + 10 };

  try {
    const published = await apiJson<{ settings: { legalPages?: Array<{ id: string; slug: string; published: boolean }> } }>(
      '/api/admin/settings',
      { method: 'PUT', token: adminToken, body: { legalPages: [...originalPages, laterPage, page, earlierPage] } },
    );
    assert.equal(published.status, 200);
    assert.ok(published.data.settings.legalPages?.some((item) => item.id === page.id && item.slug === slug && item.published));

    const publishedSitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(publishedSitemap.status, 200);
    const publishedSitemapXml = await publishedSitemap.text();
    assert.match(publishedSitemapXml, new RegExp('/' + slug + '(?:<|$)'));
    assert.ok(publishedSitemapXml.indexOf('/' + earlierPage.slug + '<') < publishedSitemapXml.indexOf('/' + laterPage.slug + '<'),
      'published legal pages must follow the Admin-configured order in the sitemap');

    const unpublished = await apiJson<{ settings: { legalPages?: Array<{ id: string; published: boolean }> } }>(
      '/api/admin/settings',
      { method: 'PUT', token: adminToken, body: { legalPages: [...originalPages, { ...page, published: false }] } },
    );
    assert.equal(unpublished.status, 200);
    assert.ok(unpublished.data.settings.legalPages?.some((item) => item.id === page.id && !item.published));

    const unpublishedSitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(unpublishedSitemap.status, 200);
    assert.doesNotMatch(await unpublishedSitemap.text(), new RegExp('/' + slug + '(?:<|$)'));

    const duplicateSlug = await apiJson<{ error: string }>('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      body: { legalPages: [...originalPages, { ...page, published: false }, { ...page, id: page.id + '-duplicate' }] },
    });
    assert.equal(duplicateSlug.status, 400);
    assert.match(duplicateSlug.data.error, /invalid or duplicate URL slug/i);

    const reservedSlug = await apiJson<{ error: string }>('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      body: { legalPages: [...originalPages, { ...page, slug: 'login' }] },
    });
    assert.equal(reservedSlug.status, 400);
    assert.match(reservedSlug.data.error, /invalid or duplicate URL slug/i);

    const unchanged = await apiJson<{ settings: { legalPages?: Array<{ id: string; published: boolean }> } }>('/api/bootstrap');
    assert.equal(unchanged.status, 200);
    assert.ok(unchanged.data.settings.legalPages?.some((item) => item.id === page.id && !item.published),
      'invalid slug submissions must not overwrite the last valid legal-page settings');
  } finally {
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [originalRow.setting_json, originalRow.updated_at],
    );
  }
});


test('employee payment export is separately permissioned, branch-scoped, and formula-safe', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id);

  const marker = crypto.randomUUID();
  const otherBranchId = 'qa-export-branch-' + marker;
  const employeeEmail = 'accountant-export-' + marker + '@example.com';
  const employeePassword = 'AccountantExportSecure!2026';
  let employeeUid = '';
  const ownStudentUid = 'usr-accountant-own-' + marker;
  const otherStudentUid = 'usr-accountant-other-' + marker;
  const ownPaymentId = 'payment-accountant-own-' + marker;
  const otherPaymentId = 'payment-accountant-other-' + marker;

  try {
    // Keep this integration test self-contained even when the seed database
    // has only one active branch.
    await db.run(
      'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [otherBranchId, 'পরীক্ষা শাখা', 'QA Export Branch', '', '', 'Dhaka', '', 1, 9999],
    );
    const otherBranch = await db.get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [otherBranchId]);
    assert.ok(otherBranch?.id, 'The temporary active branch must exist for export isolation.');

    const created = await apiJson<{ user: { uid: string; role: string } }>('/api/admin/employees', {
      method: 'POST', token: adminToken,
      body: { displayName: 'Branch Accountant Export QA', email: employeeEmail, password: employeePassword, jobTitle: 'Accountant', branchId: branch.id, permissions: ['payments.export'] },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.user.role, 'employee');
    employeeUid = created.data.user.uid;

    const login = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: employeeEmail, password: employeePassword },
    });
    assert.equal(login.status, 200);

    const readDenied = await apiJson('/api/employee/payments', { token: login.data.token });
    assert.equal(readDenied.status, 403, 'Export permission must not implicitly grant payment-list access.');
    const verifyDenied = await apiJson('/api/employee/payments/test-id/verify', { method: 'PATCH', token: login.data.token, body: { status: 'verified' } });
    assert.equal(verifyDenied.status, 403, 'Export permission must not grant payment verification authority.');

    const now = new Date().toISOString();
    for (const [uid, mail, name, branchId] of [
      [ownStudentUid, 'own-' + marker + '@example.com', '=HYPERLINK("https://example.com")', branch.id],
      [otherStudentUid, 'other-' + marker + '@example.com', 'Other Branch Payment Student', otherBranch.id],
    ]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, mail, 'test-hash-not-used-for-login', name, '', 'student', branchId, now],
      );
    }
    const insertPayment = "INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, status, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)";
    await db.run(insertPayment, [ownPaymentId, 'TX-ACCOUNTANT-OWN-' + marker, ownStudentUid, '=HYPERLINK("https://example.com")', 'own-' + marker + '@example.com', '', 'accountant-course-own', 'Accountant Export Course', 'bKash', 1500, 1500, branch.id, now]);
    await db.run(insertPayment, [otherPaymentId, 'TX-ACCOUNTANT-OTHER-' + marker, otherStudentUid, 'Other Branch Payment Student', 'other-' + marker + '@example.com', '', 'accountant-course-other', 'Other Branch Course', 'Nagad', 2500, 2500, otherBranch.id, now]);

    const response = await fetch(`${baseUrl}/api/employee/payments/export.csv`, {
      headers: { Authorization: `Bearer ${login.data.token}` },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/csv/i);
    assert.match(response.headers.get('cache-control') || '', /no-store/i);
    const csvBytes = Buffer.from(await response.arrayBuffer());
    assert.deepEqual([...csvBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'CSV should include a UTF-8 BOM for spreadsheet compatibility.');
    const csv = csvBytes.toString('utf8');
    assert.ok(csv.includes('TX-ACCOUNTANT-OWN-' + marker));
    assert.ok(!csv.includes('TX-ACCOUNTANT-OTHER-' + marker), 'Employee export must exclude other-branch payments.');
    assert.ok(csv.includes("'=HYPERLINK"), 'Spreadsheet formula-like values must be neutralized.');
    assert.ok(csv.startsWith('\uFEFF'), 'CSV should include a UTF-8 BOM for spreadsheet compatibility.');

    const audit = await db.get<{ total: number | string }>(
      "SELECT COUNT(*) AS total FROM activity_logs WHERE action_type = 'employee_payments_exported' AND summary LIKE ?",
      ['%' + employeeUid + '%'],
    );
    assert.equal(Number(audit?.total || 0), 1, 'Sensitive payment exports must be audit logged.');
  } finally {
    await db.run('DELETE FROM payment_transactions WHERE id IN (?, ?)', [ownPaymentId, otherPaymentId]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?) AND role = ?', [ownStudentUid, otherStudentUid, 'student']);
    if (employeeUid) {
      await db.run("DELETE FROM activity_logs WHERE action_type = 'employee_payments_exported' AND summary LIKE ?", ['%' + employeeUid + '%']);
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [employeeUid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [employeeUid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [employeeUid]);
    }
    await db.run('DELETE FROM branches WHERE id = ?', [otherBranchId]);
  }
});



test('HR staff directory is branch-scoped and excludes personal employee data', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id);
  const marker = crypto.randomUUID();
  const otherBranchId = 'qa-hr-branch-' + marker;
  const hrEmail = 'hr-directory-' + marker + '@example.com';
  const otherEmail = 'hr-other-branch-' + marker + '@example.com';
  const hrPassword = 'HrDirectorySecure!2026';
  const otherPassword = 'HrOtherSecure!2026';
  let hrUid = '';
  let otherUid = '';
  try {
    await db.run(
      'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [otherBranchId, 'পরীক্ষা HR শাখা', 'QA HR Branch', '', '', 'Dhaka', '', 1, 9998],
    );
    const hrCreated = await apiJson<{ user: { uid: string; role: string } }>('/api/admin/employees', {
      method: 'POST', token: adminToken,
      body: { displayName: 'HR Directory QA', email: hrEmail, phone: '01711110001', password: hrPassword, jobTitle: 'HR Officer', branchId: branch.id, permissions: ['hr.directory.read'] },
    });
    assert.equal(hrCreated.status, 201);
    hrUid = hrCreated.data.user.uid;
    const otherCreated = await apiJson<{ user: { uid: string; role: string } }>('/api/admin/employees', {
      method: 'POST', token: adminToken,
      body: { displayName: 'Other Branch Confidential Staff', email: otherEmail, phone: '01711110002', password: otherPassword, jobTitle: 'Accountant', branchId: otherBranchId, permissions: [] },
    });
    assert.equal(otherCreated.status, 201);
    otherUid = otherCreated.data.user.uid;

    const login = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email: hrEmail, password: hrPassword },
    });
    assert.equal(login.status, 200);
    const response = await apiJson<{ staff: Array<Record<string, unknown>> }>('/api/employee/hr/staff-directory', { token: login.data.token });
    assert.equal(response.status, 200);
    assert.match(JSON.stringify(response.data), /HR Directory QA/);
    assert.ok(!JSON.stringify(response.data).includes('Other Branch Confidential Staff'), 'HR must not see employees assigned to another branch.');
    const own = response.data.staff.find((staff) => staff.uid === hrUid);
    assert.ok(own, 'The HR officer should see their own branch directory record.');
    assert.deepEqual(Object.keys(own).sort(), ['active', 'displayName', 'jobTitle', 'uid']);
    assert.equal(own.displayName, 'HR Directory QA');
    assert.equal(own.jobTitle, 'HR Officer');
    assert.equal(own.active, true);
    assert.match(response.data.staff.map((staff) => String(staff.displayName)).join('|'), /HR Directory QA/);
    assert.ok(!JSON.stringify(response.data).includes(hrEmail), 'Directory must not expose employee email addresses.');
    assert.ok(!JSON.stringify(response.data).includes('01711110001'), 'Directory must not expose employee phone numbers.');

    const denied = await apiJson('/api/employee/hr/staff-directory', {
      token: (await apiJson<{ token: string }>('/api/auth/login', { method: 'POST', body: { email: otherEmail, password: otherPassword } })).data.token,
    });
    assert.equal(denied.status, 403, 'Employees without hr.directory.read must not access the directory.');
  } finally {
    for (const uid of [hrUid, otherUid]) {
      if (!uid) continue;
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM user_sessions WHERE user_uid = ?', [uid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [uid]);
    }
    await db.run('DELETE FROM branches WHERE id = ?', [otherBranchId]);
  }
});

test('Admin light sweep controls persist with safe bounded values', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required.');
  const before = await apiJson<{ settings: { themeColors?: Record<string, unknown> } }>('/api/bootstrap');
  assert.equal(before.status, 200);
  const originalTheme = before.data.settings.themeColors || {};
  try {
    const saved = await apiJson('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: {
        themeColors: {
          heroLightSweepEnabled: false,
          classroomLightSweepEnabled: true,
          cardLightSweepSpeedSeconds: 99,
          cardLightSweepBrightness: -10,
          cardLightSweepColor: 'url(javascript:alert(1))',
          cardLightSweepStyle: 'unexpected-style',
        },
      },
    });
    assert.equal(saved.status, 200);
    const after = await apiJson<{ settings: { themeColors?: Record<string, unknown> } }>('/api/bootstrap');
    assert.equal(after.status, 200);
    const theme = after.data.settings.themeColors || {};
    assert.equal(theme.heroLightSweepEnabled, false);
    assert.equal(theme.classroomLightSweepEnabled, true);
    assert.equal(theme.cardLightSweepSpeedSeconds, 12);
    assert.equal(theme.cardLightSweepBrightness, 10);
    assert.equal(theme.cardLightSweepColor, '#FFFFFF');
    assert.equal(theme.cardLightSweepStyle, 'bright');
  } finally {
    const restored = await apiJson('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      pinToken: adminPinToken,
      body: { themeColors: originalTheme },
    });
    assert.equal(restored.status, 200);
  }
});


test('Marketing Officer SEO and campaign workflows enforce explicit permissions and Admin approval', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id, 'An active branch is required to create an employee account.');
  const email = `marketing-workflow-${Date.now()}@example.com`;
  let uid = '';
  let campaignId = '';
  let originalCategories: unknown[] | null = null;
  const testCategoryId = 'marketing-seo-category-' + Date.now();
  const testCategory = {
    id: testCategoryId,
    slug: testCategoryId,
    nameBn: 'পরীক্ষামূলক SEO ক্যাটাগরি',
    nameEn: 'Marketing SEO Test Category',
    badge: 'QA', icon: 'book', colorFrom: '#38BDF8', colorTo: '#2563EB',
    active: true, order: 999, descriptionEn: 'A test category for employee SEO permissions.',
  };
  try {
    const settingsRow = await db.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
    assert.ok(settingsRow?.setting_json, 'Main site settings must exist for the SEO test.');
    const settings = JSON.parse(settingsRow.setting_json) as { categories?: unknown[] };
    originalCategories = settings.categories || [];
    settings.categories = [...originalCategories, testCategory];
    await db.run("UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'", [JSON.stringify(settings), new Date().toISOString()]);
    const created = await apiJson<{ user: { uid: string; role: string }; permissions: string[] }>(
      '/api/admin/employees',
      { method: 'POST', token: adminToken, body: { displayName: 'Marketing Workflow Test', email, password: 'MarketingSecure!2026', jobTitle: 'Marketing Officer', branchId: branch.id, permissions: ['marketing.promote'] } },
    );
    assert.equal(created.status, 201);
    uid = created.data.user.uid;
    assert.equal(created.data.user.role, 'employee');
    const login = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email, password: 'MarketingSecure!2026' },
    });
    assert.equal(login.status, 200);
    let token = login.data.token;
    const seoDenied = await apiJson('/api/employee/marketing', { token });
    assert.equal(seoDenied.status, 403, 'marketing.promote must not grant SEO editing access');
    const seoSaveDenied = await apiJson('/api/employee/marketing/seo', { method: 'PUT', token, body: { categories: [{ id: testCategory.id, seoTitle: 'Unauthorized' }] } });
    assert.equal(seoSaveDenied.status, 403, 'marketing.promote must not grant category SEO write access');
    const campaignsAllowed = await apiJson<{ campaigns: unknown[] }>('/api/employee/marketing/campaigns', { token });
    assert.equal(campaignsAllowed.status, 200, 'marketing.promote must allow access to the campaign workspace');

    const granted = await apiJson('/api/admin/employees/' + encodeURIComponent(uid), {
      method: 'PATCH', token: adminToken, body: { permissions: ['seo.manage', 'marketing.promote'] },
    });
    assert.equal(granted.status, 200);
    const relogin = await apiJson<{ token: string }>('/api/auth/login', {
      method: 'POST', body: { email, password: 'MarketingSecure!2026' },
    });
    assert.equal(relogin.status, 200);
    token = relogin.data.token;

    const seoWorkspace = await apiJson<{ seo: { siteTitle: string; metaDescription: string; categories: Array<{ id: string; nameEn: string; seoTitle: string }> } }>('/api/employee/marketing', { token });
    assert.equal(seoWorkspace.status, 200);
    assert.equal(typeof seoWorkspace.data.seo.siteTitle, 'string');
    assert.ok(seoWorkspace.data.seo.categories.some((item) => item.id === testCategory.id), 'SEO workspace must expose category metadata without exposing Admin settings');
    const savedSeo = await apiJson<{ seo: { categories: Array<{ id: string; seoTitle: string; seoDescription: string; seoImageUrl: string; seoRobots: string }> } }>('/api/employee/marketing/seo', {
      method: 'PUT', token,
      body: {
        categories: [{ id: testCategory.id, seoTitle: 'Marketing SEO Category Title', seoDescription: 'Search-friendly category description.', seoImageUrl: '/uploads/category-seo-test.jpg', seoRobots: 'noindex, nofollow' }],
      },
    });
    assert.equal(savedSeo.status, 200, 'seo.manage must allow category SEO metadata updates');
    const savedCategorySeo = savedSeo.data.seo.categories.find((item) => item.id === testCategory.id);
    assert.equal(savedCategorySeo?.seoTitle, 'Marketing SEO Category Title');
    assert.equal(savedCategorySeo?.seoRobots, 'noindex, nofollow');
    const globalSeoAttempt = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token,
      body: { siteTitle: 'Employee must not change this', categories: [{ id: testCategory.id, seoTitle: 'Rejected global scope' }] },
    });
    assert.equal(globalSeoAttempt.status, 400, 'category SEO permission must reject global website SEO fields');
    const unsafeCategoryUpdate = await apiJson('/api/employee/marketing/seo', {
      method: 'PUT', token,
      body: { categories: [{ id: testCategory.id, nameEn: 'Unauthorized category rename', seoTitle: 'Changed' }] },
    });
    assert.equal(unsafeCategoryUpdate.status, 400, 'SEO permission must not allow category name or structural edits');
    const persistedSettings = await db.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
    const persistedCategory = (JSON.parse(String(persistedSettings?.setting_json || '{}')) as { categories?: Array<{ id: string; nameEn: string; seoTitle?: string; seoRobots?: string }> }).categories?.find((item) => item.id === testCategory.id);
    assert.equal(persistedCategory?.nameEn, testCategory.nameEn, 'category structural data must remain unchanged');
    assert.equal(persistedCategory?.seoTitle, 'Marketing SEO Category Title');
    assert.equal(persistedCategory?.seoRobots, 'noindex, nofollow');

    const today = new Date().toISOString().slice(0, 10);
    const invalidStartDate = await apiJson('/api/employee/marketing/campaigns', {
      method: 'POST', token,
      body: { title: 'Invalid start date test', platform: 'facebook', objective: '', content: '', startDate: '2027-02-29', endDate: '2027-03-01', requestedBudgetBdt: 0 },
    });
    assert.equal(invalidStartDate.status, 400, 'Campaign start dates must be real calendar dates.');
    const invalidEndDate = await apiJson('/api/employee/marketing/campaigns', {
      method: 'POST', token,
      body: { title: 'Invalid end date test', platform: 'facebook', objective: '', content: '', startDate: '2027-02-28', endDate: '2027-02-30', requestedBudgetBdt: 0 },
    });
    assert.equal(invalidEndDate.status, 400, 'Campaign end dates must be real calendar dates.');
    const createdCampaign = await apiJson<{ campaign: { id: string; status: string; requestedBudgetBdt: number } }>('/api/employee/marketing/campaigns', {
      method: 'POST', token,
      body: { title: 'Marketing approval test', platform: 'facebook', objective: 'Test approval workflow', content: 'Test campaign content', startDate: today, endDate: today, requestedBudgetBdt: 5000, submitForApproval: true },
    });
    assert.equal(createdCampaign.status, 201);
    campaignId = createdCampaign.data.campaign.id;
    assert.equal(createdCampaign.data.campaign.status, 'pending_approval');
    const employeeApprovalAttempt = await apiJson('/api/employee/marketing/campaigns/' + encodeURIComponent(campaignId), {
      method: 'PATCH', token, body: { status: 'approved', approvedBudgetBdt: 5000 },
    });
    assert.equal(employeeApprovalAttempt.status, 403, 'Marketing Officer cannot approve a campaign or set an approved budget');

    const adminWorkspace = await apiJson<{ campaigns: Array<{ id: string; status: string }> }>('/api/admin/marketing', { token: adminToken });
    assert.equal(adminWorkspace.status, 200);
    assert.ok(adminWorkspace.data.campaigns.some((item) => item.id === campaignId && item.status === 'pending_approval'));
    const approved = await apiJson<{ campaign: { status: string; approvedBudgetBdt: number } }>('/api/admin/marketing/campaigns/' + encodeURIComponent(campaignId), {
      method: 'PATCH', token: adminToken, body: { status: 'approved', approvedBudgetBdt: 4500, adminNote: 'Approved for test.' },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.campaign.status, 'approved');
    assert.equal(approved.data.campaign.approvedBudgetBdt, 4500);
    const employeeEditAfterApproval = await apiJson('/api/employee/marketing/campaigns/' + encodeURIComponent(campaignId), {
      method: 'PATCH', token, body: { title: 'Attempted post-approval edit' },
    });
    assert.equal(employeeEditAfterApproval.status, 403, 'Marketing Officer cannot change a campaign after Admin approval');
  } finally {
    await db.transaction(async (tx) => {
      const row = await tx.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
      if (row?.setting_json) {
        const settings = JSON.parse(row.setting_json) as { marketingCampaigns?: Array<{ id: string }>; categories?: unknown[] };
        if (campaignId) settings.marketingCampaigns = (settings.marketingCampaigns || []).filter((item) => item.id !== campaignId);
        if (originalCategories) settings.categories = originalCategories;
        await tx.run("UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'", [JSON.stringify(settings), new Date().toISOString()]);
      }
    });
    if (uid) {
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?', [uid]);
      await db.run('DELETE FROM user_sessions WHERE user_uid = ?', [uid]);
      await db.run("DELETE FROM users WHERE uid = ? AND role = 'employee'", [uid]);
    }
  }
});


test('support tickets enforce student ownership and assigned employee scope', async () => {
  assert.ok(adminToken && adminPinToken, 'Admin session and PIN grant are required.');
  const branch = await db.get<{ id: string }>("SELECT id FROM branches WHERE active = 1 ORDER BY sort_order, id LIMIT 1");
  assert.ok(branch?.id);
  const marker = crypto.randomUUID();
  const studentUid = 'support-student-' + marker;
  const studentEmail = 'support-student-' + marker + '@example.com';
  const employeeEmail = 'support-agent-' + marker + '@example.com';
  const now = new Date().toISOString();
  let employeeUid = '';
  let secondEmployeeUid = '';
  let foreignEmployeeUid = '';
  const foreignBranchId = 'support-foreign-' + marker;
  const secondStudentUid = 'support-student-other-' + marker;
  try {
    await db.run('INSERT INTO branches (id,name_bn,name_en,address_bn,address_en,city,phone,active,sort_order) VALUES (?,?,?,?,?,?,?,1,9998)',[foreignBranchId,'অন্য শাখা','Support Foreign Branch','','','Dhaka','']);
    await db.run('INSERT INTO users (id,uid,email,password_hash,display_name,phone,role,branch_id,active,email_verified,created_at) VALUES (?,?,?,?,?,?,?,?,1,1,?)',[secondStudentUid,secondStudentUid,'support-other-'+marker+'@example.com','test-hash','Other Support Student','','student',branch.id,now]);
    await db.run(
      'INSERT INTO users (id,uid,email,password_hash,display_name,phone,role,branch_id,active,email_verified,created_at) VALUES (?,?,?,?,?,?,?,?,1,1,?)',
      [studentUid,studentUid,studentEmail,'test-hash','Support Test Student','', 'student', branch.id, now]
    );
    const employee = await apiJson<{user:{uid:string}}>('/api/admin/employees', {
      method:'POST', token:adminToken,
      body:{displayName:'Support Test Agent',email:employeeEmail,password:'SupportSecure!2026',jobTitle:'Support Staff',branchId:branch.id,permissions:['support.tickets.manage']},
    });
    assert.equal(employee.status,201);
    employeeUid=employee.data.user.uid;
    const secondEmployee=await apiJson<{user:{uid:string}}>('/api/admin/employees',{method:'POST',token:adminToken,body:{displayName:'Support Test Agent Two',email:'support-agent-two-'+marker+'@example.com',password:'SupportSecure!2026',jobTitle:'Support Staff',branchId:branch.id,permissions:['support.tickets.manage']}});
    assert.equal(secondEmployee.status,201); secondEmployeeUid=secondEmployee.data.user.uid;
    const foreignEmployee=await apiJson<{user:{uid:string}}>('/api/admin/employees',{method:'POST',token:adminToken,body:{displayName:'Foreign Support Agent',email:'support-agent-foreign-'+marker+'@example.com',password:'SupportSecure!2026',jobTitle:'Support Staff',branchId:foreignBranchId,permissions:['support.tickets.manage']}});
    assert.equal(foreignEmployee.status,201); foreignEmployeeUid=foreignEmployee.data.user.uid;
    const studentToken=signSessionToken(studentUid,'student');
    const otherStudentToken=signSessionToken(secondStudentUid,'student');
    const denied = await apiJson('/api/employee/support/tickets',{token:studentToken});
    assert.equal(denied.status,403);
    const created=await apiJson<{ticketId:string}>('/api/support/tickets',{
      method:'POST',token:studentToken,body:{subject:'Unable to access my course',category:'course',message:'The course page does not open after I sign in.'},
    });
    assert.equal(created.status,201);
    const employeeLogin=await apiJson<{token:string}>('/api/auth/login',{method:'POST',body:{email:employeeEmail,password:'SupportSecure!2026'}});
    assert.equal(employeeLogin.status,200);
    const secondEmployeeLogin=await apiJson<{token:string}>('/api/auth/login',{method:'POST',body:{email:'support-agent-two-'+marker+'@example.com',password:'SupportSecure!2026'}});
    assert.equal(secondEmployeeLogin.status,200);
    const foreignEmployeeLogin=await apiJson<{token:string}>('/api/auth/login',{method:'POST',body:{email:'support-agent-foreign-'+marker+'@example.com',password:'SupportSecure!2026'}});
    assert.equal(foreignEmployeeLogin.status,200);

    // A Support Staff job title alone must never grant access without the explicit permission row.
    await db.run('DELETE FROM employee_permissions WHERE user_uid=? AND permission_key=?',[secondEmployeeUid,'support.tickets.manage']);
    const titleOnlySupportDenied=await apiJson('/api/employee/support/tickets',{token:secondEmployeeLogin.data.token});
    assert.equal(titleOnlySupportDenied.status,403,'Support Staff job title must not grant support ticket access without support.tickets.manage');
    await db.run('INSERT INTO employee_permissions (id,user_uid,permission_key,created_at) VALUES (?,?,?,?)',[crypto.randomUUID(),secondEmployeeUid,'support.tickets.manage',new Date().toISOString()]);

    const foreignQueue=await apiJson<{tickets:Array<{id:string}>}>('/api/employee/support/tickets',{token:foreignEmployeeLogin.data.token});
    assert.equal(foreignQueue.status,200);
    assert.equal(foreignQueue.data.tickets.some(ticket=>ticket.id===created.data.ticketId),false,'Employees in another branch must not see this ticket.');
    const foreignClaim=await apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId),{method:'PATCH',token:foreignEmployeeLogin.data.token,body:{status:'in_progress'}});
    assert.equal(foreignClaim.status,409,'Employees in another branch must not claim this ticket.');
    const invalidEmployeeStatus=await apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId),{method:'PATCH',token:employeeLogin.data.token,body:{status:'not-a-valid-status'}});
    assert.equal(invalidEmployeeStatus.status,400,'Employees must not silently mutate a ticket when an invalid status is supplied.');
    const foreignReply=await apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{method:'POST',token:foreignEmployeeLogin.data.token,body:{body:'Unauthorized cross-branch reply.'}});
    assert.equal(foreignReply.status,404,'Employees in another branch must not reply to this ticket.');
    const otherStudentReply=await apiJson('/api/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{method:'POST',token:otherStudentToken,body:{body:'Unauthorized other student reply.'}});
    assert.equal(otherStudentReply.status,404,'Students must not reply to another student ticket.');
    const queue=await apiJson<{tickets:Array<{id:string;studentUid:string}>}>('/api/employee/support/tickets',{token:employeeLogin.data.token});
    assert.equal(queue.status,200);
    assert.ok(queue.data.tickets.some(ticket=>ticket.id===created.data.ticketId&&ticket.studentUid===studentUid));
    const competingClaims=await Promise.all([employeeLogin.data.token,secondEmployeeLogin.data.token].map(token=>apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId),{method:'PATCH',token,body:{status:'in_progress'}})));
    assert.equal(competingClaims.filter(result=>result.status===200).length,1,'Exactly one competing employee claim must succeed.');
    assert.equal(competingClaims.filter(result=>result.status===409).length,1,'The losing competing employee claim must receive 409.');
    const winningToken=competingClaims[0].status===200?employeeLogin.data.token:secondEmployeeLogin.data.token;
    const reply=await apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{
      method:'POST',token:winningToken,body:{body:'We are checking your course access now.'},
    });
    assert.equal(reply.status,201);
    const studentTickets=await apiJson<{tickets:Array<{id:string;messages:Array<{authorRole:string;body:string}>}>}>('/api/support/tickets',{token:studentToken});
    assert.equal(studentTickets.status,200);
    const own=studentTickets.data.tickets.find(ticket=>ticket.id===created.data.ticketId);
    assert.ok(own);
    assert.ok(own.messages.some(message=>message.authorRole==='employee'&&message.body==='We are checking your course access now.'));
    const noPin=await apiJson('/api/admin/support/tickets',{token:adminToken,skipPinToken:true});
    assert.equal(noPin.status,403,'Admin support queue must require the Admin PIN grant.');
    const adminQueue=await apiJson<{tickets:Array<{id:string}>}>('/api/admin/support/tickets',{token:adminToken});
    assert.equal(adminQueue.status,200);
    assert.ok(adminQueue.data.tickets.some(ticket=>ticket.id===created.data.ticketId));
    const adminAssign=await apiJson('/api/admin/support/tickets/'+encodeURIComponent(created.data.ticketId),{
      method:'PATCH',token:adminToken,body:{assignedEmployeeUid:employeeUid,status:'in_progress'},
    });
    assert.equal(adminAssign.status,200,'Admin may assign a ticket to an active employee in its branch.');
    const invalidBranchAssign=await apiJson('/api/admin/support/tickets/'+encodeURIComponent(created.data.ticketId),{method:'PATCH',token:adminToken,body:{assignedEmployeeUid:foreignEmployeeUid,status:'in_progress'}});
    assert.equal(invalidBranchAssign.status,400,'Admin must not assign a ticket to an employee in another branch.');
    await db.run('UPDATE users SET active=0 WHERE uid=?',[secondEmployeeUid]);
    const inactiveAssign=await apiJson('/api/admin/support/tickets/'+encodeURIComponent(created.data.ticketId),{method:'PATCH',token:adminToken,body:{assignedEmployeeUid:secondEmployeeUid,status:'in_progress'}});
    assert.equal(inactiveAssign.status,400,'Admin must not assign a ticket to an inactive employee.');
    await db.run('UPDATE users SET active=1 WHERE uid=?',[secondEmployeeUid]);
    const adminReply=await apiJson('/api/admin/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{
      method:'POST',token:adminToken,body:{body:'Admin has reviewed your support request.'},
    });
    assert.equal(adminReply.status,201);
    const studentReply=await apiJson('/api/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{
      method:'POST',token:studentToken,body:{body:'Thank you, I can provide more details if needed.'},
    });
    assert.equal(studentReply.status,201);
    const closeTicket=await apiJson('/api/admin/support/tickets/'+encodeURIComponent(created.data.ticketId),{
      method:'PATCH',token:adminToken,body:{status:'closed'},
    });
    assert.equal(closeTicket.status,200);
    const closedStudentReply=await apiJson('/api/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{
      method:'POST',token:studentToken,body:{body:'This reply should be rejected after closure.'},
    });
    assert.equal(closedStudentReply.status,409);
    const closedEmployeeReply=await apiJson('/api/employee/support/tickets/'+encodeURIComponent(created.data.ticketId)+'/messages',{
      method:'POST',token:winningToken,body:{body:'This employee reply should be rejected after closure.'},
    });
    assert.equal(closedEmployeeReply.status,409);
  } finally {
    await db.run('DELETE FROM support_ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE student_uid = ?)',[studentUid]);
    await db.run('DELETE FROM support_tickets WHERE student_uid = ?',[studentUid]);
    await db.run('DELETE FROM users WHERE uid = ? AND role = ?',[studentUid,'student']);
    await db.run('DELETE FROM users WHERE uid = ? AND role = ?',[secondStudentUid,'student']);
    if(foreignEmployeeUid){await db.run('DELETE FROM employee_permissions WHERE user_uid=?',[foreignEmployeeUid]);await db.run('DELETE FROM employee_profiles WHERE user_uid=?',[foreignEmployeeUid]);await db.run('DELETE FROM user_sessions WHERE user_uid=?',[foreignEmployeeUid]);await db.run('DELETE FROM users WHERE uid=? AND role=?',[foreignEmployeeUid,'employee']);}
    await db.run('DELETE FROM branches WHERE id=?',[foreignBranchId]);
    if(secondEmployeeUid){await db.run('DELETE FROM employee_permissions WHERE user_uid=?',[secondEmployeeUid]);await db.run('DELETE FROM employee_profiles WHERE user_uid=?',[secondEmployeeUid]);await db.run('DELETE FROM user_sessions WHERE user_uid=?',[secondEmployeeUid]);await db.run('DELETE FROM users WHERE uid=? AND role=?',[secondEmployeeUid,'employee']);}
    if(employeeUid){
      await db.run('DELETE FROM employee_permissions WHERE user_uid = ?',[employeeUid]);
      await db.run('DELETE FROM employee_profiles WHERE user_uid = ?',[employeeUid]);
      await db.run('DELETE FROM user_sessions WHERE user_uid = ?',[employeeUid]);
      await db.run('DELETE FROM users WHERE uid = ? AND role = ?',[employeeUid,'employee']);
    }
  }
});


test('Branch Manager live-class schedule CRUD is limited to the assigned branch and its active teachers', async () => {
  const now = new Date().toISOString();
  const marker = crypto.randomUUID();
  const branchA = `qa-live-schedule-branch-a-${marker}`;
  const branchB = `qa-live-schedule-branch-b-${marker}`;
  try {
  for (const [id, name] of [[branchA, 'QA Schedule Branch A'], [branchB, 'QA Schedule Branch B']]) {
    await db.run(
      'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
      [id, name, name, '', '', 'Dhaka', '']
    );
  }
  const managerUid = `qa-live-schedule-manager-a-${marker}`;
  const foreignManagerUid = `qa-live-schedule-manager-b-${marker}`;
  const teacherUid = `qa-live-schedule-teacher-a-${marker}`;
  for (const [uid, role, branchId] of [
    [managerUid, 'branch_manager', branchA],
    [foreignManagerUid, 'branch_manager', branchB],
    [teacherUid, 'teacher', branchA],
  ]) {
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [uid, uid, `${uid}@integration.test`, 'test-hash', uid, '', role, branchId, now]
    );
  }
  const courseId = `qa-live-schedule-course-a-${marker}`;
  await db.run(
    `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
     SELECT ?, 'QA Branch Schedule Course', title_bn, subtitle, subtitle_bn, category, level, ?, ?, ?, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
     FROM courses WHERE id = ?`,
    [courseId, teacherUid, teacherUid, branchA, now, now, 'ielts-band-8-mastery']
  );
  const foreignCourseId = `qa-live-schedule-course-b-${marker}`;
  await db.run(
    `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
     SELECT ?, 'QA Foreign Branch Course', title_bn, subtitle, subtitle_bn, category, level, ?, ?, ?, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
     FROM courses WHERE id = ?`,
    [foreignCourseId, teacherUid, teacherUid, branchB, now, now, 'ielts-band-8-mastery']
  );
  const foreignBatchId = `qa-live-schedule-batch-b-${marker}`;
  await db.run(
    'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [foreignBatchId, foreignCourseId, 'QA Foreign Branch Batch', '2030-01-01', '2030-03-01', now]
  );
  const batchId = `qa-live-schedule-batch-a-${marker}`;
  await db.run(
    'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [batchId, courseId, 'QA Evening Batch', '2030-01-01', '2030-03-01', now]
  );

  const managerToken = signSessionToken(managerUid, 'branch_manager');
  const foreignManagerToken = signSessionToken(foreignManagerUid, 'branch_manager');
  const options = await apiJson<{ teachers: Array<{ id: string }>; courses: Array<{ id: string }>; batches: Array<{ id: string }> }>(
    '/api/branch/live-classes/options', { token: managerToken }
  );
  assert.equal(options.status, 200);
  assert.ok(options.data.teachers.some((teacher) => teacher.id === teacherUid));
  assert.ok(options.data.courses.some((course) => course.id === courseId));
  assert.ok(options.data.batches.some((batch) => batch.id === batchId));
  assert.equal(options.data.courses.some((course) => course.id === foreignCourseId), false, 'Branch Manager options must exclude courses assigned to another branch.');
  assert.equal(options.data.batches.some((batch) => batch.id === foreignBatchId), false, 'Branch Manager options must exclude batches belonging to another branch course.');

  const created = await apiJson<{ liveClass: { id: string; branchId: string; branchName: string; instructorId: string } }>(
    '/api/branch/live-classes',
    {
      method: 'POST',
      token: managerToken,
      body: {
        title: 'Branch Manager Scheduled Class',
        instructorId: teacherUid,
        track: 'IELTS',
        branchName: 'Attacker Supplied Branch Name',
        scheduledIso: '2035-01-01T12:00:00.000Z',
        scheduledAtLabel: 'QA schedule',
        durationMinutes: 60,
        meetingLink: 'https://meet.example/branch-schedule',
        courseId,
        batchId,
        classMode: 'external',
      },
    }
  );
  assert.equal(created.status, 201);
  assert.equal(created.data.liveClass.branchId, branchA);
  assert.equal(created.data.liveClass.branchName, 'QA Schedule Branch A');
  assert.equal(created.data.liveClass.instructorId, teacherUid);

  const listed = await apiJson<{ liveClasses: Array<{ id: string; branchId: string }> }>('/api/branch/live-classes', { token: managerToken });
  assert.equal(listed.status, 200);
  assert.ok(listed.data.liveClasses.some((item) => item.id === created.data.liveClass.id));
  assert.ok(listed.data.liveClasses.every((item) => item.branchId === branchA));

  const crossBranchEdit = await apiJson(`/api/branch/live-classes/${created.data.liveClass.id}`, {
    method: 'PUT', token: foreignManagerToken, body: { title: 'Unauthorized cross-branch edit' },
  });
  assert.equal(crossBranchEdit.status, 403);

  const updated = await apiJson<{ liveClass: { title: string; instructorId: string; branchId: string } }>(
    `/api/branch/live-classes/${created.data.liveClass.id}`,
    { method: 'PUT', token: managerToken, body: { title: 'Updated Branch Manager Class', instructorId: teacherUid, scheduledIso: '2035-01-02T12:00:00.000Z' } }
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.data.liveClass.title, 'Updated Branch Manager Class');
  assert.equal(updated.data.liveClass.branchId, branchA);

  const crossBranchDelete = await apiJson(`/api/branch/live-classes/${created.data.liveClass.id}`, {
    method: 'DELETE', token: foreignManagerToken,
  });
  assert.equal(crossBranchDelete.status, 403);

  const activated = await apiJson<{ active: boolean }>(`/api/branch/live-classes/${created.data.liveClass.id}/toggle`, {
    method: 'PATCH', token: managerToken,
  });
  assert.equal(activated.status, 200);
  assert.equal(activated.data.active, true);
  const activeDelete = await apiJson(`/api/branch/live-classes/${created.data.liveClass.id}`, { method: 'DELETE', token: managerToken });
  assert.equal(activeDelete.status, 409);
  const deactivated = await apiJson<{ active: boolean }>(`/api/branch/live-classes/${created.data.liveClass.id}/toggle`, {
    method: 'PATCH', token: managerToken,
  });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.data.active, false);
  const deleted = await apiJson<{ deleted: string }>(`/api/branch/live-classes/${created.data.liveClass.id}`, {
    method: 'DELETE', token: managerToken,
  });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.deleted, created.data.liveClass.id);

  const crossBranchCourse = await apiJson('/api/branch/live-classes', {
    method: 'POST', token: managerToken,
    body: { title: 'Cross Branch Course Class', instructorId: teacherUid, courseId: foreignCourseId, batchId: foreignBatchId, classMode: 'p2p', scheduledIso: '2035-01-01T12:00:00.000Z' },
  });
  assert.equal(crossBranchCourse.status, 403, 'Branch Manager must not schedule a class against a course assigned to another branch.');

  const wrongBranchTeacher = `qa-live-schedule-teacher-b-${marker}`;
  await db.run(
    'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
    [wrongBranchTeacher, wrongBranchTeacher, `${wrongBranchTeacher}@integration.test`, 'test-hash', wrongBranchTeacher, '', 'teacher', branchB, now]
  );
  const invalidTeacher = await apiJson('/api/branch/live-classes', {
    method: 'POST', token: managerToken,
    body: { title: 'Wrong Branch Teacher', instructorId: wrongBranchTeacher, scheduledIso: '2035-01-01T12:00:00.000Z', meetingLink: 'https://meet.example/wrong-branch' },
  });
  assert.equal(invalidTeacher.status, 403);
  } finally {
    await db.run('DELETE FROM live_classroom_signals WHERE live_class_id IN (SELECT id FROM live_classes WHERE branch_id IN (?, ?))', [branchA, branchB]);
    await db.run('DELETE FROM live_classes WHERE branch_id IN (?, ?)', [branchA, branchB]);
    await db.run('DELETE FROM course_batches WHERE course_id IN (?, ?)', [`qa-live-schedule-course-a-${marker}`, `qa-live-schedule-course-b-${marker}`]);
    await db.run('DELETE FROM courses WHERE id IN (?, ?)', [`qa-live-schedule-course-a-${marker}`, `qa-live-schedule-course-b-${marker}`]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?, ?, ?)', [`qa-live-schedule-manager-a-${marker}`, `qa-live-schedule-manager-b-${marker}`, `qa-live-schedule-teacher-a-${marker}`, `qa-live-schedule-teacher-b-${marker}`]);
    await db.run('DELETE FROM branches WHERE id IN (?, ?)', [branchA, branchB]);
  }
});



test('Branch Manager weekly routines enforce branch, teacher and batch ownership and appear only for linked Guardian students', async () => {
  const now = new Date().toISOString();
  const marker = crypto.randomUUID();
  const branchA = `qa-weekly-routine-a-${marker}`;
  const branchB = `qa-weekly-routine-b-${marker}`;
  const managerUid = `qa-weekly-manager-a-${marker}`;
  const foreignManagerUid = `qa-weekly-manager-b-${marker}`;
  const teacherUid = `qa-weekly-teacher-a-${marker}`;
  const guardianUid = `qa-weekly-guardian-${marker}`;
  const studentA = `qa-weekly-student-a-${marker}`;
  const studentB = `qa-weekly-student-b-${marker}`;
  const courseId = `qa-weekly-course-${marker}`;
  const batchId = `qa-weekly-batch-${marker}`;
  let routineId = '';
  let adminRoutineId = '';
  try {
    for (const [id, name] of [[branchA, 'QA Weekly Routine A'], [branchB, 'QA Weekly Routine B']]) {
      await db.run(
        'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
        [id, name, name, '', '', 'Dhaka', '']
      );
    }
    for (const [uid, role, branchId, email] of [
      [managerUid, 'branch_manager', branchA, `${managerUid}@integration.test`],
      [foreignManagerUid, 'branch_manager', branchB, `${foreignManagerUid}@integration.test`],
      [teacherUid, 'teacher', branchA, `${teacherUid}@integration.test`],
      [guardianUid, 'guardian', branchA, `${guardianUid}@integration.test`],
      [studentA, 'student', branchA, `${studentA}@integration.test`],
      [studentB, 'student', branchB, `${studentB}@integration.test`],
    ]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, email, 'test-hash', uid, '', role, branchId, now]
      );
    }
    await db.run(
      `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
       SELECT ?, 'QA Weekly Routine Course', title_bn, subtitle, subtitle_bn, category, level, ?, ?, ?, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
       FROM courses WHERE id = ?`,
      [courseId, teacherUid, teacherUid, branchA, now, now, 'ielts-band-8-mastery']
    );
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [batchId, courseId, 'QA Weekly Evening Batch', '2030-01-01', '2030-03-01', now]
    );
    for (const studentId of [studentA, studentB]) {
      await db.run(
        'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, batch_id, status) VALUES (?, ?, ?, ?, ?, ?)',
        [`enr-${studentId}`, studentId, courseId, now, batchId, 'active']
      );
      await db.run(
        'INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [`gr-${studentId}`, guardianUid, `${guardianUid}@integration.test`, studentId, studentId, 'QA Weekly Routine A', 'QA', 90, 85, '', 'integration-test', now]
      );
    }

    const managerToken = signSessionToken(managerUid, 'branch_manager');
    const foreignManagerToken = signSessionToken(foreignManagerUid, 'branch_manager');
    const guardianToken = signSessionToken(guardianUid, 'guardian');
    const adminRoutineToken = adminToken;
    const created = await apiJson<{ id: string }>('/api/branch/class-routines', {
      method: 'POST', token: managerToken,
      body: { courseId, batchId, teacherId: teacherUid, weekday: 2, startTime: '18:00', endTime: '19:00', mode: 'hybrid', room: 'Room 2' },
    });
    assert.equal(created.status, 201);
    routineId = created.data.id;

    const duplicate = await apiJson('/api/branch/class-routines', {
      method: 'POST', token: managerToken,
      body: { courseId, batchId, teacherId: teacherUid, weekday: 2, startTime: '18:30', endTime: '19:30', mode: 'offline' },
    });
    assert.equal(duplicate.status, 409, 'Overlapping class times for the same teacher or batch must be rejected.');

    const listed = await apiJson<{ routines: Array<{ id: string; branchId: string; teacherName: string }> }>('/api/branch/class-routines', { token: managerToken });
    assert.equal(listed.status, 200);
    assert.ok(listed.data.routines.some((row) => row.id === routineId && row.branchId === branchA));
    const foreignList = await apiJson<{ routines: Array<{ id: string }> }>('/api/branch/class-routines', { token: foreignManagerToken });
    assert.equal(foreignList.status, 200);
    assert.equal(foreignList.data.routines.some((row) => row.id === routineId), false);

    const crossBranchEdit = await apiJson(`/api/branch/class-routines/${routineId}`, {
      method: 'PUT', token: foreignManagerToken,
      body: { courseId, batchId, teacherId: teacherUid, weekday: 2, startTime: '19:00', endTime: '20:00', mode: 'offline' },
    });
    assert.equal(crossBranchEdit.status, 403);
    const crossBranchDelete = await apiJson(`/api/branch/class-routines/${routineId}`, {
      method: 'DELETE', token: foreignManagerToken,
    });
    assert.equal(crossBranchDelete.status, 403);

    const adminCreated = await apiJson<{ id: string }>('/api/branch/class-routines', {
      method: 'POST', token: adminRoutineToken,
      body: { branchId: branchA, courseId, batchId, teacherId: teacherUid, weekday: 4, startTime: '20:00', endTime: '21:00', mode: 'offline' },
    });
    assert.equal(adminCreated.status, 201);
    adminRoutineId = adminCreated.data.id;
    const adminDeleted = await apiJson<{ deleted: string }>(`/api/branch/class-routines/${adminCreated.data.id}`, {
      method: 'DELETE', token: adminRoutineToken,
    });
    assert.equal(adminDeleted.status, 200);
    assert.equal(adminDeleted.data.deleted, adminCreated.data.id);

    const updated = await apiJson(`/api/branch/class-routines/${routineId}`, {
      method: 'PUT', token: managerToken,
      body: { courseId, batchId, teacherId: teacherUid, weekday: 2, startTime: '19:00', endTime: '20:00', mode: 'online', room: 'Online' },
    });
    assert.equal(updated.status, 200);

    const guardianWorkspace = await apiJson<{ routines: Array<{ id: string; studentIds: string[]; weekday: number; startTime: string }> }>(
      '/api/guardian/workspace', { token: guardianToken }
    );
    assert.equal(guardianWorkspace.status, 200);
    const guardianRoutine = guardianWorkspace.data.routines.find((row) => row.id === routineId);
    assert.ok(guardianRoutine, 'The linked student in the routine branch should see the weekly routine.');
    assert.deepEqual(guardianRoutine.studentIds, [studentA], 'A student enrolled from another branch must not inherit this branch routine.');
    assert.equal(guardianRoutine.weekday, 2);
    assert.equal(guardianRoutine.startTime, '19:00');
    await db.run("UPDATE enrollments SET status = 'completed' WHERE user_id = ?", [studentA]);
    const completedStudentWorkspace = await apiJson<{ routines: Array<{ id: string }> }>(
      `/api/guardian/workspace?studentId=${encodeURIComponent(studentA)}`, { token: guardianToken }
    );
    assert.equal(completedStudentWorkspace.data.routines.some((row) => row.id === routineId), false, 'Completed enrollments should not receive an active weekly routine.');
    await db.run("UPDATE enrollments SET status = 'active' WHERE user_id = ?", [studentA]);
    await db.run('UPDATE course_batches SET active = 0 WHERE id = ?', [batchId]);
    const inactiveBatchWorkspace = await apiJson<{ routines: Array<{ id: string }> }>(
      `/api/guardian/workspace?studentId=${encodeURIComponent(studentA)}`, { token: guardianToken }
    );
    assert.equal(inactiveBatchWorkspace.data.routines.some((row) => row.id === routineId), false, 'Inactive batches should not expose weekly routines.');
    await db.run('UPDATE course_batches SET active = 1 WHERE id = ?', [batchId]);

    const otherStudentWorkspace = await apiJson<{ routines: Array<{ id: string }> }>(
      `/api/guardian/workspace?studentId=${encodeURIComponent(studentB)}`, { token: guardianToken }
    );
    assert.equal(otherStudentWorkspace.status, 200);
    assert.equal(otherStudentWorkspace.data.routines.some((row) => row.id === routineId), false);

    const disabled = await apiJson<{ active: boolean }>(`/api/branch/class-routines/${routineId}/toggle`, { method: 'PATCH', token: managerToken });
    assert.equal(disabled.status, 200);
    assert.equal(disabled.data.active, false);
    const deleted = await apiJson<{ deleted: string }>(`/api/branch/class-routines/${routineId}`, {
      method: 'DELETE', token: managerToken,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.data.deleted, routineId);
    const noLongerVisible = await apiJson<{ routines: Array<{ id: string }> }>('/api/guardian/workspace', { token: guardianToken });
    assert.equal(noLongerVisible.data.routines.some((row) => row.id === routineId), false);
  } finally {
    await db.run('DELETE FROM branch_class_routines WHERE branch_id IN (?, ?)', [branchA, branchB]);
    await db.run('DELETE FROM activity_logs WHERE actor_email = ? AND action_type LIKE ?', [`${managerUid}@integration.test`, 'branch_class_routine_%']);
    if (adminRoutineId) await db.run('DELETE FROM activity_logs WHERE action_type LIKE ? AND summary LIKE ?', ['branch_class_routine_%', `%${adminRoutineId}%`]);
    await db.run('DELETE FROM guardian_reports WHERE guardian_id = ?', [guardianUid]);
    await db.run('DELETE FROM enrollments WHERE user_id IN (?, ?)', [studentA, studentB]);
    await db.run('DELETE FROM course_batches WHERE id = ?', [batchId]);
    await db.run('DELETE FROM courses WHERE id = ?', [courseId]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?, ?, ?, ?, ?)', [managerUid, foreignManagerUid, teacherUid, guardianUid, studentA, studentB]);
    await db.run('DELETE FROM branches WHERE id IN (?, ?)', [branchA, branchB]);
  }
});


test('In-app notification feed is user-scoped, unread-only and hides rescheduled classes', async () => {
  const now = new Date();
  const createdAt = now.toISOString();
  const scheduledIso = new Date(now.getTime() + 20 * 60_000).toISOString();
  const classId = 'qa-notification-class';
  const studentUid = 'qa-notification-student';
  const otherStudentUid = 'qa-notification-other';
  const guardianUid = 'qa-notification-guardian';
  const studentNotificationId = 'qa-notification-student-row';
  const guardianNotificationId = 'qa-notification-guardian-row';
  try {
    for (const [uid, role] of [[studentUid, 'student'], [otherStudentUid, 'student'], [guardianUid, 'guardian']]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, `${uid}@integration.test`, 'test-hash', uid, '', role, '', createdAt]
      );
    }
    await db.run(
      'INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at, class_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 60, 30, 0, ?, 1, ?, ?)',
      [classId, 'QA Notification Class', 'QA Teacher', '', 'IELTS', 'Main Campus', 'Upcoming', scheduledIso, 'https://meet.example.test/qa-notification', createdAt, 'external']
    );
    for (const [id, userId, role, targetView] of [
      [studentNotificationId, studentUid, 'live-class-30m', 'my-learning'],
      [guardianNotificationId, guardianUid, 'live-class-30m', 'guardian'],
    ]) {
      await db.run(
        'INSERT INTO user_notifications (id, user_id, related_id, related_schedule, reminder_type, title_bn, title_en, message_bn, message_en, target_view, dedupe_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)',
        [id, userId, classId, scheduledIso, role, 'লাইভ ক্লাসের রিমাইন্ডার', 'Live class reminder', 'বাংলা বার্তা', 'English message', targetView, `qa-notification:${id}`, createdAt]
      );
    }

    const studentToken = signSessionToken(studentUid, 'student');
    const guardianToken = signSessionToken(guardianUid, 'guardian');
    const otherToken = signSessionToken(otherStudentUid, 'student');
    const studentFeed = await apiJson<{ notifications: Array<{ id: string; title: string }> }>('/api/notifications?lang=en', { token: studentToken });
    const guardianFeed = await apiJson<{ notifications: Array<{ id: string; title: string }> }>('/api/notifications?lang=bn', { token: guardianToken });
    const otherFeed = await apiJson<{ notifications: unknown[] }>('/api/notifications', { token: otherToken });
    assert.equal(studentFeed.data.notifications.length, 1);
    assert.equal(guardianFeed.data.notifications.length, 1);
    assert.equal(otherFeed.data.notifications.length, 0);
    assert.equal(studentFeed.data.notifications[0].title, 'Live class reminder');
    assert.equal(guardianFeed.data.notifications[0].title, 'লাইভ ক্লাসের রিমাইন্ডার');

    const unauthorized = await apiJson<{ read: boolean }>(
      `/api/notifications/${guardianNotificationId}/read`, { method: 'PATCH', token: studentToken }
    );
    assert.equal(unauthorized.data.read, false);
    const read = await apiJson<{ read: boolean }>(
      `/api/notifications/${studentNotificationId}/read`, { method: 'PATCH', token: studentToken }
    );
    assert.equal(read.data.read, true);
    const afterRead = await apiJson<{ notifications: unknown[] }>('/api/notifications', { token: studentToken });
    assert.equal(afterRead.data.notifications.length, 0);
    const readAll = await apiJson<{ read: number }>('/api/notifications/read-all', { method: 'POST', token: guardianToken });
    assert.equal(readAll.data.read, 1);
    const guardianAfterReadAll = await apiJson<{ notifications: unknown[] }>('/api/notifications', { token: guardianToken });
    assert.equal(guardianAfterReadAll.data.notifications.length, 0);

    await db.run('UPDATE live_classes SET scheduled_iso = ? WHERE id = ?', [new Date(now.getTime() + 25 * 60_000).toISOString(), classId]);
    const staleGuardianFeed = await apiJson<{ notifications: unknown[] }>('/api/notifications', { token: guardianToken });
    assert.equal(staleGuardianFeed.data.notifications.length, 0, 'Notifications from a previous schedule must not remain visible.');
  } finally {
    await db.run('DELETE FROM user_notifications WHERE id IN (?, ?)', [studentNotificationId, guardianNotificationId]);
    await db.run('DELETE FROM live_classes WHERE id = ?', [classId]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?, ?)', [studentUid, otherStudentUid, guardianUid]);
  }
});


test('in-app live-class notifications are private to the recipient and support read and read-all actions', async () => {
  const now = new Date().toISOString();
  const marker = crypto.randomUUID();
  const studentA = `qa-notification-student-a-${marker}`;
  const studentB = `qa-notification-student-b-${marker}`;
  const classId = `qa-notification-live-class-${marker}`;
  const notificationId = `qa-notification-${marker}`;
  const scheduledIso = new Date(Date.now() + 15 * 60_000).toISOString();
  try {
    for (const uid of [studentA, studentB]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, `${uid}@integration.test`, 'test-hash', uid, '', 'student', '', now]
      );
    }
    await db.run(
      `INSERT INTO live_classes (
        id, title, instructor_name, track, branch_name, scheduled_at_label,
        scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link,
        active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [classId, 'QA Notification Class', 'QA Teacher', 'IELTS', 'Main Campus', 'Upcoming', scheduledIso, 60, 30, 1, '', now]
    );
    await db.run(
      'INSERT INTO user_notifications (id, user_id, related_id, related_schedule, reminder_type, title_bn, title_en, message_bn, message_en, target_view, dedupe_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)',
      [notificationId, studentA, classId, scheduledIso, 'live-class-10m', 'রিমাইন্ডার', 'Reminder', 'ক্লাস শুরু হবে', 'Class starts soon', 'my-learning', `qa-dedupe-${marker}`, now]
    );

    const tokenA = signSessionToken(studentA, 'student');
    const tokenB = signSessionToken(studentB, 'student');
    const ownFeed = await apiJson<{ notifications: Array<{ id: string; title: string }> }>('/api/notifications?lang=en', { token: tokenA });
    assert.equal(ownFeed.status, 200);
    assert.equal(ownFeed.data.notifications.length, 1);
    assert.equal(ownFeed.data.notifications[0].id, `live-reminder-${notificationId}`);

    const otherFeed = await apiJson<{ notifications: Array<{ id: string }> }>('/api/notifications?lang=en', { token: tokenB });
    assert.equal(otherFeed.status, 200);
    assert.equal(otherFeed.data.notifications.length, 0);

    const forbiddenRead = await apiJson<{ read: boolean }>(`/api/notifications/${notificationId}/read`, { method: 'PATCH', token: tokenB });
    assert.equal(forbiddenRead.status, 200);
    assert.equal(forbiddenRead.data.read, false);

    const markedRead = await apiJson<{ read: boolean }>(`/api/notifications/${notificationId}/read`, { method: 'PATCH', token: tokenA });
    assert.equal(markedRead.data.read, true);
    const afterRead = await apiJson<{ notifications: Array<{ id: string }> }>('/api/notifications?lang=en', { token: tokenA });
    assert.equal(afterRead.data.notifications.length, 0);

    const secondId = `qa-notification-second-${marker}`;
    await db.run(
      'INSERT INTO user_notifications (id, user_id, related_id, related_schedule, reminder_type, title_bn, title_en, message_bn, message_en, target_view, dedupe_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)',
      [secondId, studentA, classId, scheduledIso, 'live-class-30m', 'রিমাইন্ডার', 'Reminder', 'ক্লাস শুরু হবে', 'Class starts soon', 'my-learning', `qa-dedupe-second-${marker}`, now]
    );
    const readAll = await apiJson<{ read: number }>('/api/notifications/read-all', { method: 'POST', token: tokenA });
    assert.equal(readAll.status, 200);
    assert.equal(readAll.data.read, 1);
  } finally {
    await db.run('DELETE FROM user_notifications WHERE user_id IN (?, ?)', [studentA, studentB]);
    await db.run('DELETE FROM live_classes WHERE id = ?', [classId]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?)', [studentA, studentB]);
  }
});


test('Branch Manager batch and room CRUD is branch-scoped and protects linked records', async () => {
  const now = new Date().toISOString();
  const marker = crypto.randomUUID();
  const branchA = `qa-resources-branch-a-${marker}`;
  const branchB = `qa-resources-branch-b-${marker}`;
  const managerA = `qa-resources-manager-a-${marker}`;
  const managerB = `qa-resources-manager-b-${marker}`;
  const teacherA = `qa-resources-teacher-a-${marker}`;
  const teacherB = `qa-resources-teacher-b-${marker}`;
  const studentA = `qa-resources-student-a-${marker}`;
  const courseA = `qa-resources-course-a-${marker}`;
  const courseB = `qa-resources-course-b-${marker}`;
  let batchA = '';
  let batchB = '';
  let roomA = '';
  let roomB = '';
  try {
    for (const [id, name] of [[branchA, 'QA Resources A'], [branchB, 'QA Resources B']]) {
      await db.run(
        'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
        [id, name, name, '', '', 'Dhaka', '']
      );
    }
    for (const [uid, role, branchId] of [
      [managerA, 'branch_manager', branchA],
      [managerB, 'branch_manager', branchB],
      [teacherA, 'teacher', branchA],
      [teacherB, 'teacher', branchB],
      [studentA, 'student', branchA],
    ]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, `${uid}@integration.test`, 'test-hash', uid, '', role, branchId, now]
      );
    }
    for (const [courseId, teacherId, branchId, title] of [
      [courseA, teacherA, branchA, 'QA Branch Resources Course A'],
      [courseB, teacherB, branchB, 'QA Branch Resources Course B'],
    ]) {
      await db.run(
        `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
         SELECT ?, ?, title_bn, subtitle, subtitle_bn, category, level, ?, ?, ?, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
         FROM courses WHERE id = ?`,
        [courseId, title, teacherId, teacherId, branchId, now, now, 'ielts-band-8-mastery']
      );
    }

    const managerTokenA = signSessionToken(managerA, 'branch_manager');
    const managerTokenB = signSessionToken(managerB, 'branch_manager');

    const createdBatch = await apiJson<{ batch: { id: string; branchId: string } }>('/api/branch/batches', {
      method: 'POST', token: managerTokenA,
      body: { branchId: branchB, courseId: courseA, name: 'QA Evening Batch', startsAt: '2030-01-01', endsAt: '2030-03-01' },
    });
    assert.equal(createdBatch.status, 201);
    batchA = createdBatch.data.batch.id;
    assert.equal(createdBatch.data.batch.branchId, branchA, 'A Branch Manager must not be able to override their assigned branch.');

    const duplicateBatch = await apiJson('/api/branch/batches', {
      method: 'POST', token: managerTokenA,
      body: { courseId: courseA, name: 'qa evening batch' },
    });
    assert.equal(duplicateBatch.status, 409);

    const foreignBatch = await apiJson('/api/branch/batches', {
      method: 'POST', token: managerTokenB,
      body: { branchId: branchA, courseId: courseA, name: 'Foreign Batch' },
    });
    assert.equal(foreignBatch.status, 403);

    const ownResources = await apiJson<{ batches: Array<{ id: string; branchId: string }>; rooms: Array<{ id: string }> }>('/api/branch/resources', { token: managerTokenA });
    assert.equal(ownResources.status, 200);
    assert.ok(ownResources.data.batches.some((row) => row.id === batchA && row.branchId === branchA));
    const foreignResources = await apiJson<{ batches: Array<{ id: string }>; rooms: Array<{ id: string }> }>('/api/branch/resources', { token: managerTokenB });
    assert.equal(foreignResources.status, 200);
    assert.equal(foreignResources.data.batches.some((row) => row.id === batchA), false);

    const foreignBatchUpdate = await apiJson(`/api/branch/batches/${batchA}`, { method: 'PATCH', token: managerTokenB, body: { name: 'Hijacked Batch' } });
    assert.equal(foreignBatchUpdate.status, 403);
    const foreignBatchDelete = await apiJson(`/api/branch/batches/${batchA}`, { method: 'DELETE', token: managerTokenB });
    assert.equal(foreignBatchDelete.status, 403);

    const createdRoom = await apiJson<{ room: { id: string; branchId: string } }>('/api/branch/rooms', {
      method: 'POST', token: managerTokenA,
      body: { branchId: branchB, name: 'Room A-101', capacity: 32, location: 'First floor' },
    });
    assert.equal(createdRoom.status, 201);
    roomA = createdRoom.data.room.id;
    assert.equal(createdRoom.data.room.branchId, branchA);

    const duplicateRoom = await apiJson('/api/branch/rooms', {
      method: 'POST', token: managerTokenA, body: { name: 'room a-101', capacity: 32 },
    });
    assert.equal(duplicateRoom.status, 409);
    const invalidRoom = await apiJson('/api/branch/rooms', {
      method: 'POST', token: managerTokenA, body: { name: 'Room invalid', capacity: 501 },
    });
    assert.equal(invalidRoom.status, 400);

    const foreignRoomUpdate = await apiJson(`/api/branch/rooms/${roomA}`, { method: 'PATCH', token: managerTokenB, body: { capacity: 40 } });
    assert.equal(foreignRoomUpdate.status, 403);
    const foreignRoomDelete = await apiJson(`/api/branch/rooms/${roomA}`, { method: 'DELETE', token: managerTokenB });
    assert.equal(foreignRoomDelete.status, 403);

    const updatedRoom = await apiJson<{ capacity: number }>(`/api/branch/rooms/${roomA}`, { method: 'PATCH', token: managerTokenA, body: { capacity: 40 } });
    assert.equal(updatedRoom.status, 200);
    assert.equal(updatedRoom.data.capacity, 40);

    await db.run(
      'INSERT INTO enrollments (id, user_id, course_id, enrolled_at, batch_id, status) VALUES (?, ?, ?, ?, ?, ?)',
      [`qa-resources-enrollment-${marker}`, studentA, courseA, now, batchA, 'active']
    );
    const protectedDelete = await apiJson(`/api/branch/batches/${batchA}`, { method: 'DELETE', token: managerTokenA });
    assert.equal(protectedDelete.status, 409, 'A batch with enrolled students must not be deleted.');
    const deactivated = await apiJson<{ active: boolean }>(`/api/branch/batches/${batchA}`, { method: 'PATCH', token: managerTokenA, body: { active: false } });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.active, false);

    await db.run('DELETE FROM enrollments WHERE batch_id = ?', [batchA]);
    const deletedBatch = await apiJson<{ deleted: string }>(`/api/branch/batches/${batchA}`, { method: 'DELETE', token: managerTokenA });
    assert.equal(deletedBatch.status, 200);
    batchA = '';

    const deletedRoom = await apiJson<{ deleted: string }>(`/api/branch/rooms/${roomA}`, { method: 'DELETE', token: managerTokenA });
    assert.equal(deletedRoom.status, 200);
    roomA = '';

    const adminCreatedBatch = await apiJson<{ batch: { id: string; branchId: string } }>('/api/branch/batches', {
      method: 'POST', token: adminToken,
      body: { branchId: branchB, courseId: courseB, name: 'Admin Managed Batch' },
    });
    assert.equal(adminCreatedBatch.status, 201);
    batchB = adminCreatedBatch.data.batch.id;
    assert.equal(adminCreatedBatch.data.batch.branchId, branchB);

    const adminCreatedRoom = await apiJson<{ room: { id: string; branchId: string } }>('/api/branch/rooms', {
      method: 'POST', token: adminToken,
      body: { branchId: branchB, name: 'Admin Room B', capacity: 24 },
    });
    assert.equal(adminCreatedRoom.status, 201);
    roomB = adminCreatedRoom.data.room.id;
    assert.equal(adminCreatedRoom.data.room.branchId, branchB);
  } finally {
    if (batchA) await db.run('DELETE FROM course_batches WHERE id = ?', [batchA]);
    if (batchB) await db.run('DELETE FROM course_batches WHERE id = ?', [batchB]);
    if (roomA) await db.run('DELETE FROM branch_rooms WHERE id = ?', [roomA]);
    if (roomB) await db.run('DELETE FROM branch_rooms WHERE id = ?', [roomB]);
    await db.run('DELETE FROM enrollments WHERE user_id = ?', [studentA]);
    await db.run('DELETE FROM courses WHERE id IN (?, ?)', [courseA, courseB]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?, ?, ?, ?)', [managerA, managerB, teacherA, teacherB, studentA]);
    await db.run('DELETE FROM branches WHERE id IN (?, ?)', [branchA, branchB]);
  }
});

test('Branch Manager batch and room CRUD stays inside the effective branch and preserves room-linked routines', async () => {
  const now = new Date().toISOString();
  const marker = crypto.randomUUID();
  const branchA = `qa-branch-resources-a-${marker}`;
  const branchB = `qa-branch-resources-b-${marker}`;
  const managerA = `qa-branch-resources-manager-a-${marker}`;
  const managerB = `qa-branch-resources-manager-b-${marker}`;
  const teacherA = `qa-branch-resources-teacher-a-${marker}`;
  const courseA = `qa-branch-resources-course-a-${marker}`;
  const courseB = `qa-branch-resources-course-b-${marker}`;
  const batchB = `qa-branch-resources-batch-b-${marker}`;
  let batchA = '';
  let roomA = '';
  let routineId = '';
  try {
    for (const [id, name] of [[branchA, 'QA Resources Branch A'], [branchB, 'QA Resources Branch B']]) {
      await db.run(
        'INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
        [id, name, name, '', '', 'Dhaka', '']
      );
    }
    for (const [uid, role, branchId] of [
      [managerA, 'branch_manager', branchA],
      [managerB, 'branch_manager', branchB],
      [teacherA, 'teacher', branchA],
    ]) {
      await db.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, `${uid}@integration.test`, 'test-hash', uid, '', role, branchId, now]
      );
    }
    const seedCourse = await db.get<{ id: string }>('SELECT id FROM courses ORDER BY id LIMIT 1');
    assert.ok(seedCourse, 'seed course is required for branch resource fixtures');
    for (const [id, title, assignedBranch] of [
      [courseA, 'QA Branch A Course', branchA],
      [courseB, 'QA Branch B Course', branchB],
    ]) {
      await db.run(
        `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
         SELECT ?, ?, title_bn, subtitle, subtitle_bn, category, level, ?, ?, ?, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, 0, 0, 1, 0, '[]', ?, ?
         FROM courses WHERE id = ?`,
        [id, title, teacherA, teacherA, assignedBranch, now, now, seedCourse.id]
      );
    }
    await db.run(
      'INSERT INTO course_batches (id, course_id, name, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [batchB, courseB, 'QA Foreign Batch', '2030-01-01', '2030-03-01', now]
    );

    const tokenA = signSessionToken(managerA, 'branch_manager');
    const tokenB = signSessionToken(managerB, 'branch_manager');

    const foreignCourseBatch = await apiJson('/api/branch/batches', {
      method: 'POST', token: tokenA,
      body: { courseId: courseB, name: 'Must Not Create', startsAt: '2030-01-01', endsAt: '2030-03-01' },
    });
    assert.equal(foreignCourseBatch.status, 403, 'An explicit course branch must take precedence over its instructor branch.');

    const createdBatch = await apiJson<{ batch: { id: string; branchId: string; courseId: string } }>('/api/branch/batches', {
      method: 'POST', token: tokenA,
      body: { courseId: courseA, name: 'QA Evening Batch', startsAt: '2030-01-01', endsAt: '2030-03-01' },
    });
    assert.equal(createdBatch.status, 201);
    batchA = createdBatch.data.batch.id;
    assert.equal(createdBatch.data.batch.branchId, branchA);

    const branchResources = await apiJson<{ batches: Array<{ id: string; branchId: string }>; rooms: Array<{ branchId: string }> }>('/api/branch/resources', { token: tokenA });
    assert.equal(branchResources.status, 200);
    assert.ok(branchResources.data.batches.some((item) => item.id === batchA));
    assert.equal(branchResources.data.batches.some((item) => item.id === batchB), false, 'Branch A must not list batches for a course explicitly assigned to Branch B.');

    const createdRoom = await apiJson<{ room: { id: string; branchId: string; name: string } }>('/api/branch/rooms', {
      method: 'POST', token: tokenA,
      body: { name: 'Room QA 1', capacity: 24, location: 'Second floor' },
    });
    assert.equal(createdRoom.status, 201);
    roomA = createdRoom.data.room.id;
    assert.equal(createdRoom.data.room.branchId, branchA);

    const foreignRoomEdit = await apiJson(`/api/branch/rooms/${roomA}`, {
      method: 'PATCH', token: tokenB, body: { name: 'Hijacked Room' },
    });
    assert.equal(foreignRoomEdit.status, 403);
    const foreignBatchEdit = await apiJson(`/api/branch/batches/${batchA}`, {
      method: 'PATCH', token: tokenB, body: { name: 'Hijacked Batch' },
    });
    assert.equal(foreignBatchEdit.status, 403);

    const createdRoutine = await apiJson<{ id: string }>('/api/branch/class-routines', {
      method: 'POST', token: tokenA,
      body: { courseId: courseA, batchId: batchA, teacherId: teacherA, weekday: 3, startTime: '17:00', endTime: '18:00', mode: 'offline', room: 'Room QA 1' },
    });
    assert.equal(createdRoutine.status, 201);
    routineId = createdRoutine.data.id;

    const renamedRoom = await apiJson<{ name: string }>('/api/branch/rooms/' + roomA, {
      method: 'PATCH', token: tokenA, body: { name: 'Room QA Renamed', capacity: 26, location: 'Third floor' },
    });
    assert.equal(renamedRoom.status, 200);
    assert.equal(renamedRoom.data.name, 'Room QA Renamed');
    const routines = await apiJson<{ routines: Array<{ id: string; room: string }> }>('/api/branch/class-routines', { token: tokenA });
    assert.equal(routines.data.routines.find((item) => item.id === routineId)?.room, 'Room QA Renamed', 'Renaming a room must preserve linked weekly routine references.');

    const usedRoomDelete = await apiJson('/api/branch/rooms/' + roomA, { method: 'DELETE', token: tokenA });
    assert.equal(usedRoomDelete.status, 409, 'A room referenced by a weekly routine cannot be deleted.');
    const usedBatchDelete = await apiJson('/api/branch/batches/' + batchA, { method: 'DELETE', token: tokenA });
    assert.equal(usedBatchDelete.status, 409, 'A batch referenced by a weekly routine cannot be deleted.');

    await db.run('UPDATE branches SET active = 0 WHERE id = ?', [branchA]);
    const inactiveBranchEdit = await apiJson('/api/branch/rooms/' + roomA, {
      method: 'PATCH', token: tokenA, body: { location: 'Should be denied' },
    });
    assert.equal(inactiveBranchEdit.status, 403, 'A manager cannot mutate resources after their branch is deactivated.');
    await db.run('UPDATE branches SET active = 1 WHERE id = ?', [branchA]);
  } finally {
    if (routineId) await db.run('DELETE FROM branch_class_routines WHERE id = ?', [routineId]);
    if (roomA) await db.run('DELETE FROM branch_rooms WHERE id = ?', [roomA]);
    if (batchA) await db.run('DELETE FROM course_batches WHERE id = ?', [batchA]);
    await db.run('DELETE FROM course_batches WHERE id = ?', [batchB]);
    await db.run('DELETE FROM courses WHERE id IN (?, ?)', [courseA, courseB]);
    await db.run('DELETE FROM users WHERE uid IN (?, ?, ?)', [managerA, managerB, teacherA]);
    await db.run('DELETE FROM branches WHERE id IN (?, ?)', [branchA, branchB]);
  }
});

test('visitor analytics uses the Bangladesh calendar day and remains Admin-PIN protected', async () => {
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const dayStart = new Date(dayKey + 'T00:00:00+06:00');
  const beforeStart = new Date(dayStart.getTime() - 1).toISOString();
  const atStart = dayStart.toISOString();
  const marker = 'visitor-analytics-dhaka-' + crypto.randomUUID();
  const beforeId = crypto.randomUUID();
  const todayId = crypto.randomUUID();
  try {
    const denied = await apiJsonRaw<{ error: string }>('/api/admin/visitor-analytics', { token: adminToken });
    assert.equal(denied.status, 403);
    const baseline = await apiJson<{
      todayViews: number; todayUniqueVisitors: number;
      daily: Array<{ date: string; views: number; visitors: number }>;
    }>('/api/admin/visitor-analytics', { token: adminToken });
    assert.equal(baseline.status, 200);
    const baselineDayViews = baseline.data.daily.find((item) => item.date === dayKey)?.views || 0;

    await db.run('INSERT INTO public_page_views (id, page_path, visitor_hash, viewed_at) VALUES (?, ?, ?, ?)', [beforeId, '/__visitor-analytics-test__', marker + '-before', beforeStart]);
    await db.run('INSERT INTO public_page_views (id, page_path, visitor_hash, viewed_at) VALUES (?, ?, ?, ?)', [todayId, '/__visitor-analytics-test__', marker + '-today', atStart]);

    const response = await apiJson<{
      todayViews: number; todayUniqueVisitors: number;
      popularPages: Array<{ path: string; views: number }>;
      daily: Array<{ date: string; views: number; visitors: number }>;
    }>('/api/admin/visitor-analytics', { token: adminToken });
    assert.equal(response.status, 200);
    assert.equal(response.data.todayViews, baseline.data.todayViews + 1);
    assert.equal(response.data.todayUniqueVisitors, baseline.data.todayUniqueVisitors + 1);
    const page = response.data.popularPages.find((item) => item.path === '/__visitor-analytics-test__');
    assert.equal(page?.views, 2);
    assert.equal(response.data.daily.find((item) => item.date === dayKey)?.views, baselineDayViews + 1);
  } finally {
    await db.run('DELETE FROM public_page_views WHERE id IN (?, ?)', [beforeId, todayId]);
  }
});

test('backend audit: persistent rate limits enforce the configured attempt window and can be reset', async () => {
  const key = 'backend-audit-rate-limit:' + crypto.randomUUID();
  try {
    await resetPersistentRateLimit(key);
    assert.equal((await checkPersistentRateLimit(key, 2, 60_000)).allowed, true);
    assert.equal((await checkPersistentRateLimit(key, 2, 60_000)).allowed, true);
    const blocked = await checkPersistentRateLimit(key, 2, 60_000);
    assert.equal(blocked.allowed, false, 'the request after the configured maximum must be blocked');
    assert.ok(blocked.retryAfterSeconds > 0, 'blocked attempts must receive a positive retry window');
  } finally {
    await resetPersistentRateLimit(key);
  }
});

test('backend audit: Study Coach external adapter uses a 10-second timeout and falls back safely', async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  const originalUrl = ENV.studyCoachExternalUrl;
  const originalApiKey = ENV.studyCoachApiKey;
  let timeoutMs = 0;
  let fetchReceivedSignal = false;
  try {
    ENV.studyCoachExternalUrl = 'https://study-coach.test.invalid';
    ENV.studyCoachApiKey = 'test-api-key';
    AbortSignal.timeout = ((milliseconds: number) => {
      timeoutMs = milliseconds;
      return new AbortController().signal;
    }) as typeof AbortSignal.timeout;
    globalThis.fetch = async (_input, init) => {
      fetchReceivedSignal = Boolean(init?.signal);
      throw new Error('simulated upstream timeout');
    };
    const reply = await generateStudyCoachResponse('How can I improve IELTS Writing Task 2?', 'en', db);
    assert.equal(timeoutMs, 10_000, 'the external adapter must use the configured 10-second timeout');
    assert.equal(fetchReceivedSignal, true, 'the timeout signal must be passed to fetch');
    assert.equal(reply.mode, 'self-hosted', 'upstream timeout must fall back to the local Study Coach');
    assert.ok(reply.answer.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
    ENV.studyCoachExternalUrl = originalUrl;
    ENV.studyCoachApiKey = originalApiKey;
  }
});


test('website live chat supports secure visitor-to-Admin round trips and closed-conversation protection', async () => {
  const started = await apiJson<{ conversationId: string; visitorToken: string; status: string }>(
    '/api/public-chat/conversations',
    { method: 'POST', body: { name: 'Website visitor', email: 'visitor@example.test', message: 'I want to know about your English courses.' } },
  );
  assert.equal(started.status, 201);
  assert.equal(started.data.status, 'open');
  assert.ok(started.data.conversationId);
  assert.ok(started.data.visitorToken);
  const conversationId = started.data.conversationId;
  const visitorToken = started.data.visitorToken;

  const missingToken = await apiJsonRaw<{ error: string }>(`/api/public-chat/conversations/${conversationId}`);
  assert.equal(missingToken.status, 401);
  const wrongTokenResponse = await fetch(`${baseUrl}/api/public-chat/conversations/${conversationId}`, {
    headers: { 'x-chat-visitor-token': 'x'.repeat(48) },
  });
  assert.equal(wrongTokenResponse.status, 404);

  const noPin = await apiJsonRaw<{ error: string }>('/api/admin/public-chat/conversations', { token: adminToken });
  assert.equal(noPin.status, 403);
  const inbox = await apiJson<{ conversations: Array<{ id: string; visitorName: string; lastMessage: string }> }>(
    '/api/admin/public-chat/conversations', { token: adminToken },
  );
  assert.equal(inbox.status, 200);
  assert.ok(inbox.data.conversations.some((item) => item.id === conversationId && item.visitorName === 'Website visitor'));

  const adminReply = await apiJson<{ sent: boolean }>(`/api/admin/public-chat/conversations/${conversationId}/messages`, {
    method: 'POST', token: adminToken, body: { message: 'Thank you. Which course level are you interested in?' },
  });
  assert.equal(adminReply.status, 201);
  assert.equal(adminReply.data.sent, true);

  const aiSettingsNoPin = await apiJsonRaw<{ error: string }>('/api/admin/public-chat/ai-settings', { token: adminToken });
  assert.equal(aiSettingsNoPin.status, 403);
  const aiSettings = await apiJson<{ enabled: boolean; providerConfigured: boolean }>(
    '/api/admin/public-chat/ai-settings', { token: adminToken },
  );
  assert.equal(aiSettings.status, 200);
  assert.equal(aiSettings.data.enabled, false);
  assert.equal(typeof aiSettings.data.providerConfigured, 'boolean');
  if (!aiSettings.data.providerConfigured) {
    const deniedEnable = await apiJson<{ error: string }>('/api/admin/public-chat/ai-settings', {
      method: 'PUT', token: adminToken, body: { enabled: true },
    });
    assert.equal(deniedEnable.status, 409, 'AI cannot be enabled without a configured provider');
  }

  const adminConversation = await apiJson<{ conversation: { aiPaused: number | boolean } }>(
    `/api/admin/public-chat/conversations/${conversationId}`, { token: adminToken },
  );
  assert.equal(adminConversation.status, 200);
  assert.equal(Number(adminConversation.data.conversation.aiPaused), 1, 'a human Admin reply must pause AI for this conversation');

  const resumeAi = await apiJson<{ updated: boolean; paused: boolean }>(
    `/api/admin/public-chat/conversations/${conversationId}/ai`,
    { method: 'PATCH', token: adminToken, body: { paused: false } },
  );
  assert.equal(resumeAi.status, 200);
  assert.equal(resumeAi.data.paused, false);
  const pauseAi = await apiJson<{ updated: boolean; paused: boolean }>(
    `/api/admin/public-chat/conversations/${conversationId}/ai`,
    { method: 'PATCH', token: adminToken, body: { paused: true } },
  );
  assert.equal(pauseAi.status, 200);
  assert.equal(pauseAi.data.paused, true);

  const withVisitorToken = await fetch(`${baseUrl}/api/public-chat/conversations/${conversationId}`, {
    headers: { 'x-chat-visitor-token': visitorToken },
  });
  assert.equal(withVisitorToken.status, 200);
  const history = await withVisitorToken.json() as { conversation: { status: string }; messages: Array<{ authorRole: string; body: string }> };
  assert.equal(history.conversation.status, 'in_progress');
  assert.deepEqual(history.messages.map((message) => message.authorRole), ['visitor', 'admin']);

  const visitorReply = await fetch(`${baseUrl}/api/public-chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-chat-visitor-token': visitorToken },
    body: JSON.stringify({ message: 'I am interested in beginner English.' }),
  });
  assert.equal(visitorReply.status, 201);

  const closed = await apiJson<{ updated: boolean }>('/api/admin/public-chat/conversations/' + conversationId, {
    method: 'PATCH', token: adminToken, body: { status: 'closed' },
  });
  assert.equal(closed.status, 200);
  const rejectedAfterClose = await fetch(`${baseUrl}/api/public-chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-chat-visitor-token': visitorToken },
    body: JSON.stringify({ message: 'A message after closure' }),
  });
  assert.equal(rejectedAfterClose.status, 409);

  const stored = await db.get<{ visitor_token_hash: string }>(
    'SELECT visitor_token_hash FROM website_chat_conversations WHERE id = ?', [conversationId],
  );
  assert.ok(stored);
  assert.notEqual(stored.visitor_token_hash, visitorToken, 'only a one-way visitor token hash may be persisted');
});

test('website live chat AI replies use published course facts and pause for human takeover', async () => {
  const originalUrl = ENV.studyCoachExternalUrl;
  const originalApiKey = ENV.studyCoachApiKey;
  const originalModel = ENV.studyCoachModel;
  let providerCalled = false;
  const assistantReply = 'Thanks for contacting Alom’s English Center. Which English level are you interested in?';

  try {
    const publishedCourse = await db.get<{ id: string }>(
      'SELECT id FROM courses WHERE published = 1 AND trashed = 0 LIMIT 1',
    );
    if (!publishedCourse) {
      const now = new Date().toISOString();
      await db.run(
        `INSERT INTO courses (
          id, title, subtitle, category, level, instructor_name, instructor_id,
          price_bdt, lesson_count, syllabus_json, created_at, updated_at, published, enrolled_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['ai-support-test-course', 'AI Support Test Course', '', 'spoken-english', 'beginner', 'AEC Test', '', 4500, 12, '[]', now, now, 1, 1],
      );
    }

    ENV.studyCoachExternalUrl = 'https://ai.example.test/v1/chat/completions';
    ENV.studyCoachApiKey = 'integration-test-api-key';
    ENV.studyCoachModel = 'integration-test-model';
    setCustomerSupportAiTransportOverrideForTests(async (_provider, payload) => {
      providerCalled = true;
      const messages = payload.messages as Array<{ role: string; content: string }>;
      assert.match(messages[0].content, /Knowledge JSON/);
      assert.match(messages[0].content, /publishedCourse|courseId/);
      return {
        choices: [{
          message: {
            content: JSON.stringify({ reply: assistantReply, needsHuman: false, confidence: 0.96 }),
          },
        }],
      };
    });

    const enabled = await apiJson<{ enabled: boolean; providerConfigured: boolean }>(
      '/api/admin/public-chat/ai-settings',
      { method: 'PUT', token: adminToken, body: { enabled: true } },
    );
    assert.equal(enabled.status, 200);
    assert.equal(enabled.data.enabled, true);
    assert.equal(enabled.data.providerConfigured, true);

    const started = await apiJson<{ conversationId: string; visitorToken: string; aiReplied: boolean }>(
      '/api/public-chat/conversations',
      { method: 'POST', body: { name: 'AI test visitor', message: 'Tell me about your English courses.', aiConsent: false } },
    );
    assert.equal(started.status, 201);
    assert.equal(started.data.aiReplied, false, 'AI must not process a visitor message before explicit consent');
    assert.equal(providerCalled, false);

    const optedInMessage = await fetch(`${baseUrl}/api/public-chat/conversations/${started.data.conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-chat-visitor-token': started.data.visitorToken },
      body: JSON.stringify({ message: 'I consent to AI support replies. Please explain the courses.', aiConsent: true }),
    });
    assert.equal(optedInMessage.status, 201);
    const optedInResult = await optedInMessage.json() as { aiReplied: boolean };
    assert.equal(optedInResult.aiReplied, true);
    assert.equal(providerCalled, true);

    const visitorHistory = await fetch(`${baseUrl}/api/public-chat/conversations/${started.data.conversationId}`, {
      headers: { 'x-chat-visitor-token': started.data.visitorToken },
    });
    assert.equal(visitorHistory.status, 200);
    const history = await visitorHistory.json() as { conversation: { aiConsent: number | boolean; aiConsentAt: string | null }; messages: Array<{ authorRole: string; body: string }> };
    assert.deepEqual(history.messages.map((message) => message.authorRole), ['visitor', 'visitor', 'ai']);
    assert.equal(history.messages[2].body, assistantReply);
    assert.equal(Number(history.conversation.aiConsent), 1);
    assert.ok(history.conversation.aiConsentAt);

    const revokedMessage = await fetch(`${baseUrl}/api/public-chat/conversations/${started.data.conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-chat-visitor-token': started.data.visitorToken },
      body: JSON.stringify({ message: 'Please do not use AI for this message.', aiConsent: false }),
    });
    assert.equal(revokedMessage.status, 201);
    const revokedResult = await revokedMessage.json() as { aiReplied: boolean };
    assert.equal(revokedResult.aiReplied, false, 'withdrawing consent must stop AI replies immediately');
    const consentAfterRevoke = await apiJson<{ conversation: { aiConsent: number | boolean; aiConsentAt: string | null } }>(
      `/api/admin/public-chat/conversations/${started.data.conversationId}`, { token: adminToken },
    );
    assert.equal(Number(consentAfterRevoke.data.conversation.aiConsent), 0);
    assert.equal(consentAfterRevoke.data.conversation.aiConsentAt, null);

    const humanReply = await apiJson<{ sent: boolean }>(
      `/api/admin/public-chat/conversations/${started.data.conversationId}/messages`,
      { method: 'POST', token: adminToken, body: { message: 'A team member can help you choose a class.' } },
    );
    assert.equal(humanReply.status, 201);
    const conversation = await apiJson<{ conversation: { aiPaused: number | boolean } }>(
      `/api/admin/public-chat/conversations/${started.data.conversationId}`,
      { token: adminToken },
    );
    assert.equal(Number(conversation.data.conversation.aiPaused), 1);

    const followup = await fetch(`${baseUrl}/api/public-chat/conversations/${started.data.conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-chat-visitor-token': started.data.visitorToken },
      body: JSON.stringify({ message: 'I have one more question.' }),
    });
    assert.equal(followup.status, 201);
    const followupResult = await followup.json() as { aiReplied: boolean };
    assert.equal(followupResult.aiReplied, false, 'AI must stay paused after a human Admin takes over');

    const disabled = await apiJson<{ enabled: boolean }>(
      '/api/admin/public-chat/ai-settings',
      { method: 'PUT', token: adminToken, body: { enabled: false } },
    );
    assert.equal(disabled.status, 200);
    assert.equal(disabled.data.enabled, false);
  } finally {
    try {
      await apiJson('/api/admin/public-chat/ai-settings', {
        method: 'PUT', token: adminToken, body: { enabled: false },
      });
    } catch { /* Preserve the original test failure if cleanup cannot reach the API. */ }
    setCustomerSupportAiTransportOverrideForTests();
    ENV.studyCoachExternalUrl = originalUrl;
    ENV.studyCoachApiKey = originalApiKey;
    ENV.studyCoachModel = originalModel;
  }
});

test('student and admission management: create, search, edit, validate, protect and delete records end-to-end', async () => {
  const marker = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const email = `qa.student.${marker}@integration.test`;
  const phone = `017${String(Date.now()).slice(-8)}`;
  const uidHolder: { uid?: string } = {};
  let applicationId = '';
  const noPinCreate = await apiJson<{ error: string }>('/api/admin/users', {
    method: 'POST', token: adminToken, skipPinToken: true,
    body: { displayName: 'PIN Required Student', email: `no-pin.${marker}@integration.test`, password: 'StudentPass!2026' },
  });
  assert.equal(noPinCreate.status, 403, 'student account creation must require the Admin PIN');

  try {
    const created = await apiJson<{ user: { uid: string; email: string; displayName: string; phone: string; role: string } }>('/api/admin/users', {
      method: 'POST', token: adminToken,
      body: { displayName: 'QA Student Record', email, phone, password: 'StudentPass!2026', role: 'student' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.user.email, email);
    assert.equal(created.data.user.displayName, 'QA Student Record');
    assert.equal(created.data.user.phone, phone);
    assert.equal(created.data.user.role, 'student');
    uidHolder.uid = created.data.user.uid;

    const duplicateEmail = await apiJson<{ error: string }>('/api/admin/users', {
      method: 'POST', token: adminToken,
      body: { displayName: 'Duplicate Email Student', email, phone: '', password: 'StudentPass!2026', role: 'student' },
    });
    assert.equal(duplicateEmail.status, 409, 'duplicate email must not create a second account');

    const duplicatePhone = await apiJson<{ error: string }>('/api/admin/users', {
      method: 'POST', token: adminToken,
      body: { displayName: 'Duplicate Phone Student', email: `other.${marker}@integration.test`, phone, password: 'StudentPass!2026', role: 'student' },
    });
    assert.equal(duplicatePhone.status, 409, 'duplicate mobile number must not be linked to another account');

    const found = await apiJson<{ users: Array<{ uid: string; email: string }>; total: number }>(
      `/api/admin/users?page=1&limit=10&role=student&search=${encodeURIComponent(email)}`, { token: adminToken },
    );
    assert.equal(found.status, 200);
    assert.equal(found.data.total, 1);
    assert.equal(found.data.users[0]?.uid, uidHolder.uid);

    const invalidProfile = await apiJson<{ error: string }>(`/api/admin/users/${uidHolder.uid}/role`, {
      method: 'PATCH', token: adminToken, body: { displayName: '   ' },
    });
    assert.equal(invalidProfile.status, 400, 'blank student names must be rejected');

    const updated = await apiJson<{ user: { uid: string; displayName: string; phone: string } }>(
      `/api/admin/users/${uidHolder.uid}/role`,
      { method: 'PATCH', token: adminToken, body: { displayName: 'QA Student Updated', phone: '01812345678' } },
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.data.user.displayName, 'QA Student Updated');
    assert.equal(updated.data.user.phone, '01812345678');
    const persisted = await db.get<{ display_name: string; phone: string }>(
      'SELECT display_name, phone FROM users WHERE uid = ?', [uidHolder.uid],
    );
    assert.equal(persisted?.display_name, 'QA Student Updated');
    assert.equal(persisted?.phone, '01812345678');

    const application = await apiJson<{ id: string; status: string }>('/api/admin/admission-applications', {
      method: 'POST', token: adminToken,
      body: { applicantName: 'QA Admission Applicant', phone: '01711112222', email: `admission.${marker}@integration.test`, schoolName: 'QA School', className: '8', guardianName: 'QA Guardian' },
    });
    assert.equal(application.status, 201);
    assert.equal(application.data.status, 'pending');
    applicationId = application.data.id;

    const listed = await apiJson<{ applications: Array<{ id: string; applicantName: string; schoolName: string }> }>(
      `/api/admin/admission-applications?page=1&limit=10&search=${encodeURIComponent(marker)}`, { token: adminToken },
    );
    assert.equal(listed.status, 200);
    assert.ok(listed.data.applications.some((item) => item.id === applicationId && item.schoolName === 'QA School'));

    const edited = await apiJson<{ id: string; updatedAt: string }>(`/api/admin/admission-applications/${applicationId}`, {
      method: 'PUT', token: adminToken,
      body: { applicantName: 'QA Admission Edited', phone: '01733334444', email: `admission.${marker}@integration.test`, schoolName: 'Updated QA School', className: '9', guardianName: 'Updated Guardian', guardianPhone: '01755556666', guardianRelation: 'Parent', address: 'QA Address', quota: 'Merit', branchId: '', courseId: '' },
    });
    assert.equal(edited.status, 200);
    assert.ok(edited.data.updatedAt);
    const savedApplication = await db.get<{ applicant_name: string; phone: string; school_name: string; class_name: string; guardian_name: string; guardian_phone: string; address: string; quota: string }>(
      'SELECT applicant_name, phone, school_name, class_name, guardian_name, guardian_phone, address, quota FROM admission_applications WHERE id = ?',
      [applicationId],
    );
    assert.equal(savedApplication?.applicant_name, 'QA Admission Edited');
    assert.equal(savedApplication?.phone, '01733334444');
    assert.equal(savedApplication?.school_name, 'Updated QA School');
    assert.equal(savedApplication?.class_name, '9');
    assert.equal(savedApplication?.guardian_name, 'Updated Guardian');
    assert.equal(savedApplication?.guardian_phone, '01755556666');
    assert.equal(savedApplication?.address, 'QA Address');
    assert.equal(savedApplication?.quota, 'Merit');

    const invalidPhoto = await apiJson<{ error: string }>(`/api/admin/admission-applications/${applicationId}`, {
      method: 'PUT', token: adminToken,
      body: { applicantName: 'QA Admission Edited', phone: '01733334444', photoUrl: 'javascript:alert(1)' },
    });
    assert.equal(invalidPhoto.status, 400, 'unsafe student photo URLs must be rejected');

    const deleted = await apiJson<{ deleted: string }>(`/api/admin/admission-applications/${applicationId}`, {
      method: 'DELETE', token: adminToken,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.data.deleted, applicationId);
    applicationId = '';
    const missing = await apiJson<{ applications: Array<{ id: string }> }>(`/api/admin/admission-applications?page=1&limit=10&search=${encodeURIComponent(marker)}`, { token: adminToken });
    assert.equal(missing.status, 200);
    assert.equal(missing.data.applications.some((item) => item.id === deleted.data.deleted), false, 'deleted applications must disappear from subsequent searches');
  } finally {
    if (applicationId) await db.run('DELETE FROM admission_applications WHERE id = ?', [applicationId]);
    if (uidHolder.uid) await db.run('DELETE FROM users WHERE uid = ?', [uidHolder.uid]);
    await db.run('DELETE FROM users WHERE email = ?', [`other.${marker}@integration.test`]);
    await db.run('DELETE FROM users WHERE email = ?', [`no-pin.${marker}@integration.test`]);
  }
});
