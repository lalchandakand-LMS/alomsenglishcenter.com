-- Physical rooms managed by a branch. Weekly routines reference room names.
CREATE TABLE IF NOT EXISTS branch_rooms (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 30,
  location TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_branch_rooms_branch_active
  ON branch_rooms(branch_id, active, name);
