import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { validateProviderEndpoint } from './addonCredentials.js';

export interface ResolvedProviderAddress {
  address: string;
  family: 4 | 6;
}

type LookupAll = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

function ipv4ToNumber(address: string): number {
  return address.split('.').reduce((value, part) => ((value << 8) | Number(part)) >>> 0, 0);
}

function ipv4InCidr(address: string, network: string, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipv4ToNumber(address) & mask) === (ipv4ToNumber(network) & mask);
}

const NON_PUBLIC_IPV4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
];

function isPublicIpv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  return !NON_PUBLIC_IPV4.some(([network, prefix]) => ipv4InCidr(address, network, prefix));
}

function ipv6Hextets(address: string): number[] {
  const normalized = address.toLowerCase().split('%')[0];
  const halves = normalized.split('::');
  if (halves.length > 2) return [];
  const parseHalf = (part: string) => part ? part.split(':').map((word) => parseInt(word || '0', 16)) : [];
  const left = parseHalf(halves[0]);
  const right = parseHalf(halves[1] || '');
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return [];
  return [...left, ...Array(missing).fill(0), ...right];
}

function isPublicIpv6(address: string): boolean {
  if (isIP(address) !== 6) return false;
  const normalized = address.toLowerCase().split('%')[0];
  // IPv4-mapped IPv6 must be judged using its embedded IPv4 address.
  const mapped = normalized.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return isPublicIpv4(mapped[1]);
  const words = ipv6Hextets(normalized);
  if (words.length !== 8) return false;
  const first = words[0];
  // Only global-unicast 2000::/3 is accepted. This excludes unspecified,
  // loopback, ULA, link-local, multicast, and other special-use ranges.
  if (first < 0x2000 || first > 0x3fff) return false;
  // Explicitly block documentation, benchmarking, 6to4, and special-purpose ranges.
  if (first === 0x2001 && (words[1] <= 0x01ff || words[1] === 0x0db8)) return false;
  if (first === 0x2002 || first === 0x3fff) return false;
  return true;
}

export function isPublicProviderAddress(address: string): boolean {
  const family = isIP(address);
  return family === 4 ? isPublicIpv4(address) : family === 6 ? isPublicIpv6(address) : false;
}

/**
 * Resolve and validate every A/AAAA answer before connecting. Callers must pin
 * the actual socket lookup to this returned address set and must repeat this
 * validation for every redirect; validating the URL alone is not sufficient.
 */
export async function resolveSafeProviderEndpoint(
  value: string,
  lookupAll: LookupAll = async (hostname) => dnsLookup(hostname, { all: true, verbatim: true }),
  timeoutMs = 5_000,
): Promise<{ url: URL; addresses: ResolvedProviderAddress[] }> {
  const url = validateProviderEndpoint(value);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const literalFamily = isIP(hostname);
  let records: Array<{ address: string; family: number }>;
  if (literalFamily) {
    records = [{ address: hostname, family: literalFamily }];
  } else {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      records = await Promise.race([
        lookupAll(hostname),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Provider DNS lookup timed out.')), timeoutMs);
        }),
      ]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
  if (!records.length) throw new Error('Provider hostname did not resolve to a public address.');
  const addresses: ResolvedProviderAddress[] = [];
  for (const record of records) {
    if ((record.family !== 4 && record.family !== 6) || !isPublicProviderAddress(record.address)) {
      throw new Error('Provider hostname resolves to a private, reserved, or non-public network address.');
    }
    addresses.push({ address: record.address, family: record.family as 4 | 6 });
  }
  return { url, addresses };
}
