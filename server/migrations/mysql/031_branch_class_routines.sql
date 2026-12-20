-- Store recurring weekly class schedules for branch-managed course batches.
CREATE TABLE IF NOT EXISTS branch_class_routines (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  branch_id VARCHAR(96) NOT NULL,
  course_id VARCHAR(96) NOT NULL,
  batch_id VARCHAR(96) NOT NULL,
  teacher_id VARCHAR(96) NOT NULL,
  weekday TINYINT NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  mode VARCHAR(16) NOT NULL DEFAULT 'offline',
  room VARCHAR(191) NOT NULL DEFAULT '',
  active TINYINT NOT NULL DEFAULT 1,
  created_by VARCHAR(191) NOT NULL DEFAULT '',
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_branch_class_routines_branch_day (branch_id, weekday, active),
  KEY idx_branch_class_routines_batch (batch_id, active),
  KEY idx_branch_class_routines_teacher (teacher_id, weekday, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
