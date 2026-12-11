-- Atomic per-student classroom claim prevents concurrent joins to different live rooms.
CREATE TABLE IF NOT EXISTS live_classroom_student_locks (
  user_id VARCHAR(96) PRIMARY KEY,
  live_class_id VARCHAR(96) NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  KEY idx_live_classroom_student_locks_class (live_class_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
