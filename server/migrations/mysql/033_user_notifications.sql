-- Persist in-app reminders for students, guardians and teachers.
CREATE TABLE IF NOT EXISTS user_notifications (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  related_id VARCHAR(191) NOT NULL DEFAULT '',
  related_schedule VARCHAR(40) NOT NULL DEFAULT '',
  reminder_type VARCHAR(24) NOT NULL DEFAULT 'system',
  title_bn VARCHAR(191) NOT NULL DEFAULT '',
  title_en VARCHAR(191) NOT NULL DEFAULT '',
  message_bn TEXT NOT NULL,
  message_en TEXT NOT NULL,
  target_view VARCHAR(64) NOT NULL DEFAULT '',
  dedupe_key VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  read_at VARCHAR(40) NULL,
  UNIQUE KEY uq_user_notifications_dedupe (dedupe_key),
  KEY idx_user_notifications_user_unread (user_id, read_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
