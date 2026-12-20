-- Enforce a single Admin identity at the database boundary, including legacy super_admin rows.
-- MySQL/MariaDB unique indexes allow multiple NULL values, while all Admin identities map to slot 1.
ALTER TABLE users
  ADD COLUMN admin_account_guard TINYINT
    GENERATED ALWAYS AS (
      CASE WHEN role IN ('admin', 'super_admin') THEN 1 ELSE NULL END
    ) STORED,
  ADD UNIQUE KEY uq_users_single_admin_guard (admin_account_guard);
