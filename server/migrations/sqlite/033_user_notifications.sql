-- Persist in-app reminders for students, guardians and teachers.
CREATE TABLE IF NOT EXISTS user_notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  related_id TEXT NOT NULL DEFAULT '',
  related_schedule TEXT NOT NULL DEFAULT '',
  reminder_type TEXT NOT NULL DEFAULT 'system',
  title_bn TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL DEFAULT '',
  message_bn TEXT NOT NULL DEFAULT '',
  message_en TEXT NOT NULL DEFAULT '',
  target_view TEXT NOT NULL DEFAULT '',
  dedupe_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
  ON user_notifications(user_id, read_at, created_at DESC);
