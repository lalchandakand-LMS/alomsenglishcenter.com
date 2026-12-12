import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppControlMiddleware, evaluateAppControlRequest, isNativeAppRequest } from '../server/middleware/appControls.js';

test('registration switch blocks new account creation', () => {
  const result = evaluateAppControlRequest('/auth/register', undefined, { studentRegistrationEnabled: false });
  assert.equal(result.allowed, false);
  assert.equal(result.feature, 'registration');
  assert.equal(result.status, 503);
});

test('maintenance mode blocks authenticated students but allows bootstrap notice', () => {
  const controls = { maintenanceMode: true, maintenanceMessageEn: 'Maintenance window' };
  assert.equal(evaluateAppControlRequest('/student/overview', 'student', controls).allowed, false);
  assert.equal(evaluateAppControlRequest('/bootstrap', 'student', controls).allowed, true);
  assert.equal(evaluateAppControlRequest('/auth/login', undefined, controls).allowed, true);
});

test('maintenance mode blocks public app APIs while preserving sign-in and bootstrap', () => {
  const controls = { maintenanceMode: true, maintenanceMessageEn: 'Website maintenance' };
  assert.equal(evaluateAppControlRequest('/courses', undefined, controls).allowed, false);
  assert.equal(evaluateAppControlRequest('/auth/register', undefined, controls).allowed, false);
  assert.equal(evaluateAppControlRequest('/bootstrap', undefined, controls).allowed, true);
  assert.equal(evaluateAppControlRequest('/auth/login', undefined, controls).allowed, true);
  assert.equal(evaluateAppControlRequest('/auth/session', undefined, controls).allowed, true);
});

test('admin bypasses all app-level feature switches', () => {
  const controls = {
    appEnabled: false,
    maintenanceMode: true,
    studentRegistrationEnabled: false,
    courseCatalogEnabled: false,
    liveClassesEnabled: false,
    paymentsEnabled: false,
    teacherPortalEnabled: false,
  };
  for (const path of ['/auth/register', '/checkout/submit', '/live-classroom/room', '/teacher/overview']) {
    assert.equal(evaluateAppControlRequest(path, 'admin', controls).allowed, true, path);
  }
});

test('catalog and checkout switches are enforced server-side', () => {
  assert.equal(evaluateAppControlRequest('/courses/course-1/lessons', 'student', { courseCatalogEnabled: false }).feature, 'courseCatalog');
  assert.equal(evaluateAppControlRequest('/checkout/quote', 'student', { courseCatalogEnabled: false }).allowed, false);
  assert.equal(evaluateAppControlRequest('/checkout/submit', 'student', { paymentsEnabled: false }).feature, 'payments');
});

test('live classes and teacher portal switches are role-aware', () => {
  assert.equal(evaluateAppControlRequest('/live-classroom/room/enter', 'student', { liveClassesEnabled: false }).feature, 'liveClasses');
  assert.equal(evaluateAppControlRequest('/teacher/overview', 'teacher', { teacherPortalEnabled: false }).feature, 'teacherPortal');
  assert.equal(evaluateAppControlRequest('/teacher/overview', 'student', { teacherPortalEnabled: false }).allowed, true);
});

test('app runtime switches are isolated from shared website API traffic', () => {
  assert.equal(isNativeAppRequest(undefined), false);
  assert.equal(isNativeAppRequest('web'), false);
  assert.equal(isNativeAppRequest('mobile'), true);
  assert.equal(isNativeAppRequest(' MOBILE '), true);
});


test('website API requests ignore native-only feature switches', async () => {
  let nextCalled = false;
  const middleware = createAppControlMiddleware({
    get: async () => ({
      setting_json: JSON.stringify({ appSettings: { appEnabled: false, maintenanceMode: false, studentRegistrationEnabled: false } }),
    }),
  } as never);
  const req = { path: '/student/overview', get: () => undefined, user: { role: 'student' } };
  const res = {
    headers: {} as Record<string, string>,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };

  await middleware(req as never, res as never, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test('website API requests enforce shared maintenance mode', async () => {
  let nextCalled = false;
  const middleware = createAppControlMiddleware({
    get: async () => ({
      setting_json: JSON.stringify({ appSettings: { maintenanceMode: true, maintenanceMessageEn: 'Website maintenance' } }),
    }),
  } as never);
  const req = { path: '/student/overview', get: () => undefined, user: { role: 'student' } };
  const res = {
    headers: {} as Record<string, string>,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };

  await middleware(req as never, res as never, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: 'Website maintenance', feature: 'maintenance' });
});

test('native student API requests enforce saved maintenance settings', async () => {
  let nextCalled = false;
  const middleware = createAppControlMiddleware({
    get: async () => ({
      setting_json: JSON.stringify({
        appSettings: { maintenanceMode: true, maintenanceMessageEn: 'AEC maintenance window' },
      }),
    }),
  } as never);
  const req = { path: '/student/overview', get: (name: string) => name.toLowerCase() === 'x-aec-client' ? 'mobile' : undefined, user: { role: 'student' } };
  const res = {
    headers: {} as Record<string, string>,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };

  await middleware(req as never, res as never, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, {
    error: 'AEC maintenance window',
    feature: 'maintenance',
  });
});

test('native Admin API requests bypass student app restrictions', async () => {
  let dbReads = 0;
  let nextCalled = false;
  const middleware = createAppControlMiddleware({
    get: async () => { dbReads += 1; return undefined; },
  } as never);
  const req = { path: '/student/overview', get: (name: string) => name.toLowerCase() === 'x-aec-client' ? 'mobile' : undefined, user: { role: 'admin' } };
  const res = {
    headers: {} as Record<string, string>,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };

  await middleware(req as never, res as never, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(dbReads, 0);
});
