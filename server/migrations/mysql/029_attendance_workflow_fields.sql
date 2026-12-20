-- Extend attendance records without replacing or duplicating existing attendance data.
ALTER TABLE attendance_records
  ADD COLUMN teacher_id VARCHAR(96) NULL,
  ADD COLUMN teacher_name VARCHAR(191) NOT NULL DEFAULT '',
  ADD COLUMN notes TEXT NULL;
