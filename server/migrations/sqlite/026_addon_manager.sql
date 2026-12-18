-- Optional addon lifecycle state; no LMS business records are owned by addons.
CREATE TABLE IF NOT EXISTS addon_registry (
  addon_id TEXT PRIMARY KEY,
  lifecycle_state TEXT NOT NULL DEFAULT 'installed'
    CHECK (lifecycle_state IN ('installed', 'configured', 'tested', 'enabled', 'disabled', 'degraded')),
  last_test_status TEXT NOT NULL DEFAULT 'never'
    CHECK (last_test_status IN ('never', 'passed', 'failed')),
  last_test_at TEXT,
  last_error_summary TEXT NOT NULL DEFAULT '',
  installed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS addon_provider_configs (
  addon_id TEXT PRIMARY KEY REFERENCES addon_registry(addon_id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  endpoint_origin TEXT NOT NULL,
  encrypted_credentials_json TEXT NOT NULL,
  credential_version TEXT NOT NULL,
  configured_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS addon_audit_events (
  id TEXT PRIMARY KEY,
  addon_id TEXT NOT NULL,
  actor_uid TEXT NOT NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL,
  safe_details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_addon_audit_events_addon_created
  ON addon_audit_events(addon_id, created_at);

-- Live Class is the first optional addon; provider connection remains off until Admin configures it.
INSERT OR IGNORE INTO addon_registry (addon_id, lifecycle_state, last_test_status, last_test_at, last_error_summary, installed_at, updated_at, updated_by)
VALUES ('aec.live-class', 'installed', 'never', NULL, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'system');
