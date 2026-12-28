export type CommunicationChannel = 'sms' | 'email' | 'both';

export interface RecipientCandidate {
  uid: string;
  active: boolean | number;
  phone?: string | null;
  email?: string | null;
  smsStatus?: string | null;
  smsEvidence?: string | null;
  emailStatus?: string | null;
  emailEvidence?: string | null;
}

export interface EligibleRecipient {
  uid: string;
  channel: 'sms' | 'email';
  address: string;
}

export interface ExcludedRecipient {
  uid: string;
  channel: 'sms' | 'email';
  reason: 'inactive_student' | 'missing_contact' | 'consent_not_granted' | 'consent_evidence_missing' | 'duplicate_contact';
}

function normalizePhone(value: string): string {
  const digits = value.replace(/[\\s()-]/g, '');
  if (/^01[3-9]\\d{8}$/.test(digits)) return '+88' + digits;
  if (/^8801[3-9]\\d{8}$/.test(digits)) return '+' + digits;
  if (/^\\+8801[3-9]\\d{8}$/.test(digits)) return digits;
  return '';
}

function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase();
  return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) ? email : '';
}

/** Fail-closed recipient filtering. Missing consent is never treated as opt-in. */
export function buildRecipientEligibility(
  candidates: RecipientCandidate[],
  campaignChannel: CommunicationChannel,
): { eligible: EligibleRecipient[]; excluded: ExcludedRecipient[]; counts: { eligible: number; excluded: number } } {
  const channels: Array<'sms' | 'email'> = campaignChannel === 'both' ? ['sms', 'email'] : [campaignChannel];
  const eligible: EligibleRecipient[] = [];
  const excluded: ExcludedRecipient[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    for (const channel of channels) {
      const status = channel === 'sms' ? candidate.smsStatus : candidate.emailStatus;
      const evidence = channel === 'sms' ? candidate.smsEvidence : candidate.emailEvidence;
      const address = channel === 'sms'
        ? normalizePhone(candidate.phone || '')
        : normalizeEmail(candidate.email || '');
      let reason: ExcludedRecipient['reason'] | null = null;

      if (!(candidate.active === true || candidate.active === 1)) reason = 'inactive_student';
      else if (!address) reason = 'missing_contact';
      else if (status !== 'granted') reason = 'consent_not_granted';
      else if (!evidence?.trim()) reason = 'consent_evidence_missing';
      else if (seen.has(channel + ':' + address)) reason = 'duplicate_contact';

      if (reason) {
        excluded.push({ uid: candidate.uid, channel, reason });
        continue;
      }
      seen.add(channel + ':' + address);
      eligible.push({ uid: candidate.uid, channel, address });
    }
  }

  return { eligible, excluded, counts: { eligible: eligible.length, excluded: excluded.length } };
}
