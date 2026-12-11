CREATE TABLE IF NOT EXISTS attendance_dedup_keys (
  student_id VARCHAR(64) NOT NULL,
  course_key VARCHAR(96) NOT NULL,
  session_date VARCHAR(10) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  record_id VARCHAR(96) NOT NULL,
  PRIMARY KEY (student_id, course_key, session_date, mode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
