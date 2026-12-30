import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRecipientEligibility, type RecipientCandidate } from '../server/services/recipientEligibility.js';

const candidate = (overrides: Partial<RecipientCandidate> = {}): RecipientCandidate => ({
  uid: 'student-1',
  active: 1,
  phone: '01712345678',
  email: 'student@example.com',
  smsStatus: 'granted',
  smsEvidence: 'Admission form opt-in',
  emailStatus: 'granted',
  emailEvidence: 'Student portal opt-in',
  ...overrides,
});

test('only active students with documented channel consent are eligible', () => {
  const result = buildRecipientEligibility([
    candidate(),
    candidate({ uid: 'student-2', active: 0 }),
    candidate({ uid: 'student-3', phone: '01812345678', email: 'student3@example.com', smsStatus: null }),
    candidate({ uid: 'student-4', phone: '01912345678', email: 'student4@example.com', emailEvidence: '   ' }),
  ], 'both');
  assert.equal(result.eligible.length, 2);
  assert.deepEqual(result.excluded.map((item) => item.reason), [
    'inactive_student', 'inactive_student', 'consent_not_granted', 'consent_evidence_missing',
  ]);
});

test('SMS and email eligibility are evaluated independently', () => {
  const result = buildRecipientEligibility([
    candidate({ smsStatus: 'revoked' }),
  ], 'both');
  assert.deepEqual(result.eligible.map((item) => item.channel), ['email']);
  assert.deepEqual(result.excluded.map((item) => item.reason), ['consent_not_granted']);
});

test('missing consent evidence and invalid contact details fail closed', () => {
  const result = buildRecipientEligibility([
    candidate({ smsEvidence: '', emailStatus: 'revoked' }),
    candidate({ uid: 'student-2', email: 'not-an-email', phone: '123' }),
  ], 'both');
  assert.deepEqual(result.eligible, []);
  assert.deepEqual(result.excluded.map((item) => item.reason), [
    'consent_evidence_missing', 'consent_not_granted', 'missing_contact', 'missing_contact',
  ]);
});

test('duplicate normalized contacts are included only once per channel', () => {
  const result = buildRecipientEligibility([
    candidate(),
    candidate({ uid: 'student-2', phone: '+8801712345678', email: 'STUDENT@example.com' }),
  ], 'both');
  assert.equal(result.eligible.length, 2);
  assert.deepEqual(result.excluded.map((item) => item.reason), ['duplicate_contact', 'duplicate_contact']);
  assert.deepEqual(result.counts, { eligible: 2, excluded: 2 });
});

test('Bangladesh mobile numbers normalize to E.164 form', () => {
  const result = buildRecipientEligibility([candidate()], 'sms');
  assert.equal(result.eligible[0]?.address, '+8801712345678');
});
