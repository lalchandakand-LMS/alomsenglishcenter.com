-- Physical Store inventory. NULL stock means legacy/uninitialized and cannot be sold until Admin sets an opening balance.
ALTER TABLE courses ADD COLUMN stock_quantity INTEGER DEFAULT NULL;
ALTER TABLE courses ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 5;

CREATE TABLE inventory_movements (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  stock_before INTEGER NOT NULL,
  stock_after INTEGER NOT NULL,
  reference_id TEXT DEFAULT '',
  note TEXT DEFAULT '',
  actor_email TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_inventory_course_created ON inventory_movements(course_id, created_at);
CREATE INDEX idx_inventory_reference ON inventory_movements(reference_id);
