-- Alom's English Center LMS — MySQL 8 / MariaDB Schema (Web Host BD cPanel)

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  uid VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(191) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name VARCHAR(191) NOT NULL,
  phone VARCHAR(64) DEFAULT '',
  avatar_url VARCHAR(512) DEFAULT '',
  role VARCHAR(32) NOT NULL DEFAULT 'student',
  branch_id VARCHAR(64) DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  email_verified TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(64) PRIMARY KEY,
  name_bn VARCHAR(191) NOT NULL,
  name_en VARCHAR(191) NOT NULL,
  address_bn TEXT NOT NULL,
  address_en TEXT NOT NULL,
  city VARCHAR(120) DEFAULT 'Dhaka',
  phone VARCHAR(64) DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(64) PRIMARY KEY,
  name_bn VARCHAR(191) NOT NULL,
  name_en VARCHAR(191) NOT NULL,
  slug VARCHAR(120) UNIQUE NOT NULL,
  description TEXT,
  badge VARCHAR(64) DEFAULT '',
  icon_name VARCHAR(64) DEFAULT 'BookOpen',
  sort_order INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(96) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  title_bn VARCHAR(255) DEFAULT '',
  subtitle TEXT NOT NULL,
  subtitle_bn TEXT,
  category VARCHAR(120) NOT NULL,
  level VARCHAR(64) NOT NULL,
  instructor_name VARCHAR(191) NOT NULL,
  instructor_id VARCHAR(64) DEFAULT '',
  branch_id VARCHAR(64) DEFAULT '',
  price_bdt INT NOT NULL DEFAULT 0,
  original_price_bdt INT DEFAULT 0,
  duration_label VARCHAR(120) DEFAULT '',
  thumbnail_url TEXT,
  rating DECIMAL(3,2) NOT NULL DEFAULT 4.80,
  enrolled_count INT NOT NULL DEFAULT 0,
  lesson_count INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  trashed TINYINT(1) NOT NULL DEFAULT 0,
  syllabus_json LONGTEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  updated_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lessons (
  id VARCHAR(96) PRIMARY KEY,
  course_id VARCHAR(96) NOT NULL,
  title VARCHAR(255) NOT NULL,
  module_title VARCHAR(191) DEFAULT 'Module 1',
  order_index INT NOT NULL DEFAULT 1,
  duration_minutes INT NOT NULL DEFAULT 10,
  video_url TEXT,
  lecture_notes LONGTEXT,
  is_free_preview TINYINT(1) NOT NULL DEFAULT 0,
  quiz_json LONGTEXT NOT NULL,
  INDEX idx_lessons_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS live_classes (
  id VARCHAR(96) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  instructor_name VARCHAR(191) NOT NULL,
  track VARCHAR(120) NOT NULL,
  branch_id VARCHAR(64) DEFAULT '',
  branch_name VARCHAR(191) DEFAULT '',
  scheduled_at_label VARCHAR(191) NOT NULL,
  scheduled_iso VARCHAR(64) NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60,
  seats_total INT NOT NULL DEFAULT 150,
  seats_booked INT NOT NULL DEFAULT 0,
  meeting_link TEXT NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(64) UNIQUE NOT NULL,
  discount_percent INT NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  expires_at VARCHAR(64) DEFAULT '',
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
  id VARCHAR(96) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  course_id VARCHAR(96) NOT NULL,
  enrolled_at VARCHAR(64) NOT NULL,
  completed_lesson_ids_json LONGTEXT NOT NULL,
  quiz_scores_json LONGTEXT NOT NULL,
  progress_percent INT NOT NULL DEFAULT 0,
  payment_method VARCHAR(64) DEFAULT 'Direct',
  transaction_id VARCHAR(120) DEFAULT '',
  amount_paid_bdt INT NOT NULL DEFAULT 0,
  coupon_code VARCHAR(64) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  UNIQUE KEY uq_user_course (user_id, course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exams (
  id VARCHAR(96) PRIMARY KEY,
  course_id VARCHAR(96) NOT NULL,
  title VARCHAR(255) NOT NULL,
  title_bn VARCHAR(255) DEFAULT '',
  description TEXT,
  duration_minutes INT NOT NULL DEFAULT 20,
  pass_mark_percent INT NOT NULL DEFAULT 60,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_by VARCHAR(191) DEFAULT '',
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_exams_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exam_questions (
  id VARCHAR(96) PRIMARY KEY,
  exam_id VARCHAR(96) NOT NULL,
  prompt TEXT NOT NULL,
  options_json LONGTEXT NOT NULL,
  correct_index INT NOT NULL,
  explanation TEXT,
  marks INT NOT NULL DEFAULT 1,
  order_index INT NOT NULL DEFAULT 1,
  INDEX idx_questions_exam (exam_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exam_attempts (
  id VARCHAR(96) PRIMARY KEY,
  exam_id VARCHAR(96) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  answers_json LONGTEXT NOT NULL,
  score_percent INT NOT NULL,
  passed TINYINT(1) NOT NULL DEFAULT 0,
  earned_marks INT NOT NULL DEFAULT 0,
  total_marks INT NOT NULL DEFAULT 0,
  submitted_at VARCHAR(64) NOT NULL,
  INDEX idx_attempts_user (user_id, exam_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignments (
  id VARCHAR(96) PRIMARY KEY,
  course_id VARCHAR(96) NOT NULL,
  title VARCHAR(255) NOT NULL,
  instructions TEXT NOT NULL,
  due_date VARCHAR(64) DEFAULT '',
  max_marks INT NOT NULL DEFAULT 100,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_by VARCHAR(191) DEFAULT '',
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id VARCHAR(96) PRIMARY KEY,
  assignment_id VARCHAR(96) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  submission_text LONGTEXT NOT NULL,
  attachment_url TEXT,
  grade INT DEFAULT NULL,
  feedback TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'submitted',
  submitted_at VARCHAR(64) NOT NULL,
  graded_at VARCHAR(64) DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_records (
  id VARCHAR(96) PRIMARY KEY,
  student_id VARCHAR(64) DEFAULT '',
  student_name VARCHAR(191) NOT NULL,
  student_email VARCHAR(191) DEFAULT '',
  branch_id VARCHAR(64) DEFAULT '',
  branch_name VARCHAR(191) DEFAULT '',
  course_id VARCHAR(96) DEFAULT '',
  course_title VARCHAR(255) NOT NULL,
  session_date VARCHAR(64) NOT NULL,
  mode VARCHAR(32) NOT NULL DEFAULT 'online',
  status VARCHAR(32) NOT NULL DEFAULT 'present',
  recorded_by VARCHAR(191) NOT NULL,
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id VARCHAR(96) PRIMARY KEY,
  tx_id VARCHAR(120) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(191) NOT NULL,
  student_email VARCHAR(191) NOT NULL,
  student_phone VARCHAR(64) DEFAULT '',
  course_id VARCHAR(96) NOT NULL,
  course_title VARCHAR(255) NOT NULL,
  gateway VARCHAR(64) NOT NULL,
  amount_bdt INT NOT NULL,
  original_price_bdt INT NOT NULL,
  coupon_code VARCHAR(64) DEFAULT '',
  discount_percent INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  verification_note TEXT,
  branch_id VARCHAR(64) DEFAULT '',
  created_at VARCHAR(64) NOT NULL,
  verified_at VARCHAR(64) DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS certificates (
  id VARCHAR(96) PRIMARY KEY,
  cert_id VARCHAR(96) UNIQUE NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(191) NOT NULL,
  course_id VARCHAR(96) NOT NULL,
  course_title VARCHAR(255) NOT NULL,
  score_percent INT NOT NULL DEFAULT 100,
  issued_at_label VARCHAR(120) NOT NULL,
  revoked TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guardian_reports (
  id VARCHAR(96) PRIMARY KEY,
  guardian_id VARCHAR(64) DEFAULT '',
  guardian_email VARCHAR(191) NOT NULL,
  student_id VARCHAR(64) DEFAULT '',
  student_name VARCHAR(191) NOT NULL,
  branch_name VARCHAR(191) DEFAULT '',
  report_period VARCHAR(120) NOT NULL,
  attendance_percent INT NOT NULL DEFAULT 0,
  exam_average INT NOT NULL DEFAULT 0,
  summary_note TEXT,
  created_by VARCHAR(191) DEFAULT '',
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branch_managers (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  email VARCHAR(191) UNIQUE NOT NULL,
  branch_name VARCHAR(191) NOT NULL,
  city VARCHAR(120) DEFAULT 'Dhaka',
  phone VARCHAR(64) DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_json LONGTEXT NOT NULL,
  updated_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_secrets (
  secret_key VARCHAR(64) PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  updated_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_backups (
  id VARCHAR(96) PRIMARY KEY,
  version VARCHAR(64) NOT NULL,
  label VARCHAR(255) NOT NULL,
  backup_type VARCHAR(32) NOT NULL DEFAULT 'manual',
  checksum_sha256 VARCHAR(128) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  created_by VARCHAR(191) NOT NULL,
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_releases (
  id VARCHAR(96) PRIMARY KEY,
  version VARCHAR(64) NOT NULL,
  changelog TEXT NOT NULL,
  package_sha256 VARCHAR(128) NOT NULL,
  package_signature VARCHAR(128) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'applied',
  backup_id VARCHAR(96) NOT NULL,
  applied_by VARCHAR(191) NOT NULL,
  applied_at VARCHAR(64) NOT NULL,
  rolled_back_at VARCHAR(64) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(96) PRIMARY KEY,
  actor_email VARCHAR(191) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action_type VARCHAR(64) NOT NULL,
  summary TEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
