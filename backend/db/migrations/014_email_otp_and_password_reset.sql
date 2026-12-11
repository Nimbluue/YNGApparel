-- =========================================================
-- MIGRASI 014  -  Verifikasi Email OTP 6 Digit & Pemulihan Kata Sandi
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 013_push_subscriptions.sql sudah terpasang.
--
-- RINGKASAN
--   1. Menambahkan kolom email_verified_at pada public.users secara idempoten (blok DO $$)
--      dan langsung melakukan backfill untuk seluruh akun eksisting agar akun lama/Admin tidak terkunci
--   2. Membuat tabel email_verification_otps (hash OTP HMAC-SHA256, batas 5 percobaan, kedaluwarsa 10 menit)
--   3. Membuat tabel password_reset_tokens (hash SHA-256 token 32-byte, single-use, kedaluwarsa 15 menit)
--   4. Menambahkan index query per user & LOWER(email)
--   5. Mengaktifkan Row Level Security (RLS) tanpa policy publik pada kedua tabel baru
-- =========================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name = 'email_verified_at'
    ) THEN
        ALTER TABLE public.users
            ADD COLUMN email_verified_at TIMESTAMPTZ NULL;

        UPDATE public.users
        SET email_verified_at = COALESCE(created_at, NOW())
        WHERE email_verified_at IS NULL;
    END IF;
END $$;

COMMENT ON COLUMN users.email_verified_at IS 'Waktu email terverifikasi via OTP (NULL = belum verifikasi; akun lama di-backfill aman)';

CREATE TABLE IF NOT EXISTS email_verification_otps (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(128) NOT NULL,
    attempts SMALLINT NOT NULL DEFAULT 0 CONSTRAINT chk_evo_attempts CHECK (attempts >= 0),
    max_attempts SMALLINT NOT NULL DEFAULT 5 CONSTRAINT chk_evo_max_attempts CHECK (max_attempts > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_otps_user_created
    ON email_verification_otps (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_verification_otps_lower_email_created
    ON email_verification_otps (LOWER(email), created_at DESC);

ALTER TABLE public.email_verification_otps ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE email_verification_otps IS 'OTP verifikasi registrasi 6 digit (disimpan sebagai hash HMAC-SHA256)';

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_created
    ON password_reset_tokens (user_id, created_at DESC);

ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE password_reset_tokens IS 'Token pemulihan kata sandi sekali pakai (disimpan sebagai hash SHA-256)';
