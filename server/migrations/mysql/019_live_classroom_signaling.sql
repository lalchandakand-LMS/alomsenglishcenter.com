-- Short-lived signaling messages and classroom membership for cPanel WebRTC rooms.
CREATE TABLE IF NOT EXISTS live_classroom_members (
  uid VARCHAR(96) PRIMARY KEY,
  live_class_id VARCHAR(96) NOT NULL,
  user_id VARCHAR(96) NOT NULL,
  display_name VARCHAR(191) NOT NULL,
  role VARCHAR(24) NOT NULL,
  joined_at VARCHAR(64) NOT NULL,
  last_seen_at VARCHAR(64) NOT NULL,
  left_at VARCHAR(64) DEFAULT NULL,
  UNIQUE KEY uq_live_classroom_member (live_class_id, user_id),
  KEY idx_live_classroom_members_active (live_class_id, left_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS live_classroom_signals (
  uid VARCHAR(96) PRIMARY KEY,
  live_class_id VARCHAR(96) NOT NULL,
  from_user_id VARCHAR(96) NOT NULL,
  to_user_id VARCHAR(96) DEFAULT NULL,
  signal_type VARCHAR(32) NOT NULL,
  payload_json TEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  expires_at VARCHAR(64) NOT NULL,
  KEY idx_live_classroom_signals_poll (live_class_id, created_at),
  KEY idx_live_classroom_signals_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
