import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('Admin addon routes are mounted behind the existing Admin role gate', async () => {
  const [admin, addons] = await Promise.all([
    readFile('server/routes/admin.ts', 'utf8'),
    readFile('server/routes/adminAddons.ts', 'utf8'),
  ]);
  assert.match(admin, /adminRouter\.use\(requireRole\('admin'\)\);[\s\S]*adminRouter\.use\(adminAddonsRouter\);/);
  for (const route of [
    "get('/addons'",
    "get('/addons/:addonId/audit'",
    "patch('/addons/:addonId/lifecycle'",
    "put('/addons/:addonId/provider-config'",
    "post('/addons/:addonId/test-connection'",
  ]) assert.ok(addons.includes(route), \`Missing extracted route: \${route}\`);
  assert.match(addons, /requireAdminPin/);
});

test('Admin PIN middleware is shared and still verifies the user-bound grant', async () => {
  const [admin, pin] = await Promise.all([
    readFile('server/routes/admin.ts', 'utf8'),
    readFile('server/middleware/adminPin.ts', 'utf8'),
  ]);
  assert.match(admin, /import \{ requireAdminPin \} from '\.\.\/middleware\/adminPin\.js';/);
  assert.match(pin, /verifyAdminPinGrant\(token, req\.user!\.uid\)/);
  assert.match(pin, /settings\.securitySettings\?\.requirePinAndOtp === false/);
  assert.match(pin, /res\.status\(403\)\.json/);
});
