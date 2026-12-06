-- Add structured course content and per-course SEO metadata without replacing existing records.
ALTER TABLE courses ADD COLUMN description LONGTEXT NULL;
ALTER TABLE courses ADD COLUMN learning_outcomes_json LONGTEXT NULL;
ALTER TABLE courses ADD COLUMN requirements_json LONGTEXT NULL;
ALTER TABLE courses ADD COLUMN target_audience_json LONGTEXT NULL;
ALTER TABLE courses ADD COLUMN seo_title VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE courses ADD COLUMN seo_description VARCHAR(320) NOT NULL DEFAULT '';
