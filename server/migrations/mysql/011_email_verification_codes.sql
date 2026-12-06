CREATE TABLE IF NOT EXISTS email_verification_codes (
  id VARCHAR(64) PRIMARY KEY,
  user_uid VARCHAR(64) NOT NULL,
  email VARCHAR(191) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_email_verification_codes_user (user_uid, created_at),
  INDEX idx_email_verification_codes_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
