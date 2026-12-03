import crypto from 'node:crypto';
import { ENV } from '../config/env.js';

type VerificationMailer = (email: string, code: string) => Promise<void>;
let testMailer: VerificationMailer | null = null;

export function setVerificationMailerForTests(mailer: VerificationMailer | null): void {
  testMailer = mailer;
}

export function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export async function sendVerificationCode(email: string, code: string): Promise<void> {
  if (testMailer) {
    await testMailer(email, code);
    return;
  }
  if (!ENV.resendApiKey || !ENV.emailFrom) {
    throw new Error('Email verification is not configured. Please contact the site administrator.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ENV.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: ENV.emailFrom,
      to: [email],
      subject: 'Verify your Alom’s English Center account',
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033"><h2>Verify your email</h2><p>Use this one-time code to activate your Alom’s English Center account:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px;background:#f1f5f9;text-align:center">${code}</div><p>This code expires in 10 minutes. If you did not request this, you can ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Unable to send verification email (${response.status}). ${detail.slice(0, 240)}`);
  }
}
