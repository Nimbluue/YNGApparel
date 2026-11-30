-- =========================================================
-- MIGRASI 005  -  Pengajuan Pembatalan Pesanan 3 Fase (Pelanggan & Peninjauan Admin)
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 004_categories_collections.sql sudah terpasang.
--
-- RINGKASAN
--   1. Menambahkan kolom pelacakan pengajuan pembatalan pada tabel orders:
--      cancel_request_status, cancel_request_reason, cancel_request_refund_info,
--      cancel_requested_at, cancel_request_resolved_at, cancel_request_admin_note
--   2. Constraint CHECK nilai cancel_request_status ('NONE' | 'PENDING' | 'APPROVED' | 'REJECTED')
--   3. Index parsial untuk antrean filter cancel_request_status = 'PENDING' di Admin
-- =========================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS cancel_request_status TEXT NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS cancel_request_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS cancel_request_refund_info TEXT NULL,
    ADD COLUMN IF NOT EXISTS cancel_requested_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cancel_request_resolved_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cancel_request_admin_note TEXT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_cancel_request_status'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_cancel_request_status
            CHECK (cancel_request_status IN ('NONE', 'PENDING', 'APPROVED', 'REJECTED'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_cancel_request_pending
    ON orders (cancel_request_status, cancel_requested_at DESC)
    WHERE cancel_request_status = 'PENDING';

COMMENT ON COLUMN orders.cancel_request_status IS 'Status pengajuan pembatalan pelanggan: NONE, PENDING, APPROVED, REJECTED';
COMMENT ON COLUMN orders.cancel_request_reason IS 'Alasan pembatalan yang diisi pelanggan saat mengajukan pembatalan';
COMMENT ON COLUMN orders.cancel_request_refund_info IS 'Catatan bank/e-wallet dan nomor rekening tujuan refund dari pelanggan';
COMMENT ON COLUMN orders.cancel_requested_at IS 'Waktu pelanggan mengajukan pembatalan';
COMMENT ON COLUMN orders.cancel_request_resolved_at IS 'Waktu admin menyetujui atau menolak pengajuan pembatalan';
COMMENT ON COLUMN orders.cancel_request_admin_note IS 'Catatan atau alasan admin saat menolak pengajuan pembatalan pelanggan';
