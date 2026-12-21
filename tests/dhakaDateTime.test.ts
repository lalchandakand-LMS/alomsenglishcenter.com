import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDhakaDateTimeLocal, parseDhakaDateTimeLocal } from '../src/utils/dhakaDate';

test('formats timestamps as Bangladesh-local datetime input values', () => {
  assert.equal(formatDhakaDateTimeLocal('2026-12-20T18:00:00.000Z'), '2026-12-21T00:00');
});

test('parses datetime-local values as Bangladesh time regardless of device timezone', () => {
  assert.equal(parseDhakaDateTimeLocal('2026-12-21T00:00').toISOString(), '2026-12-20T18:00:00.000Z');
});

test('invalid Bangladesh datetime-local values return an invalid date', () => {
  assert.equal(Number.isNaN(parseDhakaDateTimeLocal('not-a-date').getTime()), true);
  assert.equal(Number.isNaN(parseDhakaDateTimeLocal('2026-02-31T12:00').getTime()), true);
  assert.equal(formatDhakaDateTimeLocal('not-a-date'), '');
});
