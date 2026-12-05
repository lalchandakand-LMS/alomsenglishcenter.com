-- Stamp the verified channel catalog revision even when legacy installations
-- already recorded migration 008 before that migration learned to write this marker.
UPDATE site_settings
SET setting_json='{"catalogRevision":"real-channel-catalog-v1","appliedBy":"009_stamp_real_channel_catalog_revision"}',
    updated_at=CURRENT_TIMESTAMP
WHERE setting_key='real_channel_catalog_seeded'
  AND (SELECT COUNT(*) FROM courses WHERE id IN (
    'ielts-band-8-mastery',
    'spoken-english-fluency-pro',
    'english-grammar-academic-writing',
    'kids-phonics-reading-club',
    'hsc-ssc-english-a-plus',
    'varsity-admission-english-ka-kha'
  )) = 6;

INSERT INTO site_settings (setting_key, setting_json, updated_at)
SELECT
  'real_channel_catalog_seeded',
  '{"catalogRevision":"real-channel-catalog-v1","appliedBy":"009_stamp_real_channel_catalog_revision"}',
  CURRENT_TIMESTAMP
WHERE (SELECT COUNT(*) FROM courses WHERE id IN (
  'ielts-band-8-mastery',
  'spoken-english-fluency-pro',
  'english-grammar-academic-writing',
  'kids-phonics-reading-club',
  'hsc-ssc-english-a-plus',
  'varsity-admission-english-ka-kha'
)) = 6
AND NOT EXISTS (
  SELECT 1 FROM site_settings WHERE setting_key='real_channel_catalog_seeded'
);
