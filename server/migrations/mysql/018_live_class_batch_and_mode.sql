-- Link scheduled live classes to an existing course batch and select the classroom mode.
ALTER TABLE live_classes ADD COLUMN course_id VARCHAR(96) DEFAULT NULL;
ALTER TABLE live_classes ADD COLUMN batch_id VARCHAR(96) DEFAULT NULL;
ALTER TABLE live_classes ADD COLUMN class_mode VARCHAR(24) NOT NULL DEFAULT 'external';
CREATE INDEX idx_live_classes_batch_schedule ON live_classes (batch_id, scheduled_iso);
