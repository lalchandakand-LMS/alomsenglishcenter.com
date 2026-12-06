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
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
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
