CREATE TABLE IF NOT EXISTS employee_profiles (
  user_uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  job_title TEXT NOT NULL,
  created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS employee_permissions (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_uid, permission_key)
);
CREATE INDEX IF NOT EXISTS idx_employee_permissions_user ON employee_permissions(user_uid);
