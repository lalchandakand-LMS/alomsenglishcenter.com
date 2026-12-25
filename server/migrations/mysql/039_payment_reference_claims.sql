-- Reserve each external gateway reference exactly once. Historical references are
-- collapsed by gateway/reference pair so legacy duplicate rows do not block migration.
CREATE TABLE IF NOT EXISTS payment_reference_claims (
  gateway_key VARCHAR(64) NOT NULL,
  reference_key VARCHAR(120) NOT NULL,
  payment_id VARCHAR(96) NOT NULL,
  claimed_at VARCHAR(64) NOT NULL,
  PRIMARY KEY (gateway_key, reference_key),
  KEY idx_payment_reference_claim_payment (payment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO payment_reference_claims (gateway_key, reference_key, payment_id, claimed_at)
SELECT LOWER(TRIM(gateway)), UPPER(TRIM(tx_id)), MIN(id), MIN(created_at)
FROM payment_transactions
WHERE TRIM(COALESCE(tx_id, '')) <> ''
  AND LOWER(TRIM(COALESCE(gateway, ''))) NOT IN ('offline', 'branch cash', 'direct free')
GROUP BY LOWER(TRIM(gateway)), UPPER(TRIM(tx_id));
