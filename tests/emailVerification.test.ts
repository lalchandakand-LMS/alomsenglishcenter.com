import assert from 'node:assert/strict';
import test from 'node:test';
import { sendVerificationCode, setVerificationHttpForTests } from '../server/services/emailVerification.js';

test('Resend delivery aborts when the provider request exceeds its timeout', async () => {
  const fetcher: typeof fetch = async (_input, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) {
      reject(new Error('Expected an abort signal.'));
      return;
    }
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    // AbortSignal.timeout uses an unreferenced timer; keep this test alive until abort.
    const keepAlive = setTimeout(() => reject(new Error('Test guard timer expired.')), 250);
    signal.addEventListener('abort', () => {
      clearTimeout(keepAlive);
      reject(signal.reason);
    }, { once: true });
  });

  setVerificationHttpForTests(fetcher, 20);
  try {
    await assert.rejects(
      sendVerificationCode('timeout@example.com', '123456'),
      (error: unknown) => error instanceof Error && error.name === 'TimeoutError'
    );
  } finally {
    setVerificationHttpForTests(null);
  }
});


test('verification email reflects the configured OTP expiry', async () => {
  let requestBody = '';
  const fetcher: typeof fetch = async (_input, init) => {
    requestBody = String(init?.body || '');
    return new Response(null, { status: 200 });
  };
  setVerificationHttpForTests(fetcher);
  try {
    await sendVerificationCode('expiry@example.com', '654321', 7);
    const payload = JSON.parse(requestBody) as { html?: string };
    assert.match(payload.html || '', /expires in 7 minutes/);
  } finally {
    setVerificationHttpForTests(null);
  }
});
