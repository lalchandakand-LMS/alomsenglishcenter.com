-- Reserve each external gateway reference exactly once. Historical references are
-- collapsed by gateway/reference pair so legacy duplicate rows do not block migration.
CREATE TABLE IF NOT EXISTS payment_reference_claims (
  gateway_key TEXT NOT NULL,
  reference_key TEXT NOT NULL,
  payment_id TEXT NOT NULL,
  claimed_at TEXT NOT NULL,
  PRIMARY KEY (gateway_key, reference_key)
);
CREATE INDEX IF NOT EXISTS idx_payment_reference_claim_payment
  ON payment_reference_claims(payment_id);

INSERT OR IGNORE INTO payment_reference_claims (gateway_key, reference_key, payment_id, claimed_at)
SELECT LOWER(TRIM(gateway)), UPPER(TRIM(tx_id)), MIN(id), MIN(created_at)
FROM payment_transactions
WHERE TRIM(COALESCE(tx_id, '')) <> ''
  AND LOWER(TRIM(COALESCE(gateway, ''))) NOT IN ('offline', 'branch cash', 'direct free')
GROUP BY LOWER(TRIM(gateway)), UPPER(TRIM(tx_id));
