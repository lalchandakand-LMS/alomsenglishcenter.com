-- Consent history is append-only: database users cannot rewrite or erase evidence.
CREATE TRIGGER IF NOT EXISTS trg_consent_audit_no_update
BEFORE UPDATE ON communication_consent_audit
BEGIN
  SELECT RAISE(ABORT, 'Communication consent audit records are immutable');
END;

CREATE TRIGGER IF NOT EXISTS trg_consent_audit_no_delete
BEFORE DELETE ON communication_consent_audit
BEGIN
  SELECT RAISE(ABORT, 'Communication consent audit records are immutable');
END;
