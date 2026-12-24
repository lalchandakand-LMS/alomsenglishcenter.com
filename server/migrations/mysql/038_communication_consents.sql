-- Per-user, per-channel permission for future outbound campaigns.
CREATE TABLE IF NOT EXISTS communication_consents (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  user_uid VARCHAR(64) NOT NULL,
  channel VARCHAR(16) NOT NULL,
  consent_status VARCHAR(16) NOT NULL,
  consent_source VARCHAR(64) NOT NULL DEFAULT 'admin_recorded',
  evidence_note VARCHAR(500) NOT NULL DEFAULT '',
  updated_by VARCHAR(191) NOT NULL DEFAULT '',
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_communication_consents_user_channel (user_uid, channel),
  KEY idx_communication_consents_channel_status (channel, consent_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
