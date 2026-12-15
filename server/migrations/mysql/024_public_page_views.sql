CREATE TABLE IF NOT EXISTS public_page_views (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  page_path VARCHAR(500) NOT NULL,
  visitor_hash CHAR(64) NOT NULL,
  viewed_at VARCHAR(40) NOT NULL,
  KEY idx_public_views_viewed_at (viewed_at),
  KEY idx_public_views_path_time (page_path, viewed_at),
  KEY idx_public_views_visitor_time (visitor_hash, viewed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
