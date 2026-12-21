-- Admin refund ledger. A paid status is an admin-recorded payout confirmation, not a gateway API call.
CREATE TABLE IF NOT EXISTS payment_refunds (
  id VARCHAR(96) NOT NULL PRIMARY KEY,
  payment_id VARCHAR(96) NOT NULL,
  tx_id VARCHAR(191) NOT NULL,
  user_id VARCHAR(96) NOT NULL,
  amount_bdt BIGINT NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'requested',
  requested_by VARCHAR(191) NOT NULL,
  reviewed_by VARCHAR(191) NOT NULL DEFAULT '',
  review_note TEXT NOT NULL,
  requested_at VARCHAR(40) NOT NULL,
  reviewed_at VARCHAR(40) NOT NULL DEFAULT '',
  paid_at VARCHAR(40) NOT NULL DEFAULT '',
  KEY idx_payment_refunds_payment (payment_id, status),
  KEY idx_payment_refunds_status_date (status, requested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
