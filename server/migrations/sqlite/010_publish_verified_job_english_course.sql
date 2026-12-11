-- Publish the existing Job Preparation course using verified public lessons from the official AEC channel.
-- The adapter ensures all five real lesson rows exist before this deferred migration runs.
UPDATE courses
SET title = 'Competitive English: Grammar & Vocabulary for Admission and Jobs',
    title_bn = 'এডমিশন ও চাকরির প্রস্তুতি: কম্পিটিটিভ ইংলিশ গ্রামার ও ভোকাবুলারি',
    subtitle = 'A free starter course built from public Alom’s English Center lessons on one-word substitution, noun mastery, subject–verb agreement, gerunds, and adjective identification.',
    subtitle_bn = 'Alom’s English Center-এর প্রকাশিত One Word Substitution, Noun, Subject–Verb Agreement, Gerund ও Adjective-এর বাস্তব ভিডিও ক্লাস দিয়ে সাজানো ফ্রি স্টার্টার কোর্স।',
    category = 'Job Preparation',
    level = 'All Levels',
    instructor_name = 'Alom Sir',
    price_bdt = 0,
    original_price_bdt = 0,
    duration_label = '1h 58m',
    thumbnail_url = 'https://i.ytimg.com/vi/-vEwUHvDXEQ/hqdefault.jpg',
    lesson_count = 5,
    rating = 0,
    enrolled_count = 0,
    published = 1,
    syllabus_json = '[]',
    updated_at = CURRENT_TIMESTAMP
WHERE id = 'bcs-bank-job-english-prep';

-- Hide any old demo-only lessons for this course while keeping the verified public videos visible.
UPDATE lessons
SET is_published = 0
WHERE course_id = 'bcs-bank-job-english-prep'
  AND id NOT IN (
    'real-job-one-word',
    'real-job-noun-masterclass',
    'real-job-subject-verb',
    'real-job-gerund-participle',
    'real-job-adjective'
  );
