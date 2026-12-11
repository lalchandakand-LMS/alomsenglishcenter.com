UPDATE courses SET instructor_id = 'demo-teacher-1001'
WHERE (instructor_id IS NULL OR instructor_id = '')
  AND instructor_name = 'Alomgir Hossain';
