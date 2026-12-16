export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong';

export interface PasswordStrength {
  level: PasswordStrengthLevel;
  score: 1 | 2 | 3;
}

/** Accepts Bangladesh mobile numbers in local (01XXXXXXXXX) or +880/880 format. */
export function isValidBangladeshMobile(value: string): boolean {
  const normalized = value.trim().replace(/[\s()+-]/g, '');
  return /^(?:01[3-9]\d{8}|8801[3-9]\d{8})$/.test(normalized);
}

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 191 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Login accepts email or a valid Bangladesh mobile number. */
export function isValidLoginIdentifier(value: string): boolean {
  return isValidEmail(value) || isValidBangladeshMobile(value);
}

/** A small client-side hint only; the server remains authoritative for password policy. */
export function getPasswordStrength(password: string): PasswordStrength {
  if (password.length < 8) return { level: 'weak', score: 1 };
  const variety = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  if (password.length >= 10 && variety >= 3) return { level: 'strong', score: 3 };
  if (variety >= 2) return { level: 'medium', score: 2 };
  return { level: 'weak', score: 1 };
}
