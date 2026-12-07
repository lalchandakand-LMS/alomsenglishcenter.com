ALTER TABLE users ADD COLUMN teacher_verification_status TEXT NOT NULL DEFAULT 'not_submitted';
ALTER TABLE users ADD COLUMN teacher_document_url TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN teacher_verification_note TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN teacher_verified_by TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN teacher_verified_at TEXT DEFAULT '';
