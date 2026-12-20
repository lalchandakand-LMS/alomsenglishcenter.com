-- Idempotent delivery ledger for scheduled live-class email reminders.
CREATE TABLE IF NOT EXISTS live_class_reminder_deliveries (
  id TEXT PRIMARY KEY,
  live_class_id TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  recipient_name TEXT NOT NULL DEFAULT '',
  reminder_minutes INTEGER NOT NULL CHECK (reminder_minutes IN (10, 30)),
  scheduled_iso TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until TEXT DEFAULT NULL,
  last_error TEXT NOT NULL DEFAULT '',
  sent_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (live_class_id, recipient_email, reminder_minutes, scheduled_iso)
);
CREATE INDEX IF NOT EXISTS idx_live_class_reminder_claim
  ON live_class_reminder_deliveries(status, lease_until);
CREATE INDEX IF NOT EXISTS idx_live_class_reminder_class
  ON live_class_reminder_deliveries(live_class_id, scheduled_iso);
