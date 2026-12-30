-- Academic exam classification for module/topic/model-test organization.
ALTER TABLE exams ADD COLUMN exam_type TEXT NOT NULL DEFAULT 'practice';
ALTER TABLE exams ADD COLUMN module_number INTEGER NULL;
ALTER TABLE exams ADD COLUMN topic_name TEXT NOT NULL DEFAULT '';
ALTER TABLE exams ADD COLUMN source_label TEXT NOT NULL DEFAULT '';
