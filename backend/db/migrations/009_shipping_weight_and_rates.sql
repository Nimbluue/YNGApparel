-- =========================================================
-- MIGRASI 009  -  Berat Produk, Tarif Zona Pengiriman, & Self-Pickup
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 008_homepage_config.sql sudah terpasang.
--
-- RINGKASAN
--   1. Menambahkan kolom weight_gram pada garment_models beserta constraint & backfill
--   2. Menambahkan kolom shipping_method, shipping_etd, dan total_weight_gram pada orders
--   3. Memperbarui constraint chk_orders_dp_amount agar skema FULL 1x bayar mencakup ongkir
--   4. Menambahkan kolom shipping_config JSONB pada app_settings dan seed konfigurasi default
-- =========================================================

BEGIN;

-- ---------------------------------------------------------
-- 1. MASTER BERAT PRODUK (garment_models)
-- ---------------------------------------------------------
ALTER TABLE garment_models
    ADD COLUMN IF NOT EXISTS weight_gram INTEGER NOT NULL DEFAULT 250;

ALTER TABLE garment_models
    DROP CONSTRAINT IF EXISTS chk_gm_weight_gram;

ALTER TABLE garment_models
    ADD CONSTRAINT chk_gm_weight_gram CHECK (weight_gram >= 50 AND weight_gram <= 10000);

COMMENT ON COLUMN garment_models.weight_gram IS 'Berat rata-rata produk jadi per pcs dalam gram (50 - 10.000 gram).';

UPDATE garment_models
SET weight_gram = CASE
    WHEN LOWER(name) LIKE '%hoodie%' OR LOWER(name) LIKE '%jacket%' OR LOWER(name) LIKE '%jaket%'
      OR LOWER(slug) LIKE '%hoodie%' OR LOWER(slug) LIKE '%jacket%' OR LOWER(slug) LIKE '%jaket%'
        THEN 600
    WHEN LOWER(name) LIKE '%crewneck%' OR LOWER(name) LIKE '%sweatshirt%'
      OR LOWER(slug) LIKE '%crewneck%' OR LOWER(slug) LIKE '%sweatshirt%'
        THEN 500
    WHEN LOWER(name) LIKE '%polo%' OR LOWER(name) LIKE '%kemeja%'
      OR LOWER(slug) LIKE '%polo%' OR LOWER(slug) LIKE '%kemeja%'
        THEN 300
    WHEN LOWER(name) LIKE '%panjang%' OR LOWER(name) LIKE '%long%'
      OR LOWER(slug) LIKE '%panjang%' OR LOWER(slug) LIKE '%long%'
        THEN 280
    ELSE 250
END
WHERE weight_gram = 250;

-- ---------------------------------------------------------
-- 2. PENGIRIMAN & BERAT ORDER (orders)
-- Catatan: shipping_cost, shipping_courier, dan shipping_service sudah ada di 001_init.sql
-- ---------------------------------------------------------
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS shipping_method VARCHAR(20) NOT NULL DEFAULT 'COURIER',
    ADD COLUMN IF NOT EXISTS shipping_etd VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS total_weight_gram INTEGER NOT NULL DEFAULT 0;

ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS chk_orders_shipping_method;

ALTER TABLE orders
    ADD CONSTRAINT chk_orders_shipping_method CHECK (shipping_method IN ('COURIER', 'PICKUP'));

ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS chk_orders_total_weight_gram;

ALTER TABLE orders
    ADD CONSTRAINT chk_orders_total_weight_gram CHECK (total_weight_gram >= 0);

COMMENT ON COLUMN orders.shipping_method IS 'Metode pengiriman order: COURIER (ekspedisi) atau PICKUP (ambil di workshop).';
COMMENT ON COLUMN orders.shipping_etd IS 'Estimasi waktu pengiriman atau pengambilan yang dikunci saat checkout.';
COMMENT ON COLUMN orders.total_weight_gram IS 'Total estimasi berat pesanan (produk + kemasan) dalam gram.';

UPDATE orders
SET
    shipping_method = 'PICKUP',
    shipping_courier = COALESCE(shipping_courier, 'PICKUP'),
    shipping_service = COALESCE(shipping_service, 'SELF_PICKUP'),
    shipping_etd = COALESCE(shipping_etd, 'Ambil di Workshop')
WHERE fulfillment_type = 'PICKUP';

-- Pastikan skema FULL (1x bayar termasuk ongkir) valid terhadap constraint DP/tagihan awal
ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS chk_orders_dp_amount;

