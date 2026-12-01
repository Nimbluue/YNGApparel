-- =========================================================
-- MIGRASI 007  -  Relasi Many-to-Many Kategori <-> Koleksi / Series
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 006_model_color_variants.sql sudah terpasang.
--
-- RINGKASAN
--   1. Tabel penghubung catalog_category_collections (category_id UUID, collection_id UUID)
--   2. Index koleksi, Row Level Security aktif tanpa policy publik
--   3. Backfill idempoten dari relasi eksisting garment_models serta seed awal pemetaan YNG
-- =========================================================

-- #########################################################
-- 1. TABEL catalog_category_collections
-- #########################################################

CREATE TABLE IF NOT EXISTS catalog_category_collections (
    category_id UUID NOT NULL REFERENCES catalog_categories(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    collection_id UUID NOT NULL REFERENCES catalog_collections(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (category_id, collection_id)
);

CREATE INDEX IF NOT EXISTS idx_catalog_category_collections_collection
    ON catalog_category_collections (collection_id);

ALTER TABLE public.catalog_category_collections ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE catalog_category_collections IS 'Relasi many-to-many koleksi/series yang tersedia pada masing-masing kategori pakaian.';

-- #########################################################
-- 2. BACKFILL IDEMPOTEN
-- #########################################################

-- Tahap A: Salin pasangan (category_id, collection_id) yang sudah tercatat pada model eksisting.
INSERT INTO catalog_category_collections (category_id, collection_id)
SELECT DISTINCT gm.category_id, gm.collection_id
FROM garment_models gm
WHERE gm.category_id IS NOT NULL
  AND gm.collection_id IS NOT NULL
ON CONFLICT (category_id, collection_id) DO NOTHING;

-- Tahap B: Pemetaan awal YNG (Christmas Collection hanya pada Hoodie bila belum ada di kategori lain).
WITH seed_pairs (category_slug, collection_slug) AS (
    VALUES
        ('t-shirt', 'basic-series'),
        ('t-shirt', 'basic-logo-series'),
        ('t-shirt', 'urban-collection'),
        ('t-shirt', 'japanese-series'),
        ('t-shirt', 'vintage-series'),
        ('t-shirt', 'yng-collection'),

        ('hoodie', 'basic-series'),
        ('hoodie', 'basic-logo-series'),
        ('hoodie', 'urban-collection'),
        ('hoodie', 'japanese-series'),
        ('hoodie', 'vintage-series'),
        ('hoodie', 'yng-collection'),
        ('hoodie', 'christmas-collection'),

        ('sweatshirt', 'basic-series'),
        ('sweatshirt', 'basic-logo-series'),
        ('sweatshirt', 'urban-collection'),
        ('sweatshirt', 'japanese-series'),
        ('sweatshirt', 'vintage-series'),
        ('sweatshirt', 'yng-collection')
)
INSERT INTO catalog_category_collections (category_id, collection_id)
SELECT c.id, col.id
FROM seed_pairs sp
INNER JOIN catalog_categories c ON c.slug = sp.category_slug
INNER JOIN catalog_collections col ON col.slug = sp.collection_slug
ON CONFLICT (category_id, collection_id) DO NOTHING;
