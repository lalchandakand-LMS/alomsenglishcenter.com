CREATE TABLE IF NOT EXISTS admission_applications (
  id TEXT PRIMARY KEY,
  applicant_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  school_name TEXT DEFAULT '',
  class_name TEXT DEFAULT '',
  roll_number TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  guardian_name TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  guardian_relation TEXT DEFAULT '',
  address TEXT DEFAULT '',
  quota TEXT DEFAULT '',
  branch_id TEXT DEFAULT '',
  course_id TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT DEFAULT '',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TEXT DEFAULT '',
  linked_user_id TEXT DEFAULT '',
  enrollment_id TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admission_status_created ON admission_applications(status, created_at);
CREATE INDEX IF NOT EXISTS idx_admission_phone ON admission_applications(phone);
