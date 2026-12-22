CREATE TABLE IF NOT EXISTS communication_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email', 'both')),
  audience_type TEXT NOT NULL CHECK (audience_type IN ('all_students', 'course', 'batch', 'branch', 'selected')),
  audience_filter TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  html_body TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'sending', 'completed', 'failed', 'cancelled')),
  scheduled_at TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_communication_campaigns_status_date ON communication_campaigns (status, created_at);
CREATE INDEX IF NOT EXISTS idx_communication_campaigns_channel ON communication_campaigns (channel, created_at);
CREATE TABLE IF NOT EXISTS communication_deliveries (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  recipient TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email')),
  status TEXT NOT NULL DEFAULT 'queued',
  provider_message_id TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  attempted_at TEXT NOT NULL DEFAULT '',
  delivered_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (campaign_id) REFERENCES communication_campaigns(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_communication_deliveries_campaign ON communication_deliveries (campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_communication_deliveries_recipient ON communication_deliveries (recipient);