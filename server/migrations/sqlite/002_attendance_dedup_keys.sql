CREATE TABLE IF NOT EXISTS attendance_dedup_keys (
  student_id TEXT NOT NULL,
  course_key TEXT NOT NULL,
  session_date TEXT NOT NULL,
  mode TEXT NOT NULL,
  record_id TEXT NOT NULL,
  PRIMARY KEY (student_id, course_key, session_date, mode)
);
