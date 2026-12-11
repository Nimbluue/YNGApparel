-- =========================================================
-- MIGRASI 015  -  RBAC 3-Tier (SUPERADMIN, ADMIN, USER),
--                 Manajemen Tim Staf, & Tabel admin_audit_logs
-- Dijalankan lewat:  npm run db:migrate   (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 014_email_otp_and_password_reset.sql sudah terpasang.
--
-- RINGKASAN
--   1. Memperbarui ENUM public.user_role_t secara aman dalam satu transaksi agar
--      mendukung ('SUPERADMIN', 'ADMIN', 'USER') + memperbarui chk_users_user_wa
--   2. Menambahkan kolom idempoten is_active, invited_by_user_id, dan deactivated_at
--      pada public.users + index parsial invited_by_user_id
--   3. Upgrade anti-lockout idempoten: jika belum ada akun SUPERADMIN, naikkan
--      seluruh akun ADMIN eksisting menjadi SUPERADMIN
--   4. Membuat tabel public.admin_audit_logs + index + mengaktifkan RLS tanpa policy publik
-- =========================================================

-- 1. Upgrade aman tipe ENUM user_role_t tanpa ALTER TYPE ... ADD VALUE di dalam transaksi migrasi
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public'
          AND t.typname = 'user_role_t'
          AND e.enumlabel = 'SUPERADMIN'
    ) THEN
        ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_users_user_wa;
        ALTER TABLE public.users ALTER COLUMN role DROP DEFAULT;
        ALTER TYPE public.user_role_t RENAME TO user_role_t_legacy_015;
        CREATE TYPE public.user_role_t AS ENUM ('SUPERADMIN', 'ADMIN', 'USER');
        ALTER TABLE public.users
            ALTER COLUMN role TYPE public.user_role_t
            USING role::text::public.user_role_t;
        ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'USER';
        DROP TYPE public.user_role_t_legacy_015;
    END IF;
END $$;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_users_user_wa;
ALTER TABLE public.users
    ADD CONSTRAINT chk_users_user_wa
    CHECK (role IN ('ADMIN', 'SUPERADMIN') OR whatsapp IS NOT NULL);

-- 2. Kolom manajemen tim & status aktif pada public.users
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS invited_by_user_id BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_users_invited_by
    ON public.users (invited_by_user_id)
    WHERE invited_by_user_id IS NOT NULL;

COMMENT ON COLUMN public.users.invited_by_user_id IS 'ID Superadmin yang mengundang staf ADMIN (NULL untuk registrasi pelanggan atau akun awal)';
COMMENT ON COLUMN public.users.deactivated_at IS 'Waktu penonaktifan akun (NULL jika akun aktif)';

-- 3. Anti-lockout: naikkan akun ADMIN eksisting menjadi SUPERADMIN bila belum ada SUPERADMIN
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.users
        WHERE role = 'SUPERADMIN'
    ) THEN
        UPDATE public.users
        SET role = 'SUPERADMIN',
            updated_at = NOW()
        WHERE role = 'ADMIN';
    END IF;
END $$;

-- 4. Tabel Audit Log Aktivitas Tim & Pengaturan Kritis
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    uuid UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    actor_user_id BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(60) NOT NULL,
    target_id VARCHAR(120) NULL,
    summary TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_admin_audit_logs_metadata CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
    ON public.admin_audit_logs (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_actor_created_at
    ON public.admin_audit_logs (actor_user_id, created_at DESC)
    WHERE actor_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action_created_at
    ON public.admin_audit_logs (action, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.admin_audit_logs IS 'Rekam jejak aktivitas manajemen tim, rekening pembayaran, dan pengaturan sistem kritis (RLS aktif tanpa policy publik)';