ALTER TABLE orders
    ADD CONSTRAINT chk_orders_dp_amount CHECK (dp_required_amount <= subtotal_amount - discount_amount + shipping_cost);

-- ---------------------------------------------------------
-- 3. KONFIGURASI PENGIRIMAN & TARIF ZONA (app_settings)
-- ---------------------------------------------------------
ALTER TABLE app_settings
    ADD COLUMN IF NOT EXISTS shipping_config JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN app_settings.shipping_config IS 'Konfigurasi asal pengiriman, berat kemasan, opsi ambil di workshop, dan tabel tarif zona provinsi (JSONB).';

INSERT INTO app_settings (setting_key, setting_value, description, shipping_config)
VALUES (
    'shipping_config',
    '{}',
    'Konfigurasi pengiriman, berat kemasan, self-pickup, dan tarif zona per provinsi (JSONB)',
    '{
      "originLabel": "Batam (Workshop YNG Apparel)",
      "originCityId": null,
      "packagingWeightGram": 150,
      "enablePickup": true,
      "pickupAddress": "Workshop YNG Apparel, Batam, Kepulauan Riau",
      "pickupHours": "Senin - Sabtu, 09.00 - 17.00 WIB",
      "defaultRatePerKg": 32000,
      "zoneRates": [
        { "provinceId": "21", "provinceName": "Kepulauan Riau", "regRatePerKg": 12000, "expressRatePerKg": 22000, "etdReg": "1-2 hari", "etdExpress": "1 hari" },
        { "provinceId": "14", "provinceName": "Riau", "regRatePerKg": 19000, "expressRatePerKg": 31000, "etdReg": "2-3 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "12", "provinceName": "Sumatera Utara", "regRatePerKg": 24000, "expressRatePerKg": 38000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "13", "provinceName": "Sumatera Barat", "regRatePerKg": 23000, "expressRatePerKg": 36000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "16", "provinceName": "Sumatera Selatan", "regRatePerKg": 23000, "expressRatePerKg": 37000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "18", "provinceName": "Lampung", "regRatePerKg": 24000, "expressRatePerKg": 38000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "31", "provinceName": "DKI Jakarta", "regRatePerKg": 22000, "expressRatePerKg": 35000, "etdReg": "2-3 hari", "etdExpress": "1 hari" },
        { "provinceId": "32", "provinceName": "Jawa Barat", "regRatePerKg": 24000, "expressRatePerKg": 38000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "36", "provinceName": "Banten", "regRatePerKg": 24000, "expressRatePerKg": 38000, "etdReg": "2-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "33", "provinceName": "Jawa Tengah", "regRatePerKg": 26000, "expressRatePerKg": 42000, "etdReg": "3-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "34", "provinceName": "DI Yogyakarta", "regRatePerKg": 26000, "expressRatePerKg": 42000, "etdReg": "3-4 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "35", "provinceName": "Jawa Timur", "regRatePerKg": 28000, "expressRatePerKg": 45000, "etdReg": "3-5 hari", "etdExpress": "1-2 hari" },
        { "provinceId": "51", "provinceName": "Bali", "regRatePerKg": 32000, "expressRatePerKg": 50000, "etdReg": "3-5 hari", "etdExpress": "2 hari" },
        { "provinceId": "61", "provinceName": "Kalimantan Barat", "regRatePerKg": 30000, "expressRatePerKg": 48000, "etdReg": "3-5 hari", "etdExpress": "2 hari" },
        { "provinceId": "64", "provinceName": "Kalimantan Timur", "regRatePerKg": 36000, "expressRatePerKg": 56000, "etdReg": "4-6 hari", "etdExpress": "2-3 hari" },
        { "provinceId": "73", "provinceName": "Sulawesi Selatan", "regRatePerKg": 38000, "expressRatePerKg": 58000, "etdReg": "4-6 hari", "etdExpress": "2-3 hari" },
        { "provinceId": "94", "provinceName": "Papua", "regRatePerKg": 65000, "expressRatePerKg": 95000, "etdReg": "6-10 hari", "etdExpress": "3-5 hari" }
      ]
    }'::jsonb
)
ON CONFLICT (setting_key) DO UPDATE
SET shipping_config = CASE
    WHEN app_settings.shipping_config = '{}'::jsonb OR app_settings.shipping_config IS NULL
        THEN EXCLUDED.shipping_config
    ELSE app_settings.shipping_config
END;

COMMIT;
