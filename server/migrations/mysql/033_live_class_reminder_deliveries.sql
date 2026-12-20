-- Idempotent delivery ledger for scheduled live-class email reminders.
CREATE TABLE IF NOT EXISTS live_class_reminder_deliveries (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  live_class_id VARCHAR(96) NOT NULL,
  recipient_email VARCHAR(254) NOT NULL,
  recipient_name VARCHAR(191) NOT NULL DEFAULT '',
  reminder_minutes SMALLINT NOT NULL,
  scheduled_iso VARCHAR(40) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  lease_until VARCHAR(40) DEFAULT NULL,
  last_error VARCHAR(500) NOT NULL DEFAULT '',
  sent_at VARCHAR(40) DEFAULT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_live_class_reminder_delivery (live_class_id, recipient_email, reminder_minutes, scheduled_iso),
  KEY idx_live_class_reminder_claim (status, lease_until),
  KEY idx_live_class_reminder_class (live_class_id, scheduled_iso)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
