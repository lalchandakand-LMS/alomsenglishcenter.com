-- Admin refund ledger. A paid status is an admin-recorded payout confirmation, not a gateway API call.
CREATE TABLE IF NOT EXISTS payment_refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  tx_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  amount_bdt INTEGER NOT NULL CHECK (amount_bdt > 0),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'paid')),
  requested_by TEXT NOT NULL,
  reviewed_by TEXT DEFAULT '',
  review_note TEXT DEFAULT '',
  requested_at TEXT NOT NULL,
  reviewed_at TEXT DEFAULT '',
  paid_at TEXT DEFAULT '',
  UNIQUE(id)
);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment ON payment_refunds(payment_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_status_date ON payment_refunds(status, requested_at);
