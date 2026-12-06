CREATE TABLE IF NOT EXISTS email_verification_codes (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_verification_codes_user
  ON email_verification_codes (user_uid, created_at);
CREATE INDEX IF NOT EXISTS idx_email_verification_codes_expiry
  ON email_verification_codes (expires_at);
