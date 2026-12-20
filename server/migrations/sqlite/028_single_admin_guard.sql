-- Enforce a single Admin identity at the database boundary, including legacy super_admin rows.
-- The application also protects the last active Admin and audits all access changes.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_admin_guard
  ON users ((CASE WHEN role IN ('admin', 'super_admin') THEN 1 ELSE NULL END));
