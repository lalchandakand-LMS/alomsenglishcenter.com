-- Academic exam classification for module/topic/model-test organization.
ALTER TABLE exams
  ADD COLUMN exam_type VARCHAR(32) NOT NULL DEFAULT 'practice',
  ADD COLUMN module_number TINYINT UNSIGNED NULL,
  ADD COLUMN topic_name VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN source_label VARCHAR(160) NOT NULL DEFAULT '';
