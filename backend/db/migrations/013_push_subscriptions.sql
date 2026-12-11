-- =========================================================
-- MIGRASI 013  -  W3C Web Push Subscriptions (VAPID)
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 012_notifications.sql sudah terpasang.
--
-- RINGKASAN
--   1. Membuat tabel push_subscriptions untuk menyimpan langganan Web Push (USER & ADMIN)
--   2. Menambahkan index idx_push_subscriptions_user_id pada (user_id)
--   3. Menambahkan trigger updated_at (set_updated_at)
--   4. Mengaktifkan Row Level Security (RLS) tanpa policy publik
-- =========================================================

CREATE TABLE IF NOT EXISTS push_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    uuid UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_push_subscriptions_user_endpoint UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
    ON push_subscriptions (user_id);

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
    BEFORE UPDATE ON push_subscriptions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE push_subscriptions IS 'Langganan W3C Web Push (VAPID) per perangkat untuk akun USER dan ADMIN';
COMMENT ON COLUMN push_subscriptions.endpoint IS 'URL endpoint layanan push HTTPS eksternal milik browser/perangkat';
COMMENT ON COLUMN push_subscriptions.p256dh IS 'Kunci publik P-256 ECDH pelanggan dalam format base64url';
COMMENT ON COLUMN push_subscriptions.auth IS 'Rahasia autentikasi Web Push pelanggan dalam format base64url';
