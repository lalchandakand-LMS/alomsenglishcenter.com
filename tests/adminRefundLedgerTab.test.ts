import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../src/components/AdminRefundLedgerTab.tsx', import.meta.url), 'utf8');
const apiClient = readFileSync(new URL('../src/lib/apiClient.ts', import.meta.url), 'utf8');

test('Admin refund ledger exposes server-backed search and pagination', () => {
  assert.match(component, /getAdminRefunds\(\{ page, limit: 25, status, search \}\)/);
  assert.match(component, /aria-label="Search refunds"/);
  assert.match(component, /setSearch\(searchInput\.trim\(\)\)/);
  assert.match(component, /Page \$\{page\} of \$\{totalPages\}/);
  assert.match(component, /disabled=\{busy \|\| page <= 1\}/);
  assert.match(component, /disabled=\{busy \|\| page >= totalPages\}/);
  assert.match(apiClient, /search: filters\.search \|\| ''/);
});

test('refund request payment picker searches and paginates all verified payments', () => {
  assert.match(component, /getAdminPayments\(\{ page: paymentPage, limit: 25, status: 'verified', search: paymentSearch \}\)/);
  assert.match(component, /aria-label=\"Search verified payments\"/);
  assert.match(component, /setPaymentSearch\(paymentSearchInput\.trim\(\)\)/);
  assert.match(component, /Payment page \$\{paymentPage\} of \$\{paymentTotalPages\}/);
  assert.match(component, /disabled=\{busy \|\| paymentPage <= 1\}/);
  assert.match(component, /disabled=\{busy \|\| paymentPage >= paymentTotalPages\}/);
  assert.match(component, /verifiedPayments\.some\(\(item\) => item\.id === current\)/);
});

test('refund ledger page counters are explicitly scoped to the current page', () => {
  assert.match(component, /Awaiting review · page/);
  assert.match(component, /Marked paid · page/);
});
