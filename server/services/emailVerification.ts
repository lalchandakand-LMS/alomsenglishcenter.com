import crypto from 'node:crypto';
import { ENV } from '../config/env.js';

type VerificationMailer = (email: string, code: string) => Promise<void>;
let testMailer: VerificationMailer | null = null;
let verificationFetch: typeof fetch | null = null;
let verificationTimeoutMs = 10_000;

export function setVerificationMailerForTests(mailer: VerificationMailer | null): void {
  testMailer = mailer;
}

/** Test seam for exercising provider timeouts without waiting for the production timeout. */
export function setVerificationHttpForTests(fetcher: typeof fetch | null, timeoutMs = 10_000): void {
  verificationFetch = fetcher;
  verificationTimeoutMs = timeoutMs;
}

/**
 * A keyed digest prevents a database-only compromise from enabling an offline
 * six-digit OTP brute-force. SESSION_SECRET is already required to be unique
 * and 256-bit in production; it is never stored alongside the OTP digest.
 */
export function hashVerificationCode(code: string): string {
  const otpKey = crypto.createHmac('sha256', ENV.sessionSecret).update('aec-email-verification-otp-v1').digest();
  return crypto.createHmac('sha256', otpKey).update(code, 'utf8').digest('hex');
}

export async function sendVerificationCode(email: string, code: string, expiryMinutes = 10): Promise<void> {
  if (testMailer) {
    await testMailer(email, code);
    return;
  }
  if ((!ENV.resendApiKey || !ENV.emailFrom) && !verificationFetch) {
    throw new Error('Email verification is not configured. Please contact the site administrator.');
  }
  const response = await (verificationFetch ?? fetch)('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      ...(ENV.resendApiKey ? { Authorization: `Bearer ${ENV.resendApiKey}` } : {}),
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(verificationTimeoutMs),
    body: JSON.stringify({
      from: ENV.emailFrom,
      to: [email],
      subject: 'Verify your Alom’s English Center account',
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033"><h2>Verify your email</h2><p>Use this one-time code to activate your Alom’s English Center account:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px;background:#f1f5f9;text-align:center">${code}</div><p>This code expires in ${expiryMinutes} minutes. If you did not request this, you can ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) {
    // Do not include provider response bodies: they may contain sensitive details.
    throw new Error(`Unable to send verification email (HTTP ${response.status}).`);
  }
}

export async function sendPasswordResetCode(email: string, code: string): Promise<void> {
  if (testMailer) {
    await testMailer(email, code);
    return;
  }
  if (!ENV.resendApiKey || !ENV.emailFrom) {
    throw new Error('Password recovery email is not configured.');
  }
  const response = await (verificationFetch ?? fetch)('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ENV.resendApiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(verificationTimeoutMs),
    body: JSON.stringify({
      from: ENV.emailFrom,
      to: [email],
      subject: 'Reset your Alom’s English Center password',
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033"><h2>Password recovery</h2><p>Use this one-time code to reset your Alom’s English Center password:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px;background:#fff7ed;text-align:center">${code}</div><p>This code expires in 10 minutes and can be used once. If you did not request this, ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) throw new Error(`Unable to send password recovery email (HTTP ${response.status}).`);
}


export async function sendPasswordResetCode(email: string, code: string): Promise<void> {
  if (testMailer) {
    await testMailer(email, code);
    return;
  }
  if (!ENV.resendApiKey || !ENV.emailFrom) {
    throw new Error('Password recovery email is not configured.');
  }
  const response = await (verificationFetch ?? fetch)('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ENV.resendApiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(verificationTimeoutMs),
    body: JSON.stringify({
      from: ENV.emailFrom,
      to: [email],
      subject: 'Reset your Alom’s English Center password',
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033"><h2>Password recovery</h2><p>Use this one-time code to reset your Alom’s English Center password:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px;background:#fff7ed;text-align:center">${code}</div><p>This code expires in 10 minutes and can be used once. If you did not request this, ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) throw new Error(`Unable to send password recovery email (HTTP ${response.status}).`);
}
