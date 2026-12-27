-- Consent history is append-only: database users cannot rewrite or erase evidence.
CREATE TRIGGER trg_consent_audit_no_update
BEFORE UPDATE ON communication_consent_audit
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Communication consent audit records are immutable';

CREATE TRIGGER trg_consent_audit_no_delete
BEFORE DELETE ON communication_consent_audit
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Communication consent audit records are immutable';
