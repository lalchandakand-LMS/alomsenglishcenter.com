CREATE TABLE IF NOT EXISTS public_page_views (
  id TEXT PRIMARY KEY,
  page_path TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  viewed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_public_views_viewed_at ON public_page_views(viewed_at);
CREATE INDEX IF NOT EXISTS idx_public_views_path_time ON public_page_views(page_path, viewed_at);
CREATE INDEX IF NOT EXISTS idx_public_views_visitor_time ON public_page_views(visitor_hash, viewed_at);
