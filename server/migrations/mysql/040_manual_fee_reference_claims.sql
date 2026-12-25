-- Reserve legacy and future manual bank/e-wallet fee references per method.
-- Cash receipts are intentionally excluded because they have no external reference.
INSERT IGNORE INTO payment_reference_claims (gateway_key, reference_key, payment_id, claimed_at)
SELECT CONCAT('manual-', LOWER(TRIM(gateway))), UPPER(TRIM(tx_id)), MIN(id), MIN(created_at)
FROM payment_transactions
WHERE TRIM(COALESCE(tx_id, '')) <> ''
  AND LOWER(TRIM(COALESCE(gateway, ''))) IN ('bank', 'bkash', 'nagad', 'rocket')
GROUP BY LOWER(TRIM(gateway)), UPPER(TRIM(tx_id));
