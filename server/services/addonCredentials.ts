import crypto from 'node:crypto';
import { ENV } from '../config/env.js';

const CREDENTIAL_VERSION = 'v1';
const KEY_CONTEXT = 'aec:addon-provider-credentials:aes-256-gcm:v1';

/**
 * Purpose-separated key for addon credentials. Rotating SESSION_SECRET requires
 * decrypt/re-encrypt migration before the new secret is deployed.
 */
function getCredentialKey() {
  return crypto.createHash('sha256')
    .update(KEY_CONTEXT, 'utf8')
    .update('\0', 'utf8')
    .update(ENV.sessionSecret, 'utf8')
    .digest();
}

export interface EncryptedSecret {
  version: typeof CREDENTIAL_VERSION;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encryptProviderSecret(plaintext: string): EncryptedSecret {
  if (!plaintext || plaintext.length > 16_384) {
    throw new Error('Provider secret must contain between 1 and 16384 characters.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCredentialKey(), iv);
  cipher.setAAD(Buffer.from(KEY_CONTEXT, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    version: CREDENTIAL_VERSION,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

export function decryptProviderSecret(encrypted: EncryptedSecret): string {
  if (encrypted.version !== CREDENTIAL_VERSION) throw new Error('Unsupported encrypted credential version.');
  const iv = Buffer.from(encrypted.iv, 'base64');
  const tag = Buffer.from(encrypted.tag, 'base64');
  const ciphertext = Buffer.from(encrypted.ciphertext, 'base64');
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error('Encrypted provider credential is malformed.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', getCredentialKey(), iv);
  decipher.setAAD(Buffer.from(KEY_CONTEXT, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/** Accept only secure provider origins; callers must also resolve and reject private IPs before connecting. */
export function validateProviderEndpoint(value: string, protocols: string[] = ['https:', 'wss:']): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('Enter a valid provider URL.'); }
  if (!protocols.includes(url.protocol) || url.username || url.password
    || url.search || url.hash || url.pathname !== '/' && url.pathname !== '') {
    throw new Error('Provider URL must be a clean HTTPS or WSS origin without credentials, path, query, or fragment.');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || host === '::1' || host === '0.0.0.0' || host === '127.0.0.1'
    || /^10\./.test(host) || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || /^169\.254\./.test(host)) {
    throw new Error('Private, loopback, and link-local provider addresses are not allowed.');
  }
  return url;
}
