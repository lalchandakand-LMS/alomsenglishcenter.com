ALTER TABLE courses
  ADD COLUMN description LONGTEXT NULL,
  ADD COLUMN learning_outcomes_json LONGTEXT NULL,
  ADD COLUMN requirements_json LONGTEXT NULL,
  ADD COLUMN target_audience_json LONGTEXT NULL,
  ADD COLUMN seo_title VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN seo_description VARCHAR(320) NOT NULL DEFAULT '';
