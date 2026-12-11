-- 004_security_and_completeness.sql (MySQL)
CREATE TABLE IF NOT EXISTS live_class_bookings (
  id VARCHAR(96) PRIMARY KEY,
  live_class_id VARCHAR(96) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  booked_at VARCHAR(64) NOT NULL,
  UNIQUE KEY uniq_live_booking (live_class_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
