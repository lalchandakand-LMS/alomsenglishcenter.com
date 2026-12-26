/** Consent grants must retain an auditable explanation of the student's permission. */
export function hasConsentEvidence(status: unknown, evidenceNote: string): boolean {
  if (status === 'revoked') return true;
  return status === 'granted' && evidenceNote.trim().length > 0;
}


/** Build a self-service consent update only after an explicit student confirmation. */
export function buildStudentConsentUpdate(
  channel: unknown,
  status: unknown,
  confirmed: unknown,
): { channel: 'sms' | 'email'; consentStatus: 'granted' | 'revoked'; consentSource: 'student_portal'; evidenceNote: string } | null {
  if ((channel !== 'sms' && channel !== 'email') ||
      (status !== 'granted' && status !== 'revoked') ||
      confirmed !== true) return null;
  return {
    channel,
    consentStatus: status,
    consentSource: 'student_portal',
    evidenceNote: status === 'granted'
      ? 'Student explicitly opted in through Student Panel.'
      : 'Student withdrew consent through Student Panel.',
  };
}
