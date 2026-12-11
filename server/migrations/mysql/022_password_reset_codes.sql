-- One-time, short-lived password recovery codes shared by website and mobile clients.
CREATE TABLE IF NOT EXISTS password_reset_codes (
  id VARCHAR(96) PRIMARY KEY,
  user_uid VARCHAR(96) NOT NULL,
  email VARCHAR(191) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at VARCHAR(64) NOT NULL,
  KEY idx_password_reset_codes_email (email),
  KEY idx_password_reset_codes_user (user_uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
