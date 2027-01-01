import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dashboard = readFileSync(new URL('../src/components/AdminDashboardView.tsx', import.meta.url), 'utf8');
const operations = readFileSync(new URL('../src/components/AdminOperationsPanels.tsx', import.meta.url), 'utf8');
const tabTypes = readFileSync(new URL('../src/types/adminDashboard.ts', import.meta.url), 'utf8');

test('Admin operations panel is mounted from its dedicated module with shared tab types', () => {
  assert.match(dashboard, /import \{ AdminOperationsPanels \} from '\.\/AdminOperationsPanels'/);
  assert.match(dashboard, /<AdminOperationsPanels\b/);
  assert.match(operations, /export function AdminOperationsPanels\(/);
  assert.match(operations, /type AdminTrialBooking =/);
  assert.match(operations, /function isSafeAdmissionPhotoUrl\(/);
  assert.match(tabTypes, /export type AdminTab =/);
  assert.match(dashboard, /teachingOverviewStatus=\{teachingOverviewStatus\}/);
  assert.match(operations, /teachingOverviewStatus: \{ loading: boolean; error: string \}/);
});


test('every visible Admin navigation item has a shared tab type and reaches a rendered workspace', () => {
  const navStart = dashboard.indexOf('const navGroups: PortalNavGroup[] = [');
  const navEnd = dashboard.indexOf('const handleSaveSettings =', navStart);
  assert.ok(navStart >= 0 && navEnd > navStart, 'Admin navigation definition must remain discoverable');
  const navSource = dashboard.slice(navStart, navEnd);
  const navIds = [...navSource.matchAll(/\{ id: '([^']+)'/g)].map((match) => match[1]);
  const typedIds = [...tabTypes.matchAll(/^\s*\|\s*'([^']+)'/gm)].map((match) => match[1]);

  assert.ok(navIds.length >= 40, 'Admin navigation should retain its complete workspace catalogue');
  assert.equal(new Set(navIds).size, navIds.length, 'visible Admin tab IDs must be unique');
  for (const id of navIds) {
    assert.ok(typedIds.includes(id), `visible Admin tab "${id}" must be represented by AdminTab`);
  }
  assert.match(dashboard, /onSelectTab=\{\(id\) => setActiveTab\(id as AdminTab\)\}/);
  assert.match(dashboard, /tab=\{activeTab\}/);
  assert.match(dashboard, /activeTab === 'communications'[\s\S]*?<AdminOperationsPanels/);
});

test('destructive Admin operations require the shared confirmation gate or an explicit typed audit-log confirmation', () => {
  const confirmationBlock = dashboard.match(/const confirmedMethods = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(confirmationBlock, 'Admin write confirmation allowlist must exist');
  const confirmed = new Set([...confirmationBlock[1].matchAll(/'([A-Za-z0-9]+)'/g)].map((match) => match[1]));
  for (const method of ['deleteAdminCourse', 'deleteBranchManager', 'deleteGuardianReport', 'deleteAdmissionApplication', 'deleteCourseBatch', 'deleteLiveClass', 'deleteCoupon']) {
    assert.ok(confirmed.has(method), `${method} must use the shared confirmation gate`);
  }

  const clearAction = operations.indexOf('adminApi.clearAdminActivityLogs(\'CLEAR\')');
  const typedPrompt = operations.lastIndexOf("confirmation !== 'CLEAR'", clearAction);
  assert.ok(clearAction >= 0 && typedPrompt >= 0 && typedPrompt < clearAction,
    'clearing audit history must require the explicit CLEAR phrase before calling the API');
  assert.match(operations, /A security record of this action will be retained/);
});

 
test('bulk attendance stops after Admin cancels confirmation and preserves unsaved selections', () => {
  const start = operations.indexOf('const saveBulkAttendance = async () =>');
  const end = operations.indexOf('const [courseOptionSearch', start);
  assert.ok(start >= 0 && end > start, 'bulk attendance save handler must exist');
  const handler = operations.slice(start, end);
  assert.match(handler, /for \(const student of selected\)/);
  assert.match(handler, /await adminApi\.recordAttendance\(/);
  assert.match(handler, /error\.message === 'Action cancelled by administrator\.'/);
  assert.match(handler, /cancelled = true;\s*break;/);
  assert.match(handler, /Remaining records were cancelled by the administrator\./);
  assert.match(handler, /failed\.length === 0 && !cancelled\) setBulkAttendanceStatuses\(\{\}\)/);
});
