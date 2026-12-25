CREATE TABLE IF NOT EXISTS website_chat_ai_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO website_chat_ai_settings (id, enabled, updated_by, updated_at)
VALUES (1, 0, 'system', CURRENT_TIMESTAMP);
