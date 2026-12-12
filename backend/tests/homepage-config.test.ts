import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import {
  DEFAULT_HOMEPAGE_CONFIG,
  USER_ROLE,
  type AppSettingKey,
  type HomepageConfigDto,
  type PublicCatalogConfigDto,
  type StoreSettingsDto,
} from '@yng/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  CatalogRepository,
  PricingLookupIds,
  PricingReferenceData,
} from '../src/models/catalogModel.js';
import type { AppSettingRow, MasterRepository } from '../src/models/masterModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { createRequireAuth, signAuthToken } = await import('../src/middleware/auth.js');
const { AppError, errorHandler, notFoundHandler } =
  await import('../src/middleware/errorHandler.js');
const { originCheck } = await import('../src/middleware/originCheck.js');
const { createAdminRouter } = await import('../src/routes/adminRoutes.js');
const { createPublicRouter } = await import('../src/routes/publicRoutes.js');
const { createAdminMasterService } = await import('../src/services/adminMasterService.js');
const { createCatalogService } = await import('../src/services/catalogService.js');

function createSettingsStore(initialHomepageConfig: unknown = {}) {
  const now = () => new Date().toISOString();

  const rows = new Map<AppSettingKey, AppSettingRow>([
    [
      'store_name',
      {
        setting_key: 'store_name',
        setting_value: 'YNG Apparel',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'admin_whatsapp',
      {
        setting_key: 'admin_whatsapp',
        setting_value: '6281234567890',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'dp_percent',
      { setting_key: 'dp_percent', setting_value: '70', description: null, updated_at: now() },
    ],
    [
      'dp_min_qty',
      { setting_key: 'dp_min_qty', setting_value: '12', description: null, updated_at: now() },
    ],
    [
      'initial_payment_due_hours',
      {
        setting_key: 'initial_payment_due_hours',
        setting_value: '24',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'auto_complete_days',
      {
        setting_key: 'auto_complete_days',
        setting_value: '7',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'dpi_ok_min',
      { setting_key: 'dpi_ok_min', setting_value: '150', description: null, updated_at: now() },
    ],
    [
      'dpi_warn_min',
      { setting_key: 'dpi_warn_min', setting_value: '100', description: null, updated_at: now() },
    ],
    [
      'max_design_file_mb',
      {
        setting_key: 'max_design_file_mb',
        setting_value: '20',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'signed_url_expiry_seconds',
      {
        setting_key: 'signed_url_expiry_seconds',
        setting_value: '3600',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'temp_upload_ttl_hours',
      {
        setting_key: 'temp_upload_ttl_hours',
        setting_value: '24',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'production_estimate_text',
      {
        setting_key: 'production_estimate_text',
        setting_value: '7-14 hari kerja',
        description: null,
        updated_at: now(),
      },
    ],
    [
      'homepage_config',
      {
        setting_key: 'homepage_config',
        setting_value: '{}',
        homepage_config: initialHomepageConfig,
        description: 'Konfigurasi Beranda',
        updated_at: now(),
      },
    ],
  ]);

  const notImplemented = async () => {
    throw new AppError('Not implemented in settings test mock.', 500);
  };

  const masterRepo: MasterRepository = {
    listCategories: async () => [],
    findCategoryById: async () => null,
    createCategory: notImplemented,
    updateCategory: async () => null,
    deactivateCategory: async () => null,
    hardDeleteCategory: async () => null,
    replaceCategoryCollections: async () => null,
    reorderCategories: async () => [],
    listCollections: async () => [],
    findCollectionById: async () => null,
    createCollection: notImplemented,
    updateCollection: async () => null,
    deactivateCollection: async () => null,
    hardDeleteCollection: async () => null,
    reorderCollections: async () => [],
    listModels: async () => ({
      models: [],
      fabricIdsByModel: new Map(),
      categoriesById: new Map(),
      collectionsById: new Map(),
      colorVariantsByModel: new Map(),
    }),
    findModelById: async () => null,
    findModelFabricIds: async () => [],
    createModel: notImplemented,
    updateModel: async () => null,
    deactivateModel: async () => null,
    hardDeleteModel: async () => null,
    replaceModelFabrics: async () => null,
    listModelColorVariants: async () => [],
    findModelColorVariantById: async () => null,
    createModelColorVariant: notImplemented,
    updateModelColorVariant: async () => null,
    deleteModelColorVariant: async () => null,
    reorderModelColorVariants: async () => [],
    listFabrics: async () => ({ fabrics: [], colorsByFabric: new Map() }),
    findFabricById: async () => null,
    createFabric: notImplemented,
    updateFabric: async () => null,
    deactivateFabric: async () => null,
    hardDeleteFabric: async () => null,
    listFabricColors: async () => [],
    findFabricColorById: async () => null,
    createFabricColor: notImplemented,
    updateFabricColor: async () => null,
    deactivateFabricColor: async () => null,
    hardDeleteFabricColor: async () => null,
    listSizes: async () => [],
    findSizeById: async () => null,
    createSize: notImplemented,
    updateSize: async () => null,
    deactivateSize: async () => null,
    hardDeleteSize: async () => null,
    listPrintSizes: async () => [],
    findPrintSizeById: async () => null,
    createPrintSize: notImplemented,
    updatePrintSize: async () => null,
    deactivatePrintSize: async () => null,
    hardDeletePrintSize: async () => null,
    listPaymentAccounts: async () => [],
    findPaymentAccountById: async () => null,
    createPaymentAccount: notImplemented,
    updatePaymentAccount: async () => null,
    deactivatePaymentAccount: async () => null,
    async listSettings() {
      return [...rows.values()]
        .sort((a, b) => a.setting_key.localeCompare(b.setting_key))
        .map((row) => ({ ...row }));
    },
    async updateSettingsAtomically(buildUpdates) {
      const snapshot = [...rows.values()]
        .sort((a, b) => a.setting_key.localeCompare(b.setting_key))
        .map((row) => ({ ...row }));
      const updates = buildUpdates(snapshot);

      for (const item of updates) {
        const existing = rows.get(item.key);
        if (item.key === 'homepage_config' && item.homepageConfig !== undefined) {
          rows.set('homepage_config', {
            setting_key: 'homepage_config',
            setting_value: '{}',
            homepage_config: structuredClone(item.homepageConfig),
            description: existing?.description ?? null,
            updated_at: now(),
          });
          continue;
        }
        if (existing) {
          rows.set(item.key, {
            ...existing,
            setting_value: item.value,
            updated_at: now(),
          });
        }
      }

      return [...rows.values()]
        .sort((a, b) => a.setting_key.localeCompare(b.setting_key))
        .map((row) => ({ ...row }));
    },
  };

  const catalogRepo: CatalogRepository = {
    listActiveCategories: async () => [],
    listActiveCollections: async () => [],
    listActiveModels: async () => ({
      models: [],
      fabricIdsByModel: new Map(),
      categoriesById: new Map(),
      collectionsById: new Map(),
      colorVariantsByModel: new Map(),
    }),
    findActiveModelDetailBySlug: async () => null,
    listActiveFabrics: async () => ({ fabrics: [], colorsByFabric: new Map() }),
    listActiveSizes: async () => [],
    listActivePrintSizes: async () => [],
    async listPublicSettings() {
      const publicKeys: AppSettingKey[] = [
        'store_name',
        'admin_whatsapp',
        'dp_percent',
        'dp_min_qty',
        'production_estimate_text',
        'max_design_file_mb',
        'homepage_config',
      ];
      return publicKeys
        .map((key) => rows.get(key))
        .filter((row): row is AppSettingRow => Boolean(row))
        .map((row) => ({ ...row }));
    },
    listActivePaymentAccounts: async () => [],
    async loadPricingReferenceData(_lookup: PricingLookupIds): Promise<PricingReferenceData> {
      return {
        modelsById: new Map(),
        fabricsById: new Map(),
        compatibleModelFabrics: new Set(),
        fabricColorsById: new Map(),
        sizesById: new Map(),
        printSizesById: new Map(),
        dpMinQty: 12,
        dpPercent: 70,
      };
    },
  };

  return {
    masterRepo,
    catalogRepo,
    setHomepageRaw(val: unknown) {
      rows.set('homepage_config', {
        setting_key: 'homepage_config',
        setting_value: '{}',
        homepage_config: val,
        description: 'Konfigurasi Beranda',
        updated_at: now(),
      });
    },
    deleteHomepageRow() {
      rows.delete('homepage_config');
    },
    setDpPercent(val: string) {
      const existing = rows.get('dp_percent');
      if (existing) {
        rows.set('dp_percent', { ...existing, setting_value: val, updated_at: now() });
      }
    },
  };
}

describe('Guardrailed Homepage Merchandising CMS (homepage_config)', () => {
  const ADMIN_UUID = '11111111-1111-4111-8111-111111111111';
  const USER_UUID = '22222222-2222-4222-8222-222222222222';

  const authUsers = new Map<string, AuthDbUserRow>([
    [
      ADMIN_UUID,
      {
        id: 1,
        user_uuid: ADMIN_UUID,
        role: USER_ROLE.SUPERADMIN,
        full_name: 'Superadmin Studio',
        email: 'admin@yngapparel.id',
        whatsapp: null,
        is_active: true,
        token_version: 0,
      },
    ],
    [
      USER_UUID,
      {
        id: 2,
        user_uuid: USER_UUID,
        role: USER_ROLE.USER,
        full_name: 'Pelanggan Biasa',
        email: 'user@gmail.com',
        whatsapp: '6281234567890',
        is_active: true,
        token_version: 0,
      },
    ],
  ]);

  let server: http.Server;
  let baseUrl: string;
  let adminCookie: string;
  let userCookie: string;
  let store: ReturnType<typeof createSettingsStore>;

  beforeAll(async () => {
    store = createSettingsStore({});

    const masterService = createAdminMasterService({
      masterRepo: store.masterRepo,
      catalogStorage: {
        upload: async (_b, p) => ({ id: 'id', path: p, fullPath: p }),
        remove: async () => [],
      },
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
    });

    const catalogService = createCatalogService({
      catalogRepo: store.catalogRepo,
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
    });

    const reqAuth = createRequireAuth(async (uuid) => authUsers.get(uuid) ?? null);
    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api', originCheck);
    app.use('/api', createPublicRouter({ catalogService }));
    app.use('/api/admin', createAdminRouter({ requireAuthMiddleware: reqAuth, masterService }));
    app.use(notFoundHandler);
    app.use(errorHandler);

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    adminCookie = `${env.cookieName}=${signAuthToken({
      userUuid: ADMIN_UUID,
      role: USER_ROLE.SUPERADMIN,
      tokenVersion: 0,
    })}`;
    userCookie = `${env.cookieName}=${signAuthToken({
      userUuid: USER_UUID,
      role: USER_ROLE.USER,
      tokenVersion: 0,
    })}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  beforeEach(() => {
    store.setHomepageRaw({});
    store.setDpPercent('70');
  });

  it('menyediakan fallback DEFAULT_HOMEPAGE_CONFIG saat homepage_config kosong atau belum ada di DB', async () => {
    // 1. Objek kosong {}
    const [adminRes, catalogRes, publicSettingsRes] = await Promise.all([
      fetch(`${baseUrl}/api/admin/settings`, { headers: { Cookie: adminCookie } }),
      fetch(`${baseUrl}/api/catalog/config`),
      fetch(`${baseUrl}/api/settings/public`),
    ]);

    expect(adminRes.status).toBe(200);
    expect(catalogRes.status).toBe(200);
    expect(publicSettingsRes.status).toBe(200);

    const adminJson = (await adminRes.json()) as { data: StoreSettingsDto };
    const catalogJson = (await catalogRes.json()) as { data: PublicCatalogConfigDto };
    const publicJson = (await publicSettingsRes.json()) as { data: PublicCatalogConfigDto };

    expect(adminJson.data.homepageConfig).toEqual(DEFAULT_HOMEPAGE_CONFIG);
    expect(catalogJson.data.homepageConfig).toEqual(DEFAULT_HOMEPAGE_CONFIG);
    expect(publicJson.data.homepageConfig).toEqual(DEFAULT_HOMEPAGE_CONFIG);

    // 2. Baris homepage_config belum ada sama sekali
    store.deleteHomepageRow();
    const missingRowPublic = await fetch(`${baseUrl}/api/settings/public`);
    expect(missingRowPublic.status).toBe(200);
    const missingJson = (await missingRowPublic.json()) as { data: PublicCatalogConfigDto };
    expect(missingJson.data.homepageConfig).toEqual(DEFAULT_HOMEPAGE_CONFIG);
  });

  it('menyimpan dan menyajikan homepageConfig lewat endpoint admin dan publik (Guest maupun USER)', async () => {
    const customConfig: HomepageConfigDto = {
      sections: [
        { id: 'hero', enabled: true },
        { id: 'studio_spotlight', enabled: true },
        { id: 'collection_chapters', enabled: true },
        { id: 'categories', enabled: true },
        { id: 'production_capabilities', enabled: true },
        { id: 'capsule_drops', enabled: false },
        { id: 'catalog_callout', enabled: true },
        { id: 'studio_process', enabled: true },
      ],
      hero: {
        mode: 'MANUAL',
        eyebrowId: 'YNG BATAM STUDIO',
        eyebrowEn: 'YNG BATAM STUDIO',
        headlineId: 'KUSTOM PRESISI SATUAN.',
        headlineEn: 'PRECISION CUSTOM APPAREL.',
        collectionSlugs: [
          'urban-collection',
          'basic-logo-series',
          'basic-series',
          'vintage-series',
          'yng-collection',
        ],
        coverModelSlugs: {
          'urban-collection': 'boxy-heavyweight-tee',
        },
      },
      categories: {
        mode: 'MANUAL',
        categorySlugs: ['hoodie', 't-shirt', 'sweatshirt'],
        coverModelSlugs: {
          hoodie: 'fleece-hoodie-oversized',
        },
      },
      collectionChapters: {
        mode: 'MANUAL',
        collectionSlugs: [
          'basic-series',
          'basic-logo-series',
          'urban-collection',
          'japanese-series',
          'vintage-series',
          'yng-collection',
        ],
        coverModelSlugs: {
          'basic-series': 'essential-tee-24s',
        },
      },
      studioSpotlight: {
        titleId: 'Kurasi Pilihan Studio',
        titleEn: 'Studio Spotlight',
        subtitleId: 'Siluet unggulan lintas seri produksi.',
        subtitleEn: 'Featured silhouettes across series.',
        displayMode: 'GRID_4_COL',
        cardLimit: 8,
        curatedModelSlugs: ['boxy-heavyweight-tee', 'fleece-hoodie-oversized'],
      },
      capsuleDrops: {
        titleId: 'Rilis Kapsul Studio',
        titleEn: 'Studio Capsule Drops',
      },
      catalogCallout: {
        titleId: 'Jelajahi Seluruh Siluet Studio',
        titleEn: 'Explore Every Studio Silhouette',
        subtitleId: 'Bandingkan gramasi bahan, ukuran sablon, dan estimasi harga transparan.',
        subtitleEn: 'Compare fabric GSM, print dimensions, and transparent pricing.',
      },
    };

    // USER biasa ditolak 403
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: userCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: customConfig }),
    });
    expect(forbiddenRes.status).toBe(403);

    // ADMIN menyimpan homepageConfig
    const saveRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: customConfig }),
    });
    expect(saveRes.status).toBe(200);
    const savedJson = (await saveRes.json()) as { data: StoreSettingsDto };
    expect(savedJson.data.homepageConfig).toEqual(customConfig);

    // Guest & USER dapat membaca via GET /api/settings/public dan /api/catalog/config
    const [guestRes, userRes] = await Promise.all([
      fetch(`${baseUrl}/api/settings/public`),
      fetch(`${baseUrl}/api/catalog/config`, { headers: { Cookie: userCookie } }),
    ]);
    expect(guestRes.status).toBe(200);
    expect(userRes.status).toBe(200);
    const guestJson = (await guestRes.json()) as { data: PublicCatalogConfigDto };
    const userJson = (await userRes.json()) as { data: PublicCatalogConfigDto };
    expect(guestJson.data.homepageConfig).toEqual(customConfig);
    expect(userJson.data.homepageConfig).toEqual(customConfig);
  });

  it('memaksa hero selalu di indeks 0 dengan enabled: true serta melengkapi & mendeduplikasi seksi', async () => {
    const skewedConfig: HomepageConfigDto = {
      ...DEFAULT_HOMEPAGE_CONFIG,
      sections: [
        { id: 'categories', enabled: true },
        { id: 'hero', enabled: false },
        { id: 'categories', enabled: false },
        { id: 'studio_process', enabled: false },
      ],
    };

    const res = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: skewedConfig }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: StoreSettingsDto };

    expect(body.data.homepageConfig.sections).toEqual([
      { id: 'hero', enabled: true },
      { id: 'categories', enabled: true },
      { id: 'studio_process', enabled: false },
      { id: 'studio_spotlight', enabled: true },
      { id: 'collection_chapters', enabled: true },
      { id: 'production_capabilities', enabled: true },
      { id: 'capsule_drops', enabled: true },
      { id: 'catalog_callout', enabled: true },
    ]);
  });

  it('menolak 400 bila melebihi batas karakter teks atau batas jumlah koleksi/kategori tanpa mengubah state', async () => {
    const validBaseline = structuredClone(DEFAULT_HOMEPAGE_CONFIG);
    validBaseline.hero.eyebrowId = 'BASELINE';
    await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: validBaseline }),
    });

    const invalidCases: Array<{ label: string; mutate: (cfg: HomepageConfigDto) => void }> = [
      {
        label: 'eyebrowId > 32',
        mutate: (cfg) => {
          cfg.hero.eyebrowId = 'A'.repeat(33);
        },
      },
      {
        label: 'headlineEn > 42',
        mutate: (cfg) => {
          cfg.hero.headlineEn = 'B'.repeat(43);
        },
      },
      {
        label: 'capsuleDrops.titleId > 64',
        mutate: (cfg) => {
          cfg.capsuleDrops.titleId = 'K'.repeat(65);
        },
      },
      {
        label: 'capsuleDrops.titleEn > 64',
        mutate: (cfg) => {
          cfg.capsuleDrops.titleEn = 'L'.repeat(65);
        },
      },
      {
        label: 'catalogCallout.titleId > 64',
        mutate: (cfg) => {
          cfg.catalogCallout.titleId = 'C'.repeat(65);
        },
      },
      {
        label: 'catalogCallout.subtitleEn > 140',
        mutate: (cfg) => {
          cfg.catalogCallout.subtitleEn = 'D'.repeat(141);
        },
      },
      {
        label: 'hero.collectionSlugs > 5',
        mutate: (cfg) => {
          cfg.hero.mode = 'MANUAL';
          cfg.hero.collectionSlugs = ['s1', 's2', 's3', 's4', 's5', 's6'];
        },
      },
      {
        label: 'categories.categorySlugs > 3',
        mutate: (cfg) => {
          cfg.categories.mode = 'MANUAL';
          cfg.categories.categorySlugs = ['c1', 'c2', 'c3', 'c4'];
        },
      },
      {
        label: 'collectionChapters.collectionSlugs > 6',
        mutate: (cfg) => {
          cfg.collectionChapters.mode = 'MANUAL';
          cfg.collectionChapters.collectionSlugs = [
            'ch1',
            'ch2',
            'ch3',
            'ch4',
            'ch5',
            'ch6',
            'ch7',
          ];
        },
      },
    ];

    for (const testCase of invalidCases) {
      const payload = structuredClone(DEFAULT_HOMEPAGE_CONFIG);
      testCase.mutate(payload);

      const res = await fetch(`${baseUrl}/api/admin/settings`, {
        method: 'PUT',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ homepageConfig: payload }),
      });
      expect(res.status, `Harus 400 untuk kasus: ${testCase.label}`).toBe(400);
    }

    // Pastikan baseline tetap utuh
    const verifyRes = await fetch(`${baseUrl}/api/settings/public`);
    const verifyJson = (await verifyRes.json()) as { data: PublicCatalogConfigDto };
    expect(verifyJson.data.homepageConfig.hero.eyebrowId).toBe('BASELINE');
  });

  it('menjaga kompatibilitas update parsial operasional dan homepageConfig secara independen', async () => {
    const customConfig: HomepageConfigDto = {
      ...DEFAULT_HOMEPAGE_CONFIG,
      hero: {
        ...DEFAULT_HOMEPAGE_CONFIG.hero,
        headlineId: 'SERI KHUSUS STUDIO',
      },
    };

    const res1 = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: customConfig }),
    });
    expect(res1.status).toBe(200);

    // Update hanya dp_percent tanpa mengirim homepageConfig
    const res2 = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dp_percent: 65 }),
    });
    expect(res2.status).toBe(200);
    const json2 = (await res2.json()) as { data: StoreSettingsDto };
    expect(json2.data.settings.dp_percent).toBe(65);
    expect(json2.data.homepageConfig.hero.headlineId).toBe('SERI KHUSUS STUDIO');
  });

  it('menjaga kompatibilitas mundur terhadap JSON lama tanpa key capsuleDrops di DB maupun payload PUT', async () => {
    store.setHomepageRaw({
      sections: DEFAULT_HOMEPAGE_CONFIG.sections,
      hero: {
        mode: 'MANUAL',
        eyebrowId: 'EDISI LAMA',
        eyebrowEn: 'LEGACY EDITION',
        headlineId: 'TANPA CAPSULE KEY',
        headlineEn: 'WITHOUT CAPSULE KEY',
        collectionSlugs: ['basic-series'],
        coverModelSlugs: {},
      },
      categories: DEFAULT_HOMEPAGE_CONFIG.categories,
      collectionChapters: DEFAULT_HOMEPAGE_CONFIG.collectionChapters,
      catalogCallout: DEFAULT_HOMEPAGE_CONFIG.catalogCallout,
    });

    const [adminRead, publicRead] = await Promise.all([
      fetch(`${baseUrl}/api/admin/settings`, { headers: { Cookie: adminCookie } }),
      fetch(`${baseUrl}/api/settings/public`),
    ]);
    expect(adminRead.status).toBe(200);
    expect(publicRead.status).toBe(200);

    const adminData = (await adminRead.json()) as { data: StoreSettingsDto };
    const publicData = (await publicRead.json()) as { data: PublicCatalogConfigDto };
    expect(adminData.data.homepageConfig.capsuleDrops).toEqual({ titleId: '', titleEn: '' });
    expect(publicData.data.homepageConfig.capsuleDrops).toEqual({ titleId: '', titleEn: '' });

    // Payload PUT lama tanpa key capsuleDrops juga diterima 200
    const { capsuleDrops: _omitted, ...legacyPayload } = DEFAULT_HOMEPAGE_CONFIG;
    void _omitted;
    const putLegacyRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homepageConfig: {
          ...legacyPayload,
          hero: { ...legacyPayload.hero, headlineId: 'LEGACY PUT OK' },
        },
      }),
    });
    expect(putLegacyRes.status).toBe(200);
    const putLegacyJson = (await putLegacyRes.json()) as { data: StoreSettingsDto };
    expect(putLegacyJson.data.homepageConfig.hero.headlineId).toBe('LEGACY PUT OK');
    expect(putLegacyJson.data.homepageConfig.capsuleDrops).toEqual({ titleId: '', titleEn: '' });
  });

  it('menyimpan dan menyajikan chapterDisplayConfigs (runwayLimit 4/6/8/12 + curatedVariantIds) secara backward-compatible', async () => {
    const withDisplayConfigs: HomepageConfigDto = {
      ...DEFAULT_HOMEPAGE_CONFIG,
      collectionChapters: {
        mode: 'MANUAL',
        collectionSlugs: ['basic-series', 'urban-collection'],
        coverModelSlugs: { 'basic-series': 'essential-tee-24s' },
        chapterDisplayConfigs: {
          'basic-series': {
            displayMode: 'HORIZONTAL_RUNWAY',
            runwayLimit: 8,
            curatedModelSlugs: ['essential-tee-24s', 'heavyweight-tee'],
            curatedVariantIds: ['var-black', 'var-ivory', 'var-olive'],
          },
          'urban-collection': {
            displayMode: 'GRID_50_50',
            runwayLimit: 12,
            curatedModelSlugs: ['boxy-heavyweight-tee'],
          },
        },
      },
    };

    const saveRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ homepageConfig: withDisplayConfigs }),
    });
    expect(saveRes.status).toBe(200);
    const savedJson = (await saveRes.json()) as { data: StoreSettingsDto };
    expect(savedJson.data.homepageConfig.collectionChapters.chapterDisplayConfigs).toEqual(
      withDisplayConfigs.collectionChapters.chapterDisplayConfigs
    );

    const [publicRes, catalogRes] = await Promise.all([
      fetch(`${baseUrl}/api/settings/public`),
      fetch(`${baseUrl}/api/catalog/config`),
    ]);
    expect(publicRes.status).toBe(200);
    expect(catalogRes.status).toBe(200);
    const publicJson = (await publicRes.json()) as { data: PublicCatalogConfigDto };
    const catalogJson = (await catalogRes.json()) as { data: PublicCatalogConfigDto };
    expect(publicJson.data.homepageConfig.collectionChapters.chapterDisplayConfigs).toEqual(
      withDisplayConfigs.collectionChapters.chapterDisplayConfigs
    );
    expect(catalogJson.data.homepageConfig.collectionChapters.chapterDisplayConfigs).toEqual(
      withDisplayConfigs.collectionChapters.chapterDisplayConfigs
    );
  });

  it('mengonversi payload lama runwayLimit: 5 dan 6 seksi tanpa studioSpotlight/production_capabilities secara backward-compatible', async () => {
    // 1. Data JSON lama di DB (6 seksi + runwayLimit: 5 + tanpa studioSpotlight)
    store.setHomepageRaw({
      sections: [
        { id: 'hero', enabled: true },
        { id: 'categories', enabled: true },
        { id: 'collection_chapters', enabled: true },
        { id: 'capsule_drops', enabled: true },
        { id: 'catalog_callout', enabled: true },
        { id: 'studio_process', enabled: false },
      ],
      hero: DEFAULT_HOMEPAGE_CONFIG.hero,
      categories: DEFAULT_HOMEPAGE_CONFIG.categories,
      collectionChapters: {
        mode: 'MANUAL',
        collectionSlugs: ['basic-series'],
        coverModelSlugs: {},
        chapterDisplayConfigs: {
          'basic-series': {
            displayMode: 'HORIZONTAL_RUNWAY',
            runwayLimit: 5,
            curatedModelSlugs: ['essential-tee-24s'],
          },
        },
      },
      capsuleDrops: DEFAULT_HOMEPAGE_CONFIG.capsuleDrops,
      catalogCallout: DEFAULT_HOMEPAGE_CONFIG.catalogCallout,
    });

    const readLegacyRes = await fetch(`${baseUrl}/api/catalog/config`);
    expect(readLegacyRes.status).toBe(200);
    const legacyJson = (await readLegacyRes.json()) as { data: PublicCatalogConfigDto };
    expect(legacyJson.data.homepageConfig.sections).toEqual([
      { id: 'hero', enabled: true },
      { id: 'categories', enabled: true },
      { id: 'collection_chapters', enabled: true },
      { id: 'capsule_drops', enabled: true },
      { id: 'catalog_callout', enabled: true },
      { id: 'studio_process', enabled: false },
      { id: 'studio_spotlight', enabled: true },
      { id: 'production_capabilities', enabled: true },
    ]);
    expect(
      legacyJson.data.homepageConfig.collectionChapters.chapterDisplayConfigs?.['basic-series']
        ?.runwayLimit
    ).toBe(6);
    expect(legacyJson.data.homepageConfig.studioSpotlight).toEqual(
      DEFAULT_HOMEPAGE_CONFIG.studioSpotlight
    );

    // 2. Payload PUT lama dengan runwayLimit: 5 & tanpa studioSpotlight tetap diterima 200
    const { studioSpotlight: _omitSpot, ...legacyPutBody } = DEFAULT_HOMEPAGE_CONFIG;
    void _omitSpot;
    const putLegacyRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homepageConfig: {
          ...legacyPutBody,
          collectionChapters: {
            mode: 'MANUAL',
            collectionSlugs: ['basic-series'],
            coverModelSlugs: {},
            chapterDisplayConfigs: {
              'basic-series': {
                displayMode: 'HORIZONTAL_RUNWAY',
                runwayLimit: 5,
                curatedModelSlugs: [],
              },
            },
          },
        },
      }),
    });
    expect(putLegacyRes.status).toBe(200);
    const putLegacyJson = (await putLegacyRes.json()) as { data: StoreSettingsDto };
    expect(
      putLegacyJson.data.homepageConfig.collectionChapters.chapterDisplayConfigs?.['basic-series']
        ?.runwayLimit
    ).toBe(6);
    expect(putLegacyJson.data.homepageConfig.studioSpotlight).toEqual(
      DEFAULT_HOMEPAGE_CONFIG.studioSpotlight
    );
  });

  it('memvalidasi studioSpotlight dan menolak 400 jika melewati batas judul/subjudul/jumlah model', async () => {
    const validRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homepageConfig: {
          ...DEFAULT_HOMEPAGE_CONFIG,
          sections: DEFAULT_HOMEPAGE_CONFIG.sections.map((s) =>
            s.id === 'production_capabilities' ? { ...s, enabled: false } : s
          ),
          studioSpotlight: {
            titleId: 'Kurasi Pilihan Studio',
            titleEn: 'Studio Spotlight',
            subtitleId: 'Campuran terbaik.',
            subtitleEn: 'Top curated mix.',
            displayMode: 'HORIZONTAL_RUNWAY',
            cardLimit: 12,
            curatedModelSlugs: ['m-1', 'm-2', 'm-3', 'm-4'],
          },
        },
      }),
    });
    expect(validRes.status).toBe(200);
    const validJson = (await validRes.json()) as { data: StoreSettingsDto };
    expect(
      validJson.data.homepageConfig.sections.find((s) => s.id === 'production_capabilities')
        ?.enabled
    ).toBe(false);
    expect(validJson.data.homepageConfig.studioSpotlight.cardLimit).toBe(12);

    const badTitleRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homepageConfig: {
          ...DEFAULT_HOMEPAGE_CONFIG,
          studioSpotlight: {
            ...DEFAULT_HOMEPAGE_CONFIG.studioSpotlight,
            titleId: 'X'.repeat(65),
          },
        },
      }),
    });
    expect(badTitleRes.status).toBe(400);

    const badModelsRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homepageConfig: {
          ...DEFAULT_HOMEPAGE_CONFIG,
          studioSpotlight: {
            ...DEFAULT_HOMEPAGE_CONFIG.studioSpotlight,
            curatedModelSlugs: Array.from({ length: 13 }, (_, idx) => `model-${idx + 1}`),
          },
        },
      }),
    });
    expect(badModelsRes.status).toBe(400);
  });

  it('memiliki file migrasi idempoten 008_homepage_config.sql pada backend/db/migrations', async () => {
    const migrationPath = path.resolve(
      process.cwd(),
      'db',
      'migrations',
      '008_homepage_config.sql'
    );
    const sql = await fs.readFile(migrationPath, 'utf8');
    expect(sql).toContain('ALTER TABLE app_settings');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS homepage_config JSONB');
    expect(sql).toContain('ON CONFLICT (setting_key) DO NOTHING');
  });
});
