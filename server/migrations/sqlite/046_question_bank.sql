CREATE TABLE IF NOT EXISTS question_bank (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  topic_name TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  marks INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_question_bank_course_topic ON question_bank(course_id, topic_name);
