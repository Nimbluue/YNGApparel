-- =========================================================
-- MIGRASI 008  -  Konfigurasi Guardrailed Tata Letak Beranda
-- Dijalankan lewat:  npm run db:migrate  (jangan dijalankan manual)
-- Prasyarat       :  001_init.sql s.d. 007_category_collections.sql sudah terpasang.
--
-- RINGKASAN
--   1. Menambahkan kolom homepage_config JSONB NOT NULL DEFAULT '{}'::jsonb pada app_settings
--   2. Menambahkan komentar dokumentasi kolom
--   3. Menambahkan baris kunci 'homepage_config' secara idempoten (ON CONFLICT DO NOTHING)
-- =========================================================

ALTER TABLE app_settings
    ADD COLUMN IF NOT EXISTS homepage_config JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN app_settings.homepage_config IS 'Konfigurasi guardrailed tata letak dan kurasi Beranda publik (JSONB).';

INSERT INTO app_settings (setting_key, setting_value, description, homepage_config)
VALUES (
    'homepage_config',
    '{}',
    'Konfigurasi guardrailed tata letak dan kurasi Beranda publik (JSONB)',
    '{}'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;
