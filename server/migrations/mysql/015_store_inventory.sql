-- Physical Store inventory. NULL stock means legacy/uninitialized and cannot be sold until Admin sets an opening balance.
ALTER TABLE courses
  ADD COLUMN stock_quantity INT NULL DEFAULT NULL,
  ADD COLUMN low_stock_threshold INT NOT NULL DEFAULT 5;

CREATE TABLE inventory_movements (
  id VARCHAR(96) PRIMARY KEY,
  course_id VARCHAR(96) NOT NULL,
  movement_type VARCHAR(24) NOT NULL,
  quantity INT NOT NULL,
  stock_before INT NOT NULL,
  stock_after INT NOT NULL,
  reference_id VARCHAR(120) DEFAULT '',
  note VARCHAR(500) DEFAULT '',
  actor_email VARCHAR(191) NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  INDEX idx_inventory_course_created (course_id, created_at),
  INDEX idx_inventory_reference (reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
