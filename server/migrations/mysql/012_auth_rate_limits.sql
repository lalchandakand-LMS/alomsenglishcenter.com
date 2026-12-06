CREATE TABLE IF NOT EXISTS auth_rate_limits (
  rate_key VARCHAR(255) PRIMARY KEY,
  attempts INT NOT NULL,
  window_started_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  INDEX idx_auth_rate_limits_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
