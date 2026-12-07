-- Short-lived signaling messages and classroom membership for cPanel WebRTC rooms.
CREATE TABLE IF NOT EXISTS live_classroom_members (
  uid TEXT PRIMARY KEY,
  live_class_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  left_at TEXT DEFAULT NULL,
  UNIQUE (live_class_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_live_classroom_members_active ON live_classroom_members (live_class_id, left_at);

CREATE TABLE IF NOT EXISTS live_classroom_signals (
  uid TEXT PRIMARY KEY,
  live_class_id TEXT NOT NULL,
  from_user_id TEXT NOT NULL,
  to_user_id TEXT DEFAULT NULL,
  signal_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_classroom_signals_poll ON live_classroom_signals (live_class_id, created_at);
CREATE INDEX IF NOT EXISTS idx_live_classroom_signals_expiry ON live_classroom_signals (expires_at);
