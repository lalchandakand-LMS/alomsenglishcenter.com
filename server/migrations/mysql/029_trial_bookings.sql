CREATE TABLE IF NOT EXISTS trial_bookings (
  id VARCHAR(191) PRIMARY KEY,
  student_name VARCHAR(191) NOT NULL,
  phone VARCHAR(64) NOT NULL,
  track VARCHAR(120) NOT NULL DEFAULT 'IELTS',
  branch VARCHAR(120) NOT NULL DEFAULT 'Uttara',
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  admin_note TEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  updated_at VARCHAR(64) NOT NULL,
  INDEX idx_trial_bookings_status_created (status, created_at),
  INDEX idx_trial_bookings_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;