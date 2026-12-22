CREATE TABLE IF NOT EXISTS communication_campaigns (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  channel VARCHAR(16) NOT NULL,
  audience_type VARCHAR(24) NOT NULL,
  audience_filter VARCHAR(191) NOT NULL DEFAULT '',
  subject VARCHAR(191) NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  html_body MEDIUMTEXT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'draft',
  scheduled_at VARCHAR(40) NOT NULL DEFAULT '',
  created_by VARCHAR(191) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_communication_campaigns_status_date (status, created_at),
  KEY idx_communication_campaigns_channel (channel, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS communication_deliveries (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  campaign_id VARCHAR(96) NOT NULL,
  recipient VARCHAR(254) NOT NULL,
  channel VARCHAR(16) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  provider_message_id VARCHAR(191) NOT NULL DEFAULT '',
  error_message TEXT NOT NULL,
  attempted_at VARCHAR(40) NOT NULL DEFAULT '',
  delivered_at VARCHAR(40) NOT NULL DEFAULT '',
  created_at VARCHAR(40) NOT NULL,
  KEY idx_communication_deliveries_campaign (campaign_id, status),
  KEY idx_communication_deliveries_recipient (recipient)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;