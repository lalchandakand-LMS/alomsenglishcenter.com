ALTER TABLE courses ADD COLUMN description TEXT DEFAULT '';
ALTER TABLE courses ADD COLUMN learning_outcomes_json TEXT DEFAULT '[]';
ALTER TABLE courses ADD COLUMN requirements_json TEXT DEFAULT '[]';
ALTER TABLE courses ADD COLUMN target_audience_json TEXT DEFAULT '[]';
ALTER TABLE courses ADD COLUMN seo_title TEXT DEFAULT '';
ALTER TABLE courses ADD COLUMN seo_description TEXT DEFAULT '';
