-- Link existing course assignments to an optional lesson without changing existing assignments.
ALTER TABLE assignments ADD COLUMN lesson_id TEXT DEFAULT NULL;
