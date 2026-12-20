-- Add optional teacher attribution and notes to attendance records.
ALTER TABLE attendance_records ADD COLUMN teacher_id TEXT;
ALTER TABLE attendance_records ADD COLUMN teacher_name TEXT NOT NULL DEFAULT '';
ALTER TABLE attendance_records ADD COLUMN notes TEXT;
