/** Consent grants must retain an auditable explanation of the student's permission. */
export function hasConsentEvidence(status: unknown, evidenceNote: string): boolean {
  if (status === 'revoked') return true;
  return status === 'granted' && evidenceNote.trim().length > 0;
}
