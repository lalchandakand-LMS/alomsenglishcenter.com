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


test('bulk attendance serializes individually confirmation-gated writes', () => {
  const saveStart = operations.indexOf('const saveBulkAttendance = async () => {');
  const saveEnd = operations.indexOf('const [courseOptionSearch', saveStart);
  assert.ok(saveStart >= 0 && saveEnd > saveStart, 'bulk attendance save handler must remain discoverable');
  const saveHandler = operations.slice(saveStart, saveEnd);

  assert.match(saveHandler, /for \(const student of selected\)/,
    'each attendance write must await completion before the next confirmation-gated write');
  assert.match(saveHandler, /await adminApi\.recordAttendance\(/,
    'each selected attendance record must use the Admin API confirmation gate');
  assert.doesNotMatch(saveHandler, /Promise\.allSettled|Promise\.all\(/,
    'parallel attendance writes race the single pending Admin confirmation dialog');
  assert.match(dashboard, /'recordAttendance'/,
    'recordAttendance must remain protected by explicit Admin confirmation');
});
