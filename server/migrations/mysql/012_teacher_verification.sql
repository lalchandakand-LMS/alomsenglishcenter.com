ALTER TABLE users
  ADD COLUMN teacher_verification_status VARCHAR(24) NOT NULL DEFAULT 'not_submitted',
  ADD COLUMN teacher_document_url VARCHAR(2048) DEFAULT '',
  ADD COLUMN teacher_verification_note TEXT,
  ADD COLUMN teacher_verified_by VARCHAR(191) DEFAULT '',
  ADD COLUMN teacher_verified_at VARCHAR(64) DEFAULT '';
