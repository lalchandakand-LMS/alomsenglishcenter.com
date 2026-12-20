CREATE TABLE IF NOT EXISTS trial_bookings (
  id TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT 'IELTS',
  branch TEXT NOT NULL DEFAULT 'Uttara',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'scheduled', 'completed', 'cancelled')),
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trial_bookings_status_created
  ON trial_bookings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trial_bookings_phone
  ON trial_bookings (phone);