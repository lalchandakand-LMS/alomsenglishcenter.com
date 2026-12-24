-- Billing period attribution for verified student fee collections.
CREATE TABLE IF NOT EXISTS student_fee_ledger (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  billing_period_type TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  amount_bdt INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  receipt_number TEXT NOT NULL UNIQUE,
  collected_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_student_fee_student_period ON student_fee_ledger (user_id, billing_period_type, billing_period);
CREATE INDEX IF NOT EXISTS idx_student_fee_course_period ON student_fee_ledger (course_id, billing_period);
