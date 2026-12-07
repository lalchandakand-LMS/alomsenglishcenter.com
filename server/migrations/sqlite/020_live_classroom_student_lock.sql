-- Atomic per-student classroom claim prevents concurrent joins to different live rooms.
CREATE TABLE IF NOT EXISTS live_classroom_student_locks (
  user_id TEXT PRIMARY KEY,
  live_class_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_classroom_student_locks_class ON live_classroom_student_locks (live_class_id);
