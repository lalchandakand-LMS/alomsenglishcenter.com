CREATE TABLE IF NOT EXISTS website_chat_conversations (
  id TEXT PRIMARY KEY,
  visitor_token_hash TEXT NOT NULL,
  visitor_name TEXT NOT NULL DEFAULT '',
  visitor_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed')),
  assigned_employee_uid TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_visitor_message_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_website_chat_conversations_status_updated
  ON website_chat_conversations(status, updated_at);
CREATE TABLE IF NOT EXISTS website_chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES website_chat_conversations(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK (author_role IN ('visitor', 'admin', 'employee', 'ai')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_website_chat_messages_conversation_created
  ON website_chat_messages(conversation_id, created_at);
