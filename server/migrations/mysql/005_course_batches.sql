-- Course batches and batch-scoped lectures.
CREATE TABLE IF NOT EXISTS course_batches (
  id VARCHAR(96) PRIMARY KEY,
  course_id VARCHAR(96) NOT NULL,
  name VARCHAR(191) NOT NULL,
  starts_at VARCHAR(64) DEFAULT '',
  ends_at VARCHAR(64) DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_course_batches_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE enrollments ADD COLUMN batch_id VARCHAR(96) DEFAULT NULL;
ALTER TABLE lessons ADD COLUMN batch_id VARCHAR(96) DEFAULT NULL;
