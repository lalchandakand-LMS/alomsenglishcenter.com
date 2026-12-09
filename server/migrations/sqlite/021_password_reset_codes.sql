-- One-time, short-lived password recovery codes shared by website and mobile clients.
CREATE TABLE IF NOT EXISTS password_reset_codes (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_password_reset_codes_email ON password_reset_codes (email);
CREATE INDEX IF NOT EXISTS idx_password_reset_codes_user ON password_reset_codes (user_uid);
