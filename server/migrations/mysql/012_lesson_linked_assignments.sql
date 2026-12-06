-- Link existing course assignments to an optional lesson without changing existing assignments.
ALTER TABLE assignments ADD COLUMN lesson_id VARCHAR(96) DEFAULT NULL;
