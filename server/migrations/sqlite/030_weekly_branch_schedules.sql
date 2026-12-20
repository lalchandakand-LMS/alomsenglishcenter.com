CREATE TABLE IF NOT EXISTS branch_schedules (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  batch_id TEXT,
  teacher_id TEXT NOT NULL,
  room_name TEXT NOT NULL DEFAULT '',
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_branch_schedules_branch_day
  ON branch_schedules(branch_id, day_of_week, active, start_time);

CREATE INDEX IF NOT EXISTS idx_branch_schedules_teacher_day
  ON branch_schedules(teacher_id, day_of_week, active, start_time);

CREATE INDEX IF NOT EXISTS idx_branch_schedules_course_batch
  ON branch_schedules(course_id, batch_id, active);
