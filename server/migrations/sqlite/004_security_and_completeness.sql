-- 004_security_and_completeness.sql (SQLite)
CREATE TABLE IF NOT EXISTS live_class_bookings (
  id TEXT PRIMARY KEY,
  live_class_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  booked_at TEXT NOT NULL,
  UNIQUE(live_class_id, user_id)
);
