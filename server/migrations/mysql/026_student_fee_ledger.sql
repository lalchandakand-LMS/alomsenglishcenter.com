-- Billing period attribution for verified student fee collections.
CREATE TABLE IF NOT EXISTS student_fee_ledger (
  id VARCHAR(96) PRIMARY KEY,
  payment_id VARCHAR(96) NOT NULL,
  user_id VARCHAR(96) NOT NULL,
  course_id VARCHAR(96) NOT NULL,
  billing_period_type VARCHAR(16) NOT NULL,
  billing_period VARCHAR(7) NOT NULL,
  amount_bdt INT NOT NULL,
  payment_method VARCHAR(64) NOT NULL,
  receipt_number VARCHAR(96) NOT NULL,
  collected_by VARCHAR(191) NOT NULL DEFAULT '',
  created_at VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_student_fee_payment (payment_id),
  UNIQUE KEY uq_student_fee_receipt (receipt_number),
  KEY idx_student_fee_student_period (user_id, billing_period_type, billing_period),
  KEY idx_student_fee_course_period (course_id, billing_period)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
