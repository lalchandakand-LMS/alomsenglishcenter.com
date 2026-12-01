-- Alom's English Center LMS — SQLite Initial Schema (Node v22+ node:sqlite)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  uid TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'student',
  branch_id TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  email_verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  address_bn TEXT NOT NULL,
  address_en TEXT NOT NULL,
  city TEXT DEFAULT 'Dhaka',
  phone TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT '',
  badge TEXT DEFAULT '',
  icon_name TEXT DEFAULT 'BookOpen',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  title_bn TEXT DEFAULT '',
  subtitle TEXT NOT NULL,
  subtitle_bn TEXT DEFAULT '',
  category TEXT NOT NULL,
  level TEXT NOT NULL,
  instructor_name TEXT NOT NULL,
  instructor_id TEXT DEFAULT '',
  branch_id TEXT DEFAULT '',
  price_bdt INTEGER NOT NULL DEFAULT 0,
  original_price_bdt INTEGER DEFAULT 0,
  duration_label TEXT DEFAULT '',
  thumbnail_url TEXT DEFAULT '',
  rating REAL NOT NULL DEFAULT 4.8,
  enrolled_count INTEGER NOT NULL DEFAULT 0,
  lesson_count INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  trashed INTEGER NOT NULL DEFAULT 0,
  syllabus_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  title TEXT NOT NULL,
  module_title TEXT DEFAULT 'Module 1',
  order_index INTEGER NOT NULL DEFAULT 1,
  duration_minutes INTEGER NOT NULL DEFAULT 10,
  video_url TEXT DEFAULT '',
  lecture_notes TEXT DEFAULT '',
  is_free_preview INTEGER NOT NULL DEFAULT 0,
  quiz_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS live_classes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  instructor_name TEXT NOT NULL,
  track TEXT NOT NULL,
  branch_id TEXT DEFAULT '',
  branch_name TEXT DEFAULT '',
  scheduled_at_label TEXT NOT NULL,
  scheduled_iso TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  seats_total INTEGER NOT NULL DEFAULT 150,
  seats_booked INTEGER NOT NULL DEFAULT 0,
  meeting_link TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  discount_percent INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  enrolled_at TEXT NOT NULL,
  completed_lesson_ids_json TEXT NOT NULL DEFAULT '[]',
  quiz_scores_json TEXT NOT NULL DEFAULT '{}',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'Direct',
  transaction_id TEXT DEFAULT '',
  amount_paid_bdt INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  UNIQUE(user_id, course_id)
);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  title TEXT NOT NULL,
  title_bn TEXT DEFAULT '',
  description TEXT DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 20,
  pass_mark_percent INTEGER NOT NULL DEFAULT 60,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT DEFAULT '',
  marks INTEGER NOT NULL DEFAULT 1,
  order_index INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  answers_json TEXT NOT NULL,
  score_percent INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  earned_marks INTEGER NOT NULL DEFAULT 0,
  total_marks INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  due_date TEXT DEFAULT '',
  max_marks INTEGER NOT NULL DEFAULT 100,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  submission_text TEXT NOT NULL,
  attachment_url TEXT DEFAULT '',
  grade INTEGER DEFAULT NULL,
  feedback TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted',
  submitted_at TEXT NOT NULL,
  graded_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  student_id TEXT DEFAULT '',
  student_name TEXT NOT NULL,
  student_email TEXT DEFAULT '',
  branch_id TEXT DEFAULT '',
  branch_name TEXT DEFAULT '',
  course_id TEXT DEFAULT '',
  course_title TEXT NOT NULL,
  session_date TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'online',
  status TEXT NOT NULL DEFAULT 'present',
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  tx_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_email TEXT NOT NULL,
  student_phone TEXT DEFAULT '',
  course_id TEXT NOT NULL,
  course_title TEXT NOT NULL,
  gateway TEXT NOT NULL,
  amount_bdt INTEGER NOT NULL,
  original_price_bdt INTEGER NOT NULL,
  coupon_code TEXT DEFAULT '',
  discount_percent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  verification_note TEXT DEFAULT '',
  branch_id TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  verified_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  cert_id TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  course_id TEXT NOT NULL,
  course_title TEXT NOT NULL,
  score_percent INTEGER NOT NULL DEFAULT 100,
  issued_at_label TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS guardian_reports (
  id TEXT PRIMARY KEY,
  guardian_id TEXT DEFAULT '',
  guardian_email TEXT NOT NULL,
  student_id TEXT DEFAULT '',
  student_name TEXT NOT NULL,
  branch_name TEXT DEFAULT '',
  report_period TEXT NOT NULL,
  attendance_percent INTEGER NOT NULL DEFAULT 0,
  exam_average INTEGER NOT NULL DEFAULT 0,
  summary_note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branch_managers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  branch_name TEXT NOT NULL,
  city TEXT DEFAULT 'Dhaka',
  phone TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key TEXT PRIMARY KEY,
  setting_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_secrets (
  secret_key TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_backups (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  label TEXT NOT NULL,
  backup_type TEXT NOT NULL DEFAULT 'manual',
  checksum_sha256 TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  changelog TEXT NOT NULL,
  package_sha256 TEXT NOT NULL,
  package_signature TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'applied',
  backup_id TEXT NOT NULL,
  applied_by TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  rolled_back_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);
