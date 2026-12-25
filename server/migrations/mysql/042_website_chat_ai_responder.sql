CREATE TABLE IF NOT EXISTS website_chat_ai_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_by VARCHAR(191) NOT NULL DEFAULT 'system',
  updated_at VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO website_chat_ai_settings (id, enabled, updated_by, updated_at)
VALUES (1, 0, 'system', CURRENT_TIMESTAMP);
