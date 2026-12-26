import assert from 'node:assert/strict';
import test from 'node:test';
import { hasConsentEvidence } from '../server/services/communicationConsent.js';

test('granting SMS or email consent requires a non-empty evidence note', () => {
  assert.equal(hasConsentEvidence('granted', ''), false);
  assert.equal(hasConsentEvidence('granted', '   '), false);
  assert.equal(hasConsentEvidence('granted', 'Signed admission form'), true);
});

test('revoking consent never requires evidence and invalid states are rejected', () => {
  assert.equal(hasConsentEvidence('revoked', ''), true);
  assert.equal(hasConsentEvidence('pending', 'Some note'), false);
  assert.equal(hasConsentEvidence(undefined, 'Some note'), false);
});
