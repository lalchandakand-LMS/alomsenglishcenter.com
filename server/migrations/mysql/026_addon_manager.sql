-- Optional addon lifecycle state; no LMS business records are owned by addons.
CREATE TABLE IF NOT EXISTS addon_registry (
  addon_id VARCHAR(96) NOT NULL PRIMARY KEY,
  lifecycle_state VARCHAR(24) NOT NULL DEFAULT 'installed',
  last_test_status VARCHAR(16) NOT NULL DEFAULT 'never',
  last_test_at VARCHAR(64) DEFAULT NULL,
  last_error_summary VARCHAR(500) NOT NULL DEFAULT '',
  installed_at VARCHAR(64) NOT NULL,
  updated_at VARCHAR(64) NOT NULL,
  updated_by VARCHAR(64) NOT NULL,
  KEY idx_addon_registry_state (lifecycle_state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS addon_provider_configs (
  addon_id VARCHAR(96) NOT NULL PRIMARY KEY,
  provider_id VARCHAR(96) NOT NULL,
  endpoint_origin VARCHAR(255) NOT NULL,
  encrypted_credentials_json TEXT NOT NULL,
  credential_version VARCHAR(16) NOT NULL,
  configured_at VARCHAR(64) NOT NULL,
  updated_at VARCHAR(64) NOT NULL,
  CONSTRAINT fk_addon_provider_configs_registry
    FOREIGN KEY (addon_id) REFERENCES addon_registry(addon_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS addon_audit_events (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  addon_id VARCHAR(96) NOT NULL,
  actor_uid VARCHAR(64) NOT NULL,
  action VARCHAR(48) NOT NULL,
  outcome VARCHAR(16) NOT NULL,
  safe_details_json TEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  KEY idx_addon_audit_events_addon_created (addon_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Live Class is the first optional addon; provider connection remains off until Admin configures it.
INSERT IGNORE INTO addon_registry (addon_id, lifecycle_state, last_test_status, last_test_at, last_error_summary, installed_at, updated_at, updated_by)
VALUES ('aec.live-class', 'installed', 'never', NULL, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'system');
