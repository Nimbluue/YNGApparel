-- =========================================================
-- MIGRASI 012  -  Sistem Notifikasi In-App & Browser (User & Admin)
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 011_delivery_confirmation_and_reviews.sql sudah terpasang.
--
-- RINGKASAN
--   1. Membuat tabel notifications untuk menyimpan notifikasi per akun (USER & ADMIN)
--   2. Menambahkan constraint CHECK chk_notifications_link_path agar link_path selalu rute internal aman
--   3. Menambahkan index untuk query daftar notifikasi & hitung unread per user
--   4. Mengaktifkan Row Level Security (RLS) tanpa policy publik
-- =========================================================

BEGIN;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    uuid UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    link_path VARCHAR(255) NOT NULL CONSTRAINT chk_notifications_link_path CHECK (
        LEFT(link_path, 1) = '/' AND LEFT(link_path, 2) <> '//'
    ),
    order_uuid UUID NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
    ON notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications (user_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE notifications IS 'Notifikasi in-app dan browser push untuk akun USER dan ADMIN';
COMMENT ON COLUMN notifications.link_path IS 'Rute internal relatif aman diawali / (bukan URL eksternal atau //)';
COMMENT ON COLUMN notifications.order_uuid IS 'UUID transaksi pesanan terkait (opsional)';

COMMIT;
