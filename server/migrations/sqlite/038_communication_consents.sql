-- Per-user, per-channel permission for future outbound campaigns.
CREATE TABLE IF NOT EXISTS communication_consents (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email')),
  consent_status TEXT NOT NULL CHECK (consent_status IN ('granted', 'revoked')),
  consent_source TEXT NOT NULL DEFAULT 'admin_recorded',
  evidence_note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE (user_uid, channel)
);
CREATE INDEX IF NOT EXISTS idx_communication_consents_channel_status
  ON communication_consents (channel, consent_status);
