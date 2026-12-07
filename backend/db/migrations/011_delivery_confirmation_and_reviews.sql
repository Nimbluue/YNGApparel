-- =========================================================
-- MIGRASI 011  -  Konfirmasi Penerimaan Barang, Auto-Complete 7 Hari, & Ulasan Terverifikasi
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 010_refund_cancellation_flow.sql sudah terpasang.
--
-- ASSUMPTION
--   1. Kolom status pada tabel orders di database adalah `production_status` (`production_status_t`),
--      dan kolom `shipped_at TIMESTAMPTZ` sudah ada sejak 001_init.sql.
--   2. Backfill `shipped_at = COALESCE(shipped_at, updated_at)` dilakukan untuk order `SHIPPING`
--      lama agar job auto-complete 7 hari bekerja deterministik.
--
-- RINGKASAN
--   1. Memastikan kolom shipped_at beserta backfill aman, lalu menambahkan received_at,
--      received_by_role, delivery_proof_storage_path, dan delivery_note pada tabel orders
--   2. Menambahkan constraint CHECK chk_orders_received_by_role dan index parsial
--      idx_orders_shipping_shipped_at untuk job auto-complete
--   3. Membuat tabel product_reviews beserta constraint unik (order_id, garment_model_id),
--      index query publik/user, trigger updated_at (set_updated_at), dan RLS aktif tanpa policy
-- =========================================================

BEGIN;

-- ---------------------------------------------------------
-- 1. KONFIRMASI PENERIMAAN BARANG (orders)
-- ---------------------------------------------------------
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS received_by_role VARCHAR(16) NULL,
    ADD COLUMN IF NOT EXISTS delivery_proof_storage_path TEXT NULL,
    ADD COLUMN IF NOT EXISTS delivery_note TEXT NULL;

UPDATE orders
SET shipped_at = COALESCE(shipped_at, updated_at)
WHERE production_status = 'SHIPPING'
  AND shipped_at IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_orders_received_by_role'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE orders
            ADD CONSTRAINT chk_orders_received_by_role
            CHECK (received_by_role IS NULL OR received_by_role IN ('USER', 'ADMIN', 'SYSTEM'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_shipping_shipped_at
    ON orders (shipped_at)
    WHERE production_status = 'SHIPPING';

COMMENT ON COLUMN orders.received_at IS 'Waktu pesanan dikonfirmasi diterima atau diselesaikan sistem/admin';
COMMENT ON COLUMN orders.received_by_role IS 'Aktor penyelesaian pesanan: USER (pelanggan), ADMIN (override darurat), atau SYSTEM (auto-complete 7 hari)';
COMMENT ON COLUMN orders.delivery_proof_storage_path IS 'Path objek foto bukti penerimaan opsional di bucket privat qc-photos prefix delivery-proofs/';
COMMENT ON COLUMN orders.delivery_note IS 'Catatan singkat pelanggan saat mengonfirmasi pesanan diterima';

-- ---------------------------------------------------------
-- 2. SISTEM ULASAN PRODUK TERVERIFIKASI (product_reviews)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_reviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    garment_model_id BIGINT NOT NULL REFERENCES garment_models(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL CONSTRAINT chk_product_reviews_rating CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL DEFAULT '' CONSTRAINT chk_product_reviews_comment_len CHECK (char_length(comment) <= 1000),
    photo_storage_path TEXT NULL,
    photo_url TEXT NULL,
    is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_reason VARCHAR(255) NULL,
    moderated_by BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
    moderated_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_product_reviews_order_model UNIQUE (order_id, garment_model_id)
);

CREATE INDEX IF NOT EXISTS idx_product_reviews_model_visible
    ON product_reviews (garment_model_id, is_hidden, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_reviews_user
    ON product_reviews (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_product_reviews_updated_at ON product_reviews;
CREATE TRIGGER trg_product_reviews_updated_at
    BEFORE UPDATE ON product_reviews
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE product_reviews IS 'Ulasan pembeli terverifikasi (1 ulasan per kombinasi order_id dan garment_model_id setelah COMPLETED)';
COMMENT ON COLUMN product_reviews.photo_storage_path IS 'Path objek foto ulasan di bucket publik catalog prefix reviews/';
COMMENT ON COLUMN product_reviews.is_hidden IS 'TRUE jika disembunyikan oleh Admin melalui moderasi ulasan';

COMMIT;
