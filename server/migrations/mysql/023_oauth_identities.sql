CREATE TABLE IF NOT EXISTS oauth_identities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider VARCHAR(16) NOT NULL,
  provider_user_id VARCHAR(191) NOT NULL,
  user_uid VARCHAR(96) NOT NULL,
  email VARCHAR(191) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_oauth_provider_identity (provider, provider_user_id),
  KEY idx_oauth_user_uid (user_uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
