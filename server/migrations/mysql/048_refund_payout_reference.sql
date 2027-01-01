-- Record the externally generated payout transaction/reference for Admin-confirmed refunds.
ALTER TABLE payment_refunds ADD COLUMN payout_reference VARCHAR(191) NOT NULL DEFAULT '';
