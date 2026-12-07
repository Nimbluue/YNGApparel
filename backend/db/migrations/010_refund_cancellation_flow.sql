-- =========================================================
-- MIGRASI 010  -  Alur Pembatalan Ketat Pra-Produksi & Pelacakan Refund Terdokumentasi
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 009_shipping_weight_and_rates.sql sudah terpasang.
--
-- ASSUMPTION
--   1. Data pengajuan pembatalan sejak migrasi 005 berada pada kolom orders (cancel_request_*),
--      sehingga kolom pelacakan refund ditambahkan langsung pada tabel orders.
--   2. Status pembayaran pada tabel payments tetap 'VERIFIED' sebagai jejak audit; status
--      penyelesaian refund dilacak melalui orders.refund_status ('NOT_REQUIRED' | 'PENDING_TRANSFER' | 'REFUNDED')
--      dan orders.refunded_amount.
--
-- RINGKASAN
--   1. Menambahkan 10 kolom pelacakan refund pada tabel orders:
--      refund_required, refund_amount, refund_status, refund_bank_name,
--      refund_account_number, refund_account_holder, refund_proof_storage_path,
--      refund_reference, refunded_by, refunded_at
--   2. Menambahkan constraint CHECK konsistensi & kelengkapan bukti transfer refund
--   3. Menambahkan index parsial untuk antrean refund menunggu transfer admin
-- =========================================================

BEGIN;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS refund_required BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS refund_amount INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS refund_status VARCHAR(24) NOT NULL DEFAULT 'NOT_REQUIRED',
    ADD COLUMN IF NOT EXISTS refund_bank_name VARCHAR(80) NULL,
    ADD COLUMN IF NOT EXISTS refund_account_number VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS refund_account_holder VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS refund_proof_storage_path TEXT NULL,
    ADD COLUMN IF NOT EXISTS refund_reference VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS refunded_by BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_refund_amount'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_refund_amount
            CHECK (refund_amount >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_refund_status'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_refund_status
            CHECK (refund_status IN ('NOT_REQUIRED', 'PENDING_TRANSFER', 'REFUNDED'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_refund_consistency'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_refund_consistency
            CHECK (
                (refund_required = FALSE AND refund_status = 'NOT_REQUIRED')
                OR (refund_required = TRUE AND refund_status IN ('PENDING_TRANSFER', 'REFUNDED'))
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_refund_completed'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_refund_completed
            CHECK (
                refund_status <> 'REFUNDED'
                OR (refund_proof_storage_path IS NOT NULL AND refunded_at IS NOT NULL)
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_refund_pending
    ON orders (refund_status, cancel_requested_at DESC)
    WHERE refund_status = 'PENDING_TRANSFER';

COMMENT ON COLUMN orders.refund_required IS 'TRUE jika pengajuan pembatalan memerlukan pengembalian dana terverifikasi';
COMMENT ON COLUMN orders.refund_amount IS 'Nominal refund dalam rupiah bulat, dihitung server dari pembayaran VERIFIED';
COMMENT ON COLUMN orders.refund_status IS 'Status proses refund: NOT_REQUIRED, PENDING_TRANSFER, REFUNDED';
COMMENT ON COLUMN orders.refund_bank_name IS 'Nama bank atau e-wallet tujuan refund yang diisi pelanggan';
COMMENT ON COLUMN orders.refund_account_number IS 'Nomor rekening atau nomor e-wallet tujuan refund (disamarkan di Tracker publik)';
COMMENT ON COLUMN orders.refund_account_holder IS 'Nama pemilik rekening tujuan refund';
COMMENT ON COLUMN orders.refund_proof_storage_path IS 'Path objek bukti transfer refund di bucket privat payment-proofs';
COMMENT ON COLUMN orders.refund_reference IS 'Nomor referensi / catatan mutasi transfer refund dari admin';
COMMENT ON COLUMN orders.refunded_by IS 'Admin (users.id) yang menyelesaikan transfer & penutupan refund';
COMMENT ON COLUMN orders.refunded_at IS 'Waktu penyelesaian transfer refund oleh admin';

COMMIT;
