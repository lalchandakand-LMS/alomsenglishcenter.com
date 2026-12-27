-- Immutable per-change history for student communication permissions.
CREATE TABLE IF NOT EXISTS communication_consent_audit (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  user_uid VARCHAR(64) NOT NULL,
  channel VARCHAR(16) NOT NULL,
  previous_status VARCHAR(16) NULL,
  consent_status VARCHAR(16) NOT NULL,
  consent_source VARCHAR(64) NOT NULL,
  evidence_note VARCHAR(500) NOT NULL DEFAULT '',
  actor_email VARCHAR(191) NOT NULL DEFAULT '',
  actor_role VARCHAR(32) NOT NULL DEFAULT '',
  changed_at VARCHAR(40) NOT NULL,
  KEY idx_consent_audit_user_channel_time (user_uid, channel, changed_at),
  KEY idx_consent_audit_changed_at (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
