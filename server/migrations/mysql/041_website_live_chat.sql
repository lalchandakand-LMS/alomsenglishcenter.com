CREATE TABLE IF NOT EXISTS website_chat_conversations (
  id VARCHAR(64) PRIMARY KEY,
  visitor_token_hash CHAR(64) NOT NULL,
  visitor_name VARCHAR(100) NOT NULL DEFAULT '',
  visitor_email VARCHAR(191) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  assigned_employee_uid VARCHAR(191) NULL,
  created_at VARCHAR(64) NOT NULL,
  updated_at VARCHAR(64) NOT NULL,
  last_visitor_message_at VARCHAR(64) NOT NULL,
  INDEX idx_website_chat_conversations_status_updated (status, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS website_chat_messages (
  id VARCHAR(64) PRIMARY KEY,
  conversation_id VARCHAR(64) NOT NULL,
  author_role VARCHAR(20) NOT NULL,
  body TEXT NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_website_chat_messages_conversation_created (conversation_id, created_at),
  CONSTRAINT fk_website_chat_messages_conversation FOREIGN KEY (conversation_id) REFERENCES website_chat_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
