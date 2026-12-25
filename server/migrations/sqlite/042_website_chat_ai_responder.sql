ALTER TABLE website_chat_conversations
  ADD COLUMN ai_paused INTEGER NOT NULL DEFAULT 0 CHECK (ai_paused IN (0, 1));

ALTER TABLE website_chat_messages
  ADD COLUMN reply_to_message_id TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_website_chat_messages_reply_to_unique
  ON website_chat_messages(reply_to_message_id);

CREATE TABLE IF NOT EXISTS website_chat_ai_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO website_chat_ai_settings (id, enabled, updated_by, updated_at)
VALUES (1, 0, 'system', CURRENT_TIMESTAMP);
