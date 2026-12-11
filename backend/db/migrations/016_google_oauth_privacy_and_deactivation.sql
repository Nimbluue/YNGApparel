-- =========================================================
-- MIGRASI 016  -  Google OAuth, Persetujuan Privasi & Ketentuan,
--                 serta Penonaktifan Akun Mandiri
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 015_rbac_superadmin_and_audit_logs.sql sudah terpasang.
--
-- RINGKASAN
--   1. Menambahkan kolom google_sub, google_linked_at, has_local_password,
--      terms_accepted_at, dan privacy_accepted_at pada public.users secara idempoten
--   2. Membuat unique index parsial uq_users_google_sub (WHERE google_sub IS NOT NULL)
--   3. Memperbarui constraint chk_users_user_wa agar akun Google-only dapat
--      mendaftar sebelum melengkapi nomor WhatsApp di Profil/Checkout
-- =========================================================

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS google_linked_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS has_local_password BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_google_sub
    ON public.users (google_sub)
    WHERE google_sub IS NOT NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_users_user_wa;
ALTER TABLE public.users
    ADD CONSTRAINT chk_users_user_wa
    CHECK (role IN ('ADMIN', 'SUPERADMIN') OR google_sub IS NOT NULL OR whatsapp IS NOT NULL);

COMMENT ON COLUMN public.users.google_sub IS 'Google Subject ID (sub) unik untuk autentikasi Google OAuth';
COMMENT ON COLUMN public.users.google_linked_at IS 'Waktu akun pertama kali ditautkan dengan Google OAuth';
COMMENT ON COLUMN public.users.has_local_password IS 'TRUE jika akun memiliki kata sandi lokal; FALSE untuk akun Google-only yang belum mengatur kata sandi manual';
COMMENT ON COLUMN public.users.terms_accepted_at IS 'Waktu pengguna menyetujui Syarat & Ketentuan YNG Apparel';
COMMENT ON COLUMN public.users.privacy_accepted_at IS 'Waktu pengguna menyetujui Kebijakan Privasi YNG Apparel';
