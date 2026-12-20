-- Physical rooms managed by a branch. Weekly routines reference room names.
CREATE TABLE IF NOT EXISTS branch_rooms (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  branch_id VARCHAR(191) NOT NULL,
  name VARCHAR(96) NOT NULL,
  capacity INT NOT NULL DEFAULT 30,
  location VARCHAR(191) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_branch_rooms_branch_active (branch_id, active, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
