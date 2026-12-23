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
