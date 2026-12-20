-- Extend attendance records without replacing or duplicating existing attendance data.
ALTER TABLE attendance_records ADD COLUMN teacher_id TEXT;
ALTER TABLE attendance_records ADD COLUMN teacher_name TEXT NOT NULL DEFAULT '';
ALTER TABLE attendance_records ADD COLUMN notes TEXT;
