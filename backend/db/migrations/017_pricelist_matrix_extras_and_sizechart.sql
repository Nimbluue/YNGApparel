-- =========================================================
-- MIGRASI 017  -  Exact Pricelist Matrix, Master Extra (Add-ons) & Size Chart Dimensi
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 016_google_oauth_privacy_and_deactivation.sql sudah terpasang.
-- Setelah migrasi :  npm run sync:pricelist  (idempoten; mengisi data dari yng_master_pricelist_canonical.json)
--
-- RINGKASAN (seluruhnya idempoten & backward-compatible)
--   1. print_sizes  : + dimensions_label, + wholesale_price_12_plus
--                     (kolom `code` & `dimensions_cm` sudah ada sejak 001; ADD COLUMN IF NOT EXISTS = no-op)
--   2. fabrics      : + slug, + category_name, + notes, + size_chart_rows (JSONB dimensi cm per ukuran)
--   3. catalog_categories : + size_chart_rows & size_chart_tolerance (fallback tabel dimensi unisex).
--                     size_chart_image_path TIDAK disentuh sama sekali.
--   4. pricelist_matrix : harga persis per (bahan, ukuran, sablon pertama) + harga grosir 12+
--   5. master_extras    : item Extra (kemasan & merchandise)
--   6. orders       : + extras_json, + extras_total (order lama otomatis '[]' / 0)
-- =========================================================

-- #########################################################
-- 1. print_sizes
-- #########################################################

ALTER TABLE public.print_sizes
    ADD COLUMN IF NOT EXISTS code VARCHAR(32),
    ADD COLUMN IF NOT EXISTS dimensions_label VARCHAR(64),
    ADD COLUMN IF NOT EXISTS wholesale_price_12_plus INTEGER NULL;

-- #########################################################
-- 2. fabrics
-- #########################################################

ALTER TABLE public.fabrics
    ADD COLUMN IF NOT EXISTS slug VARCHAR(120),
    ADD COLUMN IF NOT EXISTS category_name VARCHAR(80),
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS size_chart_rows JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fabrics_slug
    ON public.fabrics (slug)
    WHERE slug IS NOT NULL;

-- #########################################################
-- 3. catalog_categories (fallback tabel dimensi; gambar size chart tidak diubah)
-- #########################################################

ALTER TABLE public.catalog_categories
    ADD COLUMN IF NOT EXISTS size_chart_rows JSONB,
    ADD COLUMN IF NOT EXISTS size_chart_tolerance VARCHAR(32);

-- #########################################################
-- 4. pricelist_matrix
-- #########################################################

CREATE TABLE IF NOT EXISTS public.pricelist_matrix (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fabric_id BIGINT NOT NULL REFERENCES public.fabrics (id) ON DELETE CASCADE,
    size_code VARCHAR(16) NOT NULL,
    print_code VARCHAR(32) NOT NULL,
    dimensions_cm VARCHAR(32) NULL,
    retail_price INTEGER NULL,
    wholesale_12_price INTEGER NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_pricelist_matrix_cell UNIQUE (fabric_id, size_code, print_code),
    CONSTRAINT chk_pricelist_retail CHECK (retail_price IS NULL OR retail_price >= 0),
    CONSTRAINT chk_pricelist_wholesale CHECK (wholesale_12_price IS NULL OR wholesale_12_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_pricelist_matrix_fabric
    ON public.pricelist_matrix (fabric_id);

DROP TRIGGER IF EXISTS trg_pricelist_matrix_updated_at ON public.pricelist_matrix;
CREATE TRIGGER trg_pricelist_matrix_updated_at
    BEFORE UPDATE ON public.pricelist_matrix
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE public.pricelist_matrix IS 'Harga satuan persis per bahan x ukuran x sablon pertama (pakaian + sablon) beserta harga grosir 12+.';

ALTER TABLE public.pricelist_matrix ENABLE ROW LEVEL SECURITY;

-- #########################################################
-- 5. master_extras
-- #########################################################

CREATE TABLE IF NOT EXISTS public.master_extras (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    group_type VARCHAR(40) NOT NULL,
    unit_price INTEGER NOT NULL,
    min_qty INTEGER NOT NULL DEFAULT 1,
    unit_label VARCHAR(64) NOT NULL DEFAULT 'pcs',
    die_cut_surcharge_per_100 INTEGER NULL,
    notes TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_master_extras_group CHECK (group_type IN ('packaging', 'merchandise')),
    CONSTRAINT chk_master_extras_price CHECK (unit_price >= 0),
    CONSTRAINT chk_master_extras_min_qty CHECK (min_qty >= 1),
    CONSTRAINT chk_master_extras_surcharge CHECK (
        die_cut_surcharge_per_100 IS NULL OR die_cut_surcharge_per_100 >= 0
    )
);

DROP TRIGGER IF EXISTS trg_master_extras_updated_at ON public.master_extras;
CREATE TRIGGER trg_master_extras_updated_at
    BEFORE UPDATE ON public.master_extras
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE public.master_extras IS 'Item tambahan opsional (kemasan & merchandise) yang bisa ditambahkan ke pesanan.';

ALTER TABLE public.master_extras ENABLE ROW LEVEL SECURITY;

-- #########################################################
-- 6. orders (dukungan Extra; order lama tetap valid)
-- #########################################################

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS extras_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS extras_total INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.orders.extras_json IS 'Snapshot item Extra pesanan (slug, nama, qty, harga satuan, subtotal).';
COMMENT ON COLUMN public.orders.extras_total IS 'Total seluruh Extra (sudah termasuk di subtotal_amount).';
