import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicProviderAddress, resolveSafeProviderEndpoint } from '../server/services/addonNetwork.js';

test('public address classifier accepts globally routable IPv4 and IPv6', () => {
  assert.equal(isPublicProviderAddress('8.8.8.8'), true);
  assert.equal(isPublicProviderAddress('1.1.1.1'), true);
  assert.equal(isPublicProviderAddress('2606:4700:4700::1111'), true);
});

test('public address classifier rejects private, reserved, and special-use ranges', () => {
  for (const address of [
    '0.0.0.1', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254',
    '172.16.0.1', '192.0.2.1', '192.168.1.1', '198.18.0.1',
    '198.51.100.1', '203.0.113.1', '224.0.0.1', '240.0.0.1',
    '::', '::1', 'fc00::1', 'fe80::1', 'ff02::1', '2001:db8::1',
    '2002::1', '3fff::1', '::ffff:127.0.0.1',
  ]) assert.equal(isPublicProviderAddress(address), false, address);
});

test('DNS validation rejects a hostname when any answer is non-public', async () => {
  await assert.rejects(
    resolveSafeProviderEndpoint('https://provider.example', async () => [
      { address: '8.8.8.8', family: 4 },
      { address: '169.254.169.254', family: 4 },
    ]),
    /private, reserved, or non-public/,
  );
});

test('DNS validation returns all validated public A and AAAA answers', async () => {
  const result = await resolveSafeProviderEndpoint('https://provider.example', async () => [
    { address: '8.8.8.8', family: 4 },
    { address: '2606:4700:4700::1111', family: 6 },
  ]);
  assert.equal(result.url.hostname, 'provider.example');
  assert.deepEqual(result.addresses, [
    { address: '8.8.8.8', family: 4 },
    { address: '2606:4700:4700::1111', family: 6 },
  ]);
});

test('DNS validation rejects empty answers and private literal IPs', async () => {
  await assert.rejects(resolveSafeProviderEndpoint('https://provider.example', async () => []), /did not resolve/);
  await assert.rejects(resolveSafeProviderEndpoint('https://127.0.0.1'), /Private, loopback/);
});

test('DNS resolution is bounded by a timeout', async () => {
  await assert.rejects(
    resolveSafeProviderEndpoint('https://slow-provider.example', () => new Promise(() => undefined), 5),
    /DNS lookup timed out/,
  );
});
