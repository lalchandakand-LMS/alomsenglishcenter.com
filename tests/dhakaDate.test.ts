import assert from 'node:assert/strict';
import test from 'node:test';
import { getDhakaDateKey } from '../src/utils/dhakaDate';

test('uses Bangladesh calendar date regardless of the host timezone', () => {
  assert.equal(getDhakaDateKey(new Date('2026-12-20T17:59:59.000Z')), '2026-12-20');
  assert.equal(getDhakaDateKey(new Date('2026-12-20T18:00:00.000Z')), '2026-12-21');
});

test('handles a date supplied at a fixed instant', () => {
  assert.equal(getDhakaDateKey(new Date('2026-01-01T00:00:00.000Z')), '2026-01-01');
});
