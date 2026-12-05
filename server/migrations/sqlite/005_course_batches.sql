-- Course batches and batch-scoped lectures.
CREATE TABLE IF NOT EXISTS course_batches (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  name TEXT NOT NULL,
  starts_at TEXT DEFAULT '',
  ends_at TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
ALTER TABLE enrollments ADD COLUMN batch_id TEXT DEFAULT NULL;
ALTER TABLE lessons ADD COLUMN batch_id TEXT DEFAULT NULL;
