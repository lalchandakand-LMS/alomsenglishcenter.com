import assert from 'node:assert/strict';
import test from 'node:test';
import { getLiveKitReconnectDelay } from '../apps/mobile/src/liveKitReconnect.js';

test('Android LiveKit reconnect uses increasing delays before capping at 30 seconds', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map(getLiveKitReconnectDelay),
    [2_000, 5_000, 10_000, 20_000, 30_000, 30_000, 30_000],
  );
});

test('Android LiveKit reconnect delay handles invalid and negative attempt values safely', () => {
  assert.equal(getLiveKitReconnectDelay(-3), 2_000);
  assert.equal(getLiveKitReconnectDelay(Number.NaN), 2_000);
  assert.equal(getLiveKitReconnectDelay(Number.POSITIVE_INFINITY), 2_000);
  assert.equal(getLiveKitReconnectDelay(2.9), 10_000);
});
