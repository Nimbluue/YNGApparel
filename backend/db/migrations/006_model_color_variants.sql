-- =========================================================
-- MIGRASI 006  -  Mode Warna per Model & Multi-Varian Warna (+ Foto per Warna)
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 005_order_cancel_requests.sql sudah terpasang.
--
-- RINGKASAN
--   1. Tambah kolom mode warna pada garment_models:
--      color_mode ('FIXED' | 'VARIANTS' | 'FABRIC_PRESET'),
--      default_color_name, default_color_hex, allow_custom_color
--   2. Buat tabel garment_model_color_variants (model_id BIGINT sesuai garment_models.id)
--      beserta index, trigger updated_at, dan RLS ketat tanpa policy publik
--   3. Perbarui CHECK chk_oi_color pada order_items agar mode FIXED & VARIANTS
--      (tanpa fabric_color_id preset) tetap valid disimpan ke order_items
-- =========================================================

-- #########################################################
-- 1. KOLOM MODE WARNA PADA garment_models
-- #########################################################

ALTER TABLE garment_models
    ADD COLUMN IF NOT EXISTS color_mode TEXT NOT NULL DEFAULT 'FABRIC_PRESET',
    ADD COLUMN IF NOT EXISTS default_color_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS default_color_hex TEXT NULL,
    ADD COLUMN IF NOT EXISTS allow_custom_color BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_gm_color_mode'
          AND conrelid = 'public.garment_models'::regclass
    ) THEN
        ALTER TABLE garment_models
            ADD CONSTRAINT chk_gm_color_mode
            CHECK (color_mode IN ('FIXED', 'VARIANTS', 'FABRIC_PRESET'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_gm_default_color_hex'
          AND conrelid = 'public.garment_models'::regclass
    ) THEN
        ALTER TABLE garment_models
            ADD CONSTRAINT chk_gm_default_color_hex
            CHECK (default_color_hex IS NULL OR default_color_hex ~ '^#[0-9A-Fa-f]{6}$');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_gm_default_color_name_len'
          AND conrelid = 'public.garment_models'::regclass
    ) THEN
        ALTER TABLE garment_models
            ADD CONSTRAINT chk_gm_default_color_name_len
            CHECK (default_color_name IS NULL OR length(btrim(default_color_name)) BETWEEN 1 AND 50);
    END IF;
END $$;

COMMENT ON COLUMN garment_models.color_mode IS 'Mode pemilihan warna model: FIXED (1 warna sesuai foto), VARIANTS (multi-varian warna per model), atau FABRIC_PRESET (preset warna master bahan).';
COMMENT ON COLUMN garment_models.default_color_name IS 'Nama warna bawaan untuk mode FIXED (mis. Light Grey atau Navy).';
COMMENT ON COLUMN garment_models.default_color_hex IS 'Kode warna hex #RRGGBB opsional untuk mode FIXED.';
COMMENT ON COLUMN garment_models.allow_custom_color IS 'Menentukan apakah model mode FIXED atau VARIANTS tetap mengizinkan permintaan warna custom via WhatsApp.';

-- #########################################################
-- 2. TABEL garment_model_color_variants
-- #########################################################

-- Catatan: garment_models.id bertipe BIGINT GENERATED ALWAYS AS IDENTITY pada 001_init.sql,
-- sehingga kolom FK model_id memakai tipe BIGINT agar cocok dengan PK garment_models.
CREATE TABLE IF NOT EXISTS garment_model_color_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_id BIGINT NOT NULL REFERENCES garment_models(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    name TEXT NOT NULL,
    hex_code TEXT NOT NULL,
    image_path TEXT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_gmcv_name_len CHECK (length(btrim(name)) BETWEEN 1 AND 50),
    CONSTRAINT chk_gmcv_hex CHECK (hex_code ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_gmcv_model_lower_name
    ON garment_model_color_variants (model_id, lower(name));

CREATE INDEX IF NOT EXISTS idx_gmcv_model_sort
    ON garment_model_color_variants (model_id, sort_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_gmcv_model_active_sort
    ON garment_model_color_variants (model_id, sort_order ASC, created_at ASC)
    WHERE is_active = TRUE;

DROP TRIGGER IF EXISTS trg_garment_model_color_variants_updated_at ON garment_model_color_variants;
CREATE TRIGGER trg_garment_model_color_variants_updated_at
    BEFORE UPDATE ON garment_model_color_variants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE public.garment_model_color_variants ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE garment_model_color_variants IS 'Daftar varian warna beserta foto produk khusus per model pakaian (mode VARIANTS).';
COMMENT ON COLUMN garment_model_color_variants.image_path IS 'Path objek foto varian pada bucket publik catalog di Supabase Storage.';

-- #########################################################
-- 3. PEMBARUAN CHECK WARNA PADA order_items
-- #########################################################

ALTER TABLE order_items DROP CONSTRAINT IF EXISTS chk_oi_color;
ALTER TABLE order_items
    ADD CONSTRAINT chk_oi_color CHECK (
        is_custom_color
        OR fabric_color_id IS NOT NULL
        OR length(btrim(color_name)) > 0
    );
