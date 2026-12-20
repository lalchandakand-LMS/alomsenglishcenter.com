-- Store recurring weekly class schedules for branch-managed course batches.
CREATE TABLE IF NOT EXISTS branch_class_routines (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'offline',
  room TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_branch_class_routines_branch_day
  ON branch_class_routines(branch_id, weekday, active);
CREATE INDEX IF NOT EXISTS idx_branch_class_routines_batch
  ON branch_class_routines(batch_id, active);
CREATE INDEX IF NOT EXISTS idx_branch_class_routines_teacher
  ON branch_class_routines(teacher_id, weekday, active);
