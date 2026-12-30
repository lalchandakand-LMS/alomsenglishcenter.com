CREATE TABLE IF NOT EXISTS question_bank (
  id VARCHAR(191) PRIMARY KEY,
  course_id VARCHAR(191) NOT NULL,
  topic_name VARCHAR(160) NOT NULL DEFAULT '',
  prompt TEXT NOT NULL,
  options_json LONGTEXT NOT NULL,
  correct_index INT NOT NULL,
  explanation TEXT NOT NULL,
  marks INT NOT NULL DEFAULT 1,
  created_by VARCHAR(255) NOT NULL DEFAULT '',
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_question_bank_course_topic (course_id, topic_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
