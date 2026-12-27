-- Immutable per-change history for student communication permissions.
CREATE TABLE IF NOT EXISTS communication_consent_audit (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email')),
  previous_status TEXT CHECK (previous_status IS NULL OR previous_status IN ('granted', 'revoked')),
  consent_status TEXT NOT NULL CHECK (consent_status IN ('granted', 'revoked')),
  consent_source TEXT NOT NULL,
  evidence_note TEXT NOT NULL DEFAULT '',
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_consent_audit_user_channel_time
  ON communication_consent_audit (user_uid, channel, changed_at);
CREATE INDEX IF NOT EXISTS idx_consent_audit_changed_at
  ON communication_consent_audit (changed_at);
