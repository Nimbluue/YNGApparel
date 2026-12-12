import { randomUUID } from 'node:crypto';
import {
  COLLECTION_STATUS,
  MODEL_COLOR_MODE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PRINT_POSITION,
  USER_ROLE,
  type HomepageConfigDto,
  type PublicCatalogCategoryDto,
  type PublicCatalogCollectionDto,
  type PublicCatalogConfigDto,
  type PublicGarmentModelDto,
  type PublicModelDetailDto,
  type PublicPaymentAccountDto,
  type PricingQuoteResponseDto,
  type UserRole,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CatalogRepository,
  PricingLookupIds,
  PricingReferenceData,
} from '../src/models/catalogModel.js';
import type {
  AppSettingRow,
  CatalogCategoryRow,
  CatalogCollectionRow,
  FabricColorRow,
  FabricRow,
  GarmentModelRow,
  ModelColorVariantRow,
  PaymentAccountRow,
  PrintSizeRow,
  SizeRow,
} from '../src/models/masterModel.js';
import type {
  CreateCustomerUserInput,
  UpdateUnverifiedCustomerInput,
  UserRepository,
} from '../src/models/userModel.js';
import type {
  AuthTokenRepository,
  EmailVerificationOtpRow,
  PasswordResetTokenRow,
} from '../src/models/authTokenModel.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { BCRYPT_SALT_ROUNDS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { createGraphQLTestApp } = await import('../src/graphql/index.js');
const { JSONObjectScalar } = await import('../src/graphql/scalars.js');
const { createAuthService } = await import('../src/services/authService.js');
const { NOOP_AUTH_EMAIL_SENDER } = await import('../src/services/emailService.js');
const { createCatalogService } = await import('../src/services/catalogService.js');
const { createPricingService } = await import('../src/services/pricingService.js');

interface StoredUser extends AuthDbUserWithPasswordRow {
  role: UserRole;
}

function createInMemoryUserRepo(seedUsers: StoredUser[]) {
  const usersById = new Map<number, StoredUser>();
  let nextId = 1;

  for (const seed of seedUsers) {
    usersById.set(seed.id, { ...seed });
    if (seed.id >= nextId) {
      nextId = seed.id + 1;
    }
  }

  const repo: UserRepository = {
    async findByEmail(emailLower: string): Promise<AuthDbUserWithPasswordRow | null> {
      for (const user of usersById.values()) {
        if (user.email.toLowerCase() === emailLower.toLowerCase()) {
          return { ...user };
        }
      }
      return null;
    },

    async findByGoogleSub(): Promise<AuthDbUserWithPasswordRow | null> {
      return null;
    },

    async findById(id: number): Promise<AuthDbUserWithPasswordRow | null> {
      const user = usersById.get(id);
      return user ? { ...user } : null;
    },

    async findByUuid(userUuid: string): Promise<AuthDbUserRow | null> {
      for (const user of usersById.values()) {
        if (user.user_uuid === userUuid) {
          return {
            id: user.id,
            user_uuid: user.user_uuid,
            role: user.role,
            full_name: user.full_name,
            email: user.email,
            whatsapp: user.whatsapp,
            is_active: user.is_active,
            token_version: user.token_version,
          };
        }
      }
      return null;
    },

    async createCustomer(input: CreateCustomerUserInput): Promise<AuthDbUserRow> {
      const created: StoredUser = {
        id: nextId++,
        user_uuid: randomUUID(),
        role: USER_ROLE.USER,
        full_name: input.fullName,
        email: input.email.toLowerCase(),
        whatsapp: input.whatsapp,
        password_hash: input.passwordHash,
        is_active: true,
        token_version: 0,
        email_verified_at: null,
        last_login_at: null,
      };
      usersById.set(created.id, created);
      return {
        id: created.id,
        user_uuid: created.user_uuid,
        role: created.role,
        full_name: created.full_name,
        email: created.email,
        whatsapp: created.whatsapp,
        is_active: created.is_active,
        token_version: created.token_version,
        email_verified_at: created.email_verified_at,
      };
    },

    async createGoogleCustomer(): Promise<AuthDbUserRow> {
      throw new Error('not needed');
    },

    async linkGoogleAccount(): Promise<AuthDbUserRow | null> {
      return null;
    },

    async updateUnverifiedCustomer(
      id: number,
      input: UpdateUnverifiedCustomerInput
    ): Promise<AuthDbUserRow | null> {
      const user = usersById.get(id);
      if (!user || !user.is_active || user.email_verified_at !== null) {
        return null;
      }
      user.full_name = input.fullName;
      user.whatsapp = input.whatsapp;
      user.password_hash = input.passwordHash;
      return {
        id: user.id,
        user_uuid: user.user_uuid,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        whatsapp: user.whatsapp,
        is_active: user.is_active,
        token_version: user.token_version,
        email_verified_at: user.email_verified_at,
      };
    },

    async markEmailVerified(id: number): Promise<AuthDbUserRow | null> {
      const user = usersById.get(id);
      if (!user || !user.is_active) {
        return null;
      }
      user.email_verified_at = user.email_verified_at ?? new Date().toISOString();
      user.last_login_at = new Date().toISOString();
      return {
        id: user.id,
        user_uuid: user.user_uuid,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        whatsapp: user.whatsapp,
        is_active: user.is_active,
        token_version: user.token_version,
        email_verified_at: user.email_verified_at,
      };
    },

    async updateLastLoginAt(id: number): Promise<void> {
      const user = usersById.get(id);
      if (user) {
        user.last_login_at = new Date().toISOString();
      }
    },

    async updatePasswordAndBumpTokenVersion(
      id: number,
      newPasswordHash: string
    ): Promise<AuthDbUserRow | null> {
      const user = usersById.get(id);
      if (!user || !user.is_active) {
        return null;
      }
      user.password_hash = newPasswordHash;
      user.token_version += 1;
      return {
        id: user.id,
        user_uuid: user.user_uuid,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        whatsapp: user.whatsapp,
        is_active: user.is_active,
        token_version: user.token_version,
      };
    },
  };

  return { repo, usersById };
}

function createInMemoryAuthTokenRepo(usersById: Map<number, StoredUser>): AuthTokenRepository {
  const otps: EmailVerificationOtpRow[] = [];
  const resetTokens: PasswordResetTokenRow[] = [];
  let seq = 1;

  return {
    async getLatestOtpByEmail(emailLower) {
      return otps.find((row) => row.email.toLowerCase() === emailLower.toLowerCase()) ?? null;
    },
    async countRecentOtpsByEmail(emailLower, since) {
      return otps.filter(
        (row) =>
          row.email.toLowerCase() === emailLower.toLowerCase() &&
          new Date(row.created_at).getTime() >= since.getTime()
      ).length;
    },
    async createOtp(input) {
      const nowIso = new Date().toISOString();
      for (const row of otps) {
        if (row.user_id === input.userId && row.consumed_at === null) {
          row.consumed_at = nowIso;
        }
      }
      const created: EmailVerificationOtpRow = {
        id: seq++,
        user_id: input.userId,
        email: input.email.toLowerCase(),
        otp_hash: input.otpHash,
        attempts: 0,
        max_attempts: input.maxAttempts,
        expires_at: input.expiresAt.toISOString(),
        consumed_at: null,
        created_at: nowIso,
      };
      otps.unshift(created);
      return { ...created };
    },
    async findActiveOtpByEmail(emailLower) {
      return (
        otps.find(
          (row) => row.email.toLowerCase() === emailLower.toLowerCase() && row.consumed_at === null
        ) ?? null
      );
    },
    async incrementOtpAttempts(otpId) {
      const row = otps.find((item) => item.id === otpId && item.consumed_at === null);
      if (!row) return null;
      row.attempts += 1;
      if (row.attempts >= row.max_attempts) {
        row.consumed_at = new Date().toISOString();
      }
      return { ...row };
    },
    async consumeOtpAndVerifyUserAtomic(otpId, userId) {
      const row = otps.find((item) => item.id === otpId && item.user_id === userId);
      if (!row || row.consumed_at !== null) return null;
      row.consumed_at = new Date().toISOString();
      const user = usersById.get(userId);
      if (!user || !user.is_active) return null;
      user.email_verified_at = user.email_verified_at ?? new Date().toISOString();
      user.last_login_at = new Date().toISOString();
      return { ...user };
    },
    async getLatestPasswordResetByUser(userId) {
      return resetTokens.find((row) => row.user_id === userId) ?? null;
    },
    async countRecentPasswordResetsByUser(userId, since) {
      return resetTokens.filter(
        (row) => row.user_id === userId && new Date(row.created_at).getTime() >= since.getTime()
      ).length;
    },
    async createPasswordResetToken(input) {
      const created: PasswordResetTokenRow = {
        id: seq++,
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt.toISOString(),
        used_at: null,
        created_at: new Date().toISOString(),
      };
      resetTokens.unshift(created);
      return { ...created };
    },
    async consumeResetTokenAndUpdatePasswordAtomic({ tokenHash, newPasswordHash }) {
      const row = resetTokens.find((item) => item.token_hash === tokenHash);
      if (!row || row.used_at !== null) return null;
      if (new Date(row.expires_at).getTime() <= Date.now()) return null;
      const user = usersById.get(row.user_id);
      if (!user || !user.is_active) return null;
      user.password_hash = newPasswordHash;
      user.token_version += 1;
      user.email_verified_at = user.email_verified_at ?? new Date().toISOString();
      const usedAt = new Date().toISOString();
      for (const item of resetTokens) {
        if (item.user_id === row.user_id && item.used_at === null) {
          item.used_at = usedAt;
        }
      }
      return { ...user };
    },
  };
}

function createInMemoryCatalogStore() {
  const now = '2026-12-01T10:00:00.000Z';

  const categories: CatalogCategoryRow[] = [
    {
      id: 'cat-1',
      name: 'Kaos',
      slug: 'kaos',
      description: 'Kaos harian & oversized',
      size_chart_image_path: 'size-charts/kaos.png',
      sort_order: 1,
      is_active: true,
      active_model_count: 1,
      collection_ids: ['col-1'],
      collection_slugs: ['essential-series'],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'cat-2',
      name: 'Outerwear',
      slug: 'outerwear',
      description: 'Hoodie & sweatshirt',
      size_chart_image_path: null,
      sort_order: 2,
      is_active: true,
      active_model_count: 1,
      collection_ids: ['col-2'],
      collection_slugs: ['capsule-drop'],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'cat-3',
      name: 'Arsip',
      slug: 'arsip',
      description: 'Kategori nonaktif',
      size_chart_image_path: null,
      sort_order: 3,
      is_active: false,
      active_model_count: 0,
      collection_ids: [],
      collection_slugs: [],
      created_at: now,
      updated_at: now,
    },
  ];

  const collections: CatalogCollectionRow[] = [
    {
      id: 'col-1',
      name: 'Essential Series',
      slug: 'essential-series',
      description: 'Koleksi dasar studio',
      status: COLLECTION_STATUS.ACTIVE,
      sort_order: 1,
      is_active: true,
      active_model_count: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'col-2',
      name: 'Capsule Drop',
      slug: 'capsule-drop',
      description: 'Edisi terbatas',
      status: COLLECTION_STATUS.ACTIVE,
      sort_order: 2,
      is_active: true,
      active_model_count: 1,
      created_at: now,
      updated_at: now,
    },
  ];

  const models: GarmentModelRow[] = [
    {
      id: 1,
      slug: 'kaos-heavyweight',
      name: 'Kaos Heavyweight',
      description: 'Kaos boxy cut 24s',
      base_price: 75000,
      image_path: 'models/kaos-heavyweight.jpg',
      mockup_template: 'tee-short',
      category_id: 'cat-1',
      collection_id: 'col-1',
      color_mode: MODEL_COLOR_MODE.FABRIC_PRESET,
      default_color_name: null,
      default_color_hex: null,
      allow_custom_color: true,
      sort_order: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      slug: 'hoodie-boxy',
      name: 'Hoodie Boxy',
      description: 'Hoodie fleece premium',
      base_price: 165000,
      image_path: 'models/hoodie-boxy.jpg',
      mockup_template: 'hoodie',
      category_id: 'cat-2',
      collection_id: 'col-2',
      color_mode: MODEL_COLOR_MODE.VARIANTS,
      default_color_name: null,
      default_color_hex: null,
      allow_custom_color: false,
      sort_order: 2,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      slug: 'jaket-arsip',
      name: 'Jaket Arsip',
      description: 'Nonaktif',
      base_price: 210000,
      image_path: null,
      mockup_template: null,
      category_id: 'cat-2',
      collection_id: 'col-2',
      color_mode: MODEL_COLOR_MODE.FIXED,
      default_color_name: 'Hitam',
      default_color_hex: '#111111',
      allow_custom_color: false,
      sort_order: 3,
      is_active: false,
      created_at: now,
      updated_at: now,
    },
  ];

  const colorVariants: ModelColorVariantRow[] = [
    {
      id: 'var-1',
      model_id: 2,
      name: 'Charcoal',
      hex_code: '#27272A',
      image_path: 'model-variants/hoodie-charcoal.jpg',
      sort_order: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const fabrics: FabricRow[] = [
    {
      id: 1,
      code: 'CC24S',
      name: 'Cotton Combed 24s',
      description: 'Tebal dan nyaman',
      gsm_weight: 185,
      thickness_level: 3,
      comfort_level: 5,
      additional_price: 5000,
      image_path: 'fabrics/cc24s.png',
      macro_image_path: 'fabrics/cc24s-macro.webp',
      sort_order: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      code: 'CF300',
      name: 'Cotton Fleece 300',
      description: 'Hangat & terstruktur',
      gsm_weight: 300,
      thickness_level: 5,
      comfort_level: 5,
      additional_price: 20000,
      image_path: null,
      macro_image_path: null,
      sort_order: 2,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const fabricColors: FabricColorRow[] = [
    {
      id: 1,
      fabric_id: 1,
      color_name: 'Jet Black',
      color_hex: '#111111',
      sort_order: 1,
      is_active: true,
    },
    {
      id: 2,
      fabric_id: 1,
      color_name: 'Off White',
      color_hex: '#FAFAFA',
      sort_order: 2,
      is_active: true,
    },
  ];

  const modelFabrics: Array<{ model_id: number; fabric_id: number }> = [
    { model_id: 1, fabric_id: 1 },
    { model_id: 2, fabric_id: 2 },
  ];

  const sizes: SizeRow[] = [
    { id: 1, code: 'M', sort_order: 1, extra_charge: 0, is_active: true },
    { id: 2, code: 'L', sort_order: 2, extra_charge: 0, is_active: true },
    { id: 3, code: 'XXL', sort_order: 3, extra_charge: 15000, is_active: true },
  ];

  const printSizes: PrintSizeRow[] = [
    {
      id: 1,
      code: 'A4',
      name: 'Sablon A4',
      dimensions_cm: '21 x 29.7 cm',
      width_cm: 21,
      height_cm: 29.7,
      price_per_spot: 25000,
      sort_order: 1,
      is_active: true,
    },
    {
      id: 2,
      code: 'LOGO',
      name: 'Sablon Logo Dada',
      dimensions_cm: '10 x 10 cm',
      width_cm: 10,
      height_cm: 10,
      price_per_spot: 12000,
      sort_order: 2,
      is_active: true,
    },
  ];

  const homepageConfig: HomepageConfigDto = {
    sections: [
      { id: 'hero', enabled: true },
      { id: 'categories', enabled: true },
      { id: 'studio_spotlight', enabled: true },
      { id: 'collection_chapters', enabled: true },
      { id: 'production_capabilities', enabled: true },
      { id: 'capsule_drops', enabled: true },
      { id: 'catalog_callout', enabled: true },
      { id: 'studio_process', enabled: true },
    ],
    hero: {
      mode: 'MANUAL',
      eyebrowId: 'STUDIO CUSTOM BATAM',
      eyebrowEn: 'BATAM CUSTOM STUDIO',
      headlineId: 'SILUET PRESISI',
      headlineEn: 'PRECISION SILHOUETTES',
      collectionSlugs: ['essential-series'],
      coverModelSlugs: { 'essential-series': 'kaos-heavyweight' },
    },
    categories: {
      mode: 'MANUAL',
      categorySlugs: ['kaos', 'outerwear'],
      coverModelSlugs: { kaos: 'kaos-heavyweight', outerwear: 'hoodie-boxy' },
    },
    collectionChapters: {
      mode: 'AUTO',
      collectionSlugs: [],
      coverModelSlugs: {},
    },
    studioSpotlight: {
      titleId: 'Pilihan Studio',
      titleEn: 'Studio Spotlight',
      subtitleId: 'Pilihan lintas koleksi.',
      subtitleEn: 'Cross-collection picks.',
      displayMode: 'HORIZONTAL_RUNWAY',
      cardLimit: 8,
      curatedModelSlugs: [],
    },
    capsuleDrops: {
      titleId: 'Rilisan Pilihan',
      titleEn: 'Curated Drops',
    },
    catalogCallout: {
      titleId: 'Eksplorasi Katalog Lengkap',
      titleEn: 'Explore Full Catalog',
      subtitleId: 'Sesuaikan bahan dan sablon di studio.',
      subtitleEn: 'Customize fabric and screen printing in the studio.',
    },
  };

  const settings: AppSettingRow[] = [
    { setting_key: 'store_name', setting_value: 'YNG Apparel', description: null, updated_at: now },
    {
      setting_key: 'admin_whatsapp',
      setting_value: '6281234567890',
      description: null,
      updated_at: now,
    },
    { setting_key: 'dp_percent', setting_value: '70', description: null, updated_at: now },
    { setting_key: 'dp_min_qty', setting_value: '12', description: null, updated_at: now },
    {
      setting_key: 'production_estimate_text',
      setting_value: '7-14 hari kerja',
      description: null,
      updated_at: now,
    },
    { setting_key: 'max_design_file_mb', setting_value: '20', description: null, updated_at: now },
    {
      setting_key: 'homepage_config',
      setting_value: '{}',
      homepage_config: homepageConfig,
      description: null,
      updated_at: now,
    },
  ];

  const paymentAccounts: PaymentAccountRow[] = [
    {
      id: 1,
      method: PAYMENT_METHOD.BANK_TRANSFER,
      provider_name: 'BCA',
      account_number: '1234567890',
      account_holder: 'YNG APPAREL',
      qr_image_path: null,
      instructions: 'Transfer sesuai nominal tagihan.',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      method: PAYMENT_METHOD.QRIS,
      provider_name: 'QRIS Nonaktif',
      account_number: null,
      account_holder: 'YNG APPAREL',
      qr_image_path: 'qris/old.png',
      instructions: null,
      is_active: false,
      created_at: now,
      updated_at: now,
    },
  ];

  const repo: CatalogRepository = {
    async listActiveCategories() {
      return categories.filter((c) => c.is_active);
    },
    async listActiveCollections() {
      return collections.filter((c) => c.is_active);
    },
    async listActiveModels() {
      const activeModels = models.filter((m) => m.is_active);
      const fabricIdsByModel = new Map<number, number[]>();
      for (const rel of modelFabrics) {
        const list = fabricIdsByModel.get(rel.model_id) ?? [];
        list.push(rel.fabric_id);
        fabricIdsByModel.set(rel.model_id, list);
      }
      const categoriesById = new Map(categories.filter((c) => c.is_active).map((c) => [c.id, c]));
      const collectionsById = new Map(collections.filter((c) => c.is_active).map((c) => [c.id, c]));
      const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();
      for (const variant of colorVariants) {
        const list = colorVariantsByModel.get(variant.model_id) ?? [];
        list.push(variant);
        colorVariantsByModel.set(variant.model_id, list);
      }
      return {
        models: activeModels,
        fabricIdsByModel,
        categoriesById,
        collectionsById,
        colorVariantsByModel,
      };
    },
    async findActiveModelDetailBySlug(slug: string) {
      const model = models.find((m) => m.is_active && m.slug === slug);
      if (!model) return null;
      const validFabricIds = modelFabrics
        .filter((rel) => rel.model_id === model.id)
        .map((rel) => rel.fabric_id);
      const activeFabrics = fabrics.filter((f) => f.is_active && validFabricIds.includes(f.id));
      const colorsByFabric = new Map<number, FabricColorRow[]>();
      for (const f of activeFabrics) {
        colorsByFabric.set(
          f.id,
          fabricColors.filter((c) => c.is_active && c.fabric_id === f.id)
        );
      }
      return {
        model,
        category: model.category_id
          ? (categories.find((c) => c.is_active && c.id === model.category_id) ?? null)
          : null,
        collection: model.collection_id
          ? (collections.find((c) => c.is_active && c.id === model.collection_id) ?? null)
          : null,
        colorVariants: colorVariants.filter((v) => v.model_id === model.id && v.is_active),
        fabrics: activeFabrics,
        colorsByFabric,
      };
    },
    async listActiveFabrics() {
      const activeFabrics = fabrics.filter((f) => f.is_active);
      const colorsByFabric = new Map<number, FabricColorRow[]>();
      for (const f of activeFabrics) {
        colorsByFabric.set(
          f.id,
          fabricColors.filter((c) => c.is_active && c.fabric_id === f.id)
        );
      }
      return { fabrics: activeFabrics, colorsByFabric };
    },
    async listActiveSizes() {
      return sizes.filter((s) => s.is_active);
    },
    async listActivePrintSizes() {
      return printSizes.filter((p) => p.is_active);
    },
    async listPublicSettings() {
      return settings;
    },
    async listActivePaymentAccounts() {
      return paymentAccounts.filter((p) => p.is_active);
    },
    async loadPricingReferenceData(_ids: PricingLookupIds): Promise<PricingReferenceData> {
      const colorVariantsByModelId = new Map<number, ModelColorVariantRow[]>();
      for (const variant of colorVariants) {
        const list = colorVariantsByModelId.get(variant.model_id) ?? [];
        list.push(variant);
        colorVariantsByModelId.set(variant.model_id, list);
      }
      return {
        modelsById: new Map(models.map((m) => [m.id, m])),
        fabricsById: new Map(fabrics.map((f) => [f.id, f])),
        compatibleModelFabrics: new Set(
          modelFabrics.map((rel) => `${rel.model_id}:${rel.fabric_id}`)
        ),
        fabricColorsById: new Map(fabricColors.map((c) => [c.id, c])),
        colorVariantsByModelId,
        sizesById: new Map(sizes.map((s) => [s.id, s])),
        printSizesById: new Map(printSizes.map((p) => [p.id, p])),
        dpMinQty: 12,
        dpPercent: 70,
      };
    },
  };

  return { repo, homepageConfig };
}

function getSetCookies(res: request.Response): string[] {
  const header = res.headers['set-cookie'];
  if (!header) return [];
  return Array.isArray(header) ? header : [String(header)];
}

function extractCookieToken(setCookies: string[], cookieName: string): string | null {
  for (const cookie of setCookies) {
    const match = new RegExp(`^${cookieName}=([^;]+)`).exec(cookie);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
}

describe('GraphQL & Apollo Server — Gelombang 1', () => {
  const USER_UUID = '22222222-2222-4222-8222-222222222222';
  let app: Express;
  let stopApp: () => Promise<void>;
  let usersById: Map<number, StoredUser>;
  let basePasswordHash: string;
  let expectedHomepageConfig: HomepageConfigDto;
  let loginHitCount = 0;

  beforeAll(async () => {
    basePasswordHash = await bcrypt.hash('Rahasia123!', BCRYPT_SALT_ROUNDS);
    const userStore = createInMemoryUserRepo([
      {
        id: 1,
        user_uuid: USER_UUID,
        role: USER_ROLE.USER,
        full_name: 'Budi Santoso',
        email: 'budi@example.com',
        whatsapp: '6281234567890',
        password_hash: basePasswordHash,
        is_active: true,
        token_version: 0,
        last_login_at: null,
      },
    ]);
    usersById = userStore.usersById;

    const catalogStore = createInMemoryCatalogStore();
    expectedHomepageConfig = catalogStore.homepageConfig;

    const authService = createAuthService({
      userRepo: userStore.repo,
      authTokenRepo: createInMemoryAuthTokenRepo(userStore.usersById),
      emailService: NOOP_AUTH_EMAIL_SENDER,
    });
    const catalogService = createCatalogService({
      catalogRepo: catalogStore.repo,
      getPublicCatalogUrl: (filePath) =>
        filePath ? `https://cdn.example.test/catalog/${filePath}` : null,
    });
    const pricingService = createPricingService({ catalogRepo: catalogStore.repo });

    const built = await createGraphQLTestApp({
      authService,
      catalogService,
      pricingService,
      findUserByUuid: userStore.repo.findByUuid,
      nodeEnv: 'test',
      loginLimiter: (_req, res, next) => {
        loginHitCount += 1;
        if (loginHitCount > 3) {
          return res.status(429).json({
            errors: [
              {
                message: 'Terlalu banyak percobaan login.',
                extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
              },
            ],
            data: null,
          });
        }
        return next();
      },
    });

    app = built.app;
    stopApp = built.stop;
  });

  beforeEach(() => {
    loginHitCount = 0;
    const user = usersById.get(1);
    if (user) {
      user.password_hash = basePasswordHash;
      user.token_version = 0;
      user.is_active = true;
    }
  });

  afterAll(async () => {
    await stopApp();
  });

  describe('1. Auth GraphQL', () => {
    it('me untuk Guest mengembalikan null dengan header Cache-Control: no-store', async () => {
      const res = await request(app).post('/graphql').send({
        query: `query Me { me { userUuid fullName email whatsapp role } }`,
      });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        data: { me: null },
      });
    });

    it('register membuat role USER, menormalisasi WA & email, menolak duplikat 409, tanpa set cookie', async () => {
      const res = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Register($input: RegisterInput!) {
              register(input: $input) {
                message
                user {
                  userUuid
                  fullName
                  email
                  whatsapp
                  role
                }
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Siti Aminah',
              email: 'SITI@Example.com',
              whatsapp: '0812-9988-7766',
              password: 'PasswordAman123',
              acceptedTerms: true,
            },
          },
        });

      expect(res.status).toBe(200);
      expect(getSetCookies(res)).toHaveLength(0);
      expect(res.body.data.register.user).toMatchObject({
        fullName: 'Siti Aminah',
        email: 'siti@example.com',
        whatsapp: '6281299887766',
        role: 'USER',
      });

      // Tandai akun Siti terverifikasi sebelum uji penolakan duplikat 409
      for (const user of usersById.values()) {
        if (user.email === 'siti@example.com') {
          user.email_verified_at = new Date().toISOString();
        }
      }

      const dupRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Register($input: RegisterInput!) {
              register(input: $input) {
                user { userUuid }
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Siti Duplikat',
              email: 'siti@example.com',
              whatsapp: '081299887700',
              password: 'PasswordAman123',
              acceptedTerms: true,
            },
          },
        });

      expect(dupRes.body.errors[0].extensions).toMatchObject({
        code: 'CONFLICT',
        httpStatus: 409,
      });

      const longPassRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Register($input: RegisterInput!) {
              register(input: $input) {
                user { userUuid }
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Password Panjang',
              email: 'panjang@example.com',
              whatsapp: '081234567899',
              password: 'a'.repeat(73),
              acceptedTerms: true,
            },
          },
        });

      expect(longPassRes.body.errors[0].extensions).toMatchObject({
        code: 'BAD_USER_INPUT',
        httpStatus: 400,
      });
    });

    it('login menerbitkan cookie httpOnly + Cache-Control: no-store, me terautentikasi, changePassword mencabut sesi lama, dan logout idempoten', async () => {
      const wrongLogin = await request(app)
        .post('/graphql')
        .send({
          query: `mutation Login($input: LoginInput!) { login(input: $input) { user { email } } }`,
          variables: { input: { email: 'budi@example.com', password: 'SalahPassword' } },
        });
      expect(wrongLogin.body.errors[0].extensions).toMatchObject({
        code: 'UNAUTHENTICATED',
        httpStatus: 401,
      });

      const loginRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Login($input: LoginInput!) {
              login(input: $input) {
                message
                user { userUuid fullName email whatsapp role }
              }
            }
          `,
          variables: { input: { email: 'BUDI@example.com', password: 'Rahasia123!' } },
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.headers['cache-control']).toBe('no-store');
      expect(loginRes.body.data.login.user).toEqual({
        userUuid: USER_UUID,
        fullName: 'Budi Santoso',
        email: 'budi@example.com',
        whatsapp: '6281234567890',
        role: 'USER',
      });

      const loginCookies = getSetCookies(loginRes);
      const oldToken = extractCookieToken(loginCookies, env.cookieName);
      expect(oldToken).toBeTruthy();
      expect(loginCookies[0]).toMatch(/HttpOnly/i);

      const meRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${oldToken}`)
        .send({ query: `query Me { me { userUuid fullName email whatsapp role } }` });

      expect(meRes.status).toBe(200);
      expect(meRes.headers['cache-control']).toBe('no-store');
      expect(meRes.body.data.me).toEqual({
        userUuid: USER_UUID,
        fullName: 'Budi Santoso',
        email: 'budi@example.com',
        whatsapp: '6281234567890',
        role: 'USER',
      });

      const guestChangePass = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation ChangePassword($input: ChangePasswordInput!) {
              changePassword(input: $input) { user { email } }
            }
          `,
          variables: { input: { currentPassword: 'Rahasia123!', newPassword: 'PasswordBaru123!' } },
        });
      expect(guestChangePass.body.errors[0].extensions).toMatchObject({
        code: 'UNAUTHENTICATED',
        httpStatus: 401,
      });

      const changePassRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${oldToken}`)
        .send({
          query: `
            mutation ChangePassword($input: ChangePasswordInput!) {
              changePassword(input: $input) {
                message
                user { userUuid email }
              }
            }
          `,
          variables: { input: { currentPassword: 'Rahasia123!', newPassword: 'PasswordBaru123!' } },
        });

      expect(changePassRes.status).toBe(200);
      expect(changePassRes.headers['cache-control']).toBe('no-store');
      const newCookies = getSetCookies(changePassRes);
      const newToken = extractCookieToken(newCookies, env.cookieName);
      expect(newToken).toBeTruthy();
      expect(newToken).not.toBe(oldToken);

      // Sesi lama ditolak karena token_version naik
      const staleMeRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${oldToken}`)
        .send({ query: `query Me { me { userUuid } }` });
      expect(staleMeRes.body.data.me).toBeNull();

      // Sesi baru tetap aktif
      const freshMeRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${newToken}`)
        .send({ query: `query Me { me { userUuid email } }` });
      expect(freshMeRes.body.data.me).toEqual({ userUuid: USER_UUID, email: 'budi@example.com' });

      // Logout idempoten (Guest maupun terautentikasi)
      const logoutAuthRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${newToken}`)
        .send({ query: `mutation Logout { logout }` });
      expect(logoutAuthRes.status).toBe(200);
      expect(logoutAuthRes.body.data.logout).toBe(true);
      expect(getSetCookies(logoutAuthRes).some((c) => c.includes(`${env.cookieName}=;`))).toBe(
        true
      );

      const logoutGuestRes = await request(app)
        .post('/graphql')
        .send({ query: `mutation Logout { logout }` });
      expect(logoutGuestRes.status).toBe(200);
      expect(logoutGuestRes.body.data.logout).toBe(true);
    });
  });

  describe('2. Catalog & Homepage Config GraphQL', () => {
    it('mengembalikan kategori, koleksi, model aktif (+ filter), detail model, bahan, ukuran, sablon, homepageConfig, dan rekening aktif', async () => {
      const res = await request(app)
        .post('/graphql')
        .send({
          query: `
            query CatalogBundle {
              catalogCategories { id name slug sortOrder activeModelCount collectionIds collectionSlugs }
              catalogCollections { id name slug status sortOrder activeModelCount }
              catalogModels {
                id slug name basePrice imageUrl colorMode allowCustomColor fabricIds
                category { id name slug }
                collection { id name slug status }
                colorVariants { id name hexCode imageUrl sortOrder isActive }
              }
              filteredModels: catalogModels(filter: { categorySlug: "outerwear", search: "boxy" }) {
                id slug name
              }
              catalogModel(slug: "kaos-heavyweight") {
                id slug name basePrice
                fabrics {
                  id code name additionalPrice
                  colors { id fabricId colorName colorHex sortOrder }
                }
              }
              catalogFabrics { id code name gsmWeight thicknessLevel comfortLevel additionalPrice }
              catalogSizes { id code sortOrder extraCharge }
              catalogPrintSizes { id code name dimensionsCm widthCm heightCm pricePerSpot sortOrder }
              catalogConfig {
                storeName adminWhatsapp dpPercent dpMinQty productionEstimateText maxDesignFileMb
                homepageConfig {
                  sections { id enabled }
                  hero { mode eyebrowId eyebrowEn headlineId headlineEn collectionSlugs coverModelSlugs }
                  categories { mode categorySlugs coverModelSlugs }
                  collectionChapters { mode collectionSlugs coverModelSlugs }
                  studioSpotlight { titleId titleEn subtitleId subtitleEn displayMode cardLimit curatedModelSlugs }
                  capsuleDrops { titleId titleEn }
                  catalogCallout { titleId titleEn subtitleId subtitleEn }
                }
              }
              publicPaymentAccounts { id method providerName accountNumber accountHolder qrImageUrl instructions }
            }
          `,
        });

      expect(res.status).toBe(200);
      expect(res.body.errors).toBeUndefined();

      const data = res.body.data as {
        catalogCategories: PublicCatalogCategoryDto[];
        catalogCollections: PublicCatalogCollectionDto[];
        catalogModels: PublicGarmentModelDto[];
        filteredModels: Array<{ id: number; slug: string; name: string }>;
        catalogModel: PublicModelDetailDto;
        catalogPrintSizes: Array<{ widthCm: number; heightCm: number }>;
        catalogConfig: PublicCatalogConfigDto;
        publicPaymentAccounts: PublicPaymentAccountDto[];
      };

      expect(data.catalogCategories.map((c) => c.slug)).toEqual(['kaos', 'outerwear']);
      expect(data.catalogCollections.map((c) => c.slug)).toEqual([
        'essential-series',
        'capsule-drop',
      ]);
      expect(data.catalogModels.map((m) => m.slug)).toEqual(['kaos-heavyweight', 'hoodie-boxy']);
      expect(data.filteredModels).toEqual([{ id: 2, slug: 'hoodie-boxy', name: 'Hoodie Boxy' }]);
      expect(data.catalogModel.fabrics).toHaveLength(1);
      expect(data.catalogModel.fabrics[0]?.colors).toHaveLength(2);
      expect(data.catalogPrintSizes[0]?.heightCm).toBeCloseTo(29.7);
      expect(data.catalogConfig.homepageConfig).toEqual(expectedHomepageConfig);
      expect(data.publicPaymentAccounts).toHaveLength(1);
      expect(data.publicPaymentAccounts[0]?.providerName).toBe('BCA');

      const missingModel = await request(app)
        .post('/graphql')
        .send({
          query: `query Model($slug: String!) { catalogModel(slug: $slug) { id slug } }`,
          variables: { slug: 'jaket-arsip' },
        });
      expect(missingModel.body.errors[0].extensions).toMatchObject({
        code: 'NOT_FOUND',
        httpStatus: 404,
      });
    });
  });

  describe('3. Pricing Quote GraphQL', () => {
    it('menghitung multi-item + XXL + multi-spot sablon + Dynamic DP Gatekeeper dengan akurat', async () => {
      // Item 1 (Kaos 75k + CC24S 5k + 2 spot [A4 25k + LOGO 12k = 37k]): M=117k x 8 = 936k, XXL(+15k)=132k x 2 = 264k -> 1.200.000
      // Item 2 (Hoodie 165k + CF300 20k + 2 spot OTHER [12k + 12k = 24k]): L=209k x 2 = 418.000
      // Total qty = 12 >= 12 -> DP unlocked (70% * 1.618.000 = 1.132.600)
      const res = await request(app)
        .post('/graphql')
        .send({
          query: `
            query Quote($input: PricingQuoteInput!) {
              pricingQuote(input: $input) {
                subtotalAmount
                totalQty
                dpEligible
                dpMinQty
                dpPercent
                dpAmount
                settlementAmount
                availablePaymentSchemes
                items {
                  itemIndex
                  modelSlug
                  colorName
                  itemQty
                  lineSubtotal
                  sizes { sizeCode qty extraCharge unitPrice lineTotal }
                  prints { printSizeCode printPosition pricePerSpot }
                }
                paymentSchemeOptions {
                  scheme
                  available
                  initialAmount
                  remainingAfterInitial
                }
              }
            }
          `,
          variables: {
            input: {
              items: [
                {
                  modelId: 1,
                  fabricId: 1,
                  isCustomColor: false,
                  fabricColorId: 1,
                  sizes: [
                    { sizeId: 1, qty: 8 },
                    { sizeId: 3, qty: 2 },
                  ],
                  prints: [
                    { printSizeId: 1, printPosition: PRINT_POSITION.FRONT_CENTER },
                    { printSizeId: 2, printPosition: PRINT_POSITION.LEFT_SLEEVE },
                  ],
                },
                {
                  modelId: 2,
                  fabricId: 2,
                  isCustomColor: false,
                  colorName: 'Charcoal',
                  sizes: [{ sizeId: 2, qty: 2 }],
                  prints: [
                    { printSizeId: 2, printPosition: PRINT_POSITION.OTHER },
                    { printSizeId: 2, printPosition: PRINT_POSITION.OTHER },
                  ],
                },
              ],
            },
          },
        });

      expect(res.status).toBe(200);
      expect(res.body.errors).toBeUndefined();
      const quote = res.body.data.pricingQuote as PricingQuoteResponseDto;
      expect(quote.totalQty).toBe(12);
      expect(quote.subtotalAmount).toBe(1_618_000);
      expect(quote.dpEligible).toBe(true);
      expect(quote.dpAmount).toBe(1_132_600);
      expect(quote.settlementAmount).toBe(485_400);
      expect(quote.availablePaymentSchemes).toEqual([PAYMENT_SCHEME.FULL, PAYMENT_SCHEME.DP]);

      // Di bawah dpMinQty (< 12) -> terkunci FULL
      const smallRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query Quote($input: PricingQuoteInput!) {
              pricingQuote(input: $input) {
                totalQty
                dpEligible
                availablePaymentSchemes
              }
            }
          `,
          variables: {
            input: {
              items: [
                {
                  modelId: 1,
                  fabricId: 1,
                  fabricColorId: 1,
                  sizes: [{ sizeId: 1, qty: 5 }],
                },
              ],
            },
          },
        });
      expect(smallRes.body.data.pricingQuote).toEqual({
        totalQty: 5,
        dpEligible: false,
        availablePaymentSchemes: [PAYMENT_SCHEME.FULL],
      });
    });

    it('menolak posisi sablon duplikat non-OTHER dan bahan yang tidak kompatibel', async () => {
      const dupSpotRes = await request(app)
        .post('/graphql')
        .send({
          query: `query Quote($input: PricingQuoteInput!) { pricingQuote(input: $input) { totalQty } }`,
          variables: {
            input: {
              items: [
                {
                  modelId: 1,
                  fabricId: 1,
                  fabricColorId: 1,
                  sizes: [{ sizeId: 1, qty: 2 }],
                  prints: [
                    { printSizeId: 1, printPosition: PRINT_POSITION.FRONT_CENTER },
                    { printSizeId: 2, printPosition: PRINT_POSITION.FRONT_CENTER },
                  ],
                },
              ],
            },
          },
        });

      expect(dupSpotRes.body.errors[0].extensions).toMatchObject({
        code: 'BAD_USER_INPUT',
        httpStatus: 400,
      });

      const mismatchFabricRes = await request(app)
        .post('/graphql')
        .send({
          query: `query Quote($input: PricingQuoteInput!) { pricingQuote(input: $input) { totalQty } }`,
          variables: {
            input: {
              items: [
                {
                  modelId: 1,
                  fabricId: 2,
                  fabricColorId: 1,
                  sizes: [{ sizeId: 1, qty: 2 }],
                },
              ],
            },
          },
        });

      expect(mismatchFabricRes.body.errors[0].extensions).toMatchObject({
        code: 'BAD_USER_INPUT',
        httpStatus: 400,
      });
    });
  });

  describe('4. GraphQL Security Hardening', () => {
    it('menolak query bersarang melebihi batas kedalaman (depth > 8) sebelum resolver berjalan', async () => {
      const resolverSpy = vi.fn(async () => []);
      const { app: spyApp, stop } = await createGraphQLTestApp({
        catalogService: {
          listCategories: resolverSpy,
          listCollections: async () => [],
          listModels: async () => [],
          getModelBySlug: async () => {
            throw new Error('unused');
          },
          listFabrics: async () => [],
          listSizes: async () => [],
          listPrintSizes: async () => [],
          getConfig: async () => {
            throw new Error('unused');
          },
          listPaymentAccounts: async () => [],
        },
      });

      try {
        const deepQuery = `
          query TooDeep {
            catalogCategories {
              ... on PublicCategory {
                ... on PublicCategory {
                  ... on PublicCategory {
                    ... on PublicCategory {
                      ... on PublicCategory {
                        ... on PublicCategory {
                          ... on PublicCategory {
                            ... on PublicCategory {
                              id
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        `;
        const res = await request(spyApp).post('/graphql').send({ query: deepQuery });
        expect(res.status).toBe(400);
        expect(res.body.errors[0].extensions).toMatchObject({
          code: 'DEPTH_LIMIT_EXCEEDED',
          httpStatus: 400,
        });
        expect(resolverSpy).not.toHaveBeenCalled();
      } finally {
        await stop();
      }
    });

    it('menyamarkan error internal / error PostgreSQL mentah tanpa stack trace atau detail SQL', async () => {
      const { app: errApp, stop } = await createGraphQLTestApp({
        nodeEnv: 'production',
        catalogService: {
          listCategories: async () => {
            throw new Error('syntax error at or near "SELECT password_hash FROM users"');
          },
          listCollections: async () => [],
          listModels: async () => [],
          getModelBySlug: async () => {
            throw new Error('unused');
          },
          listFabrics: async () => [],
          listSizes: async () => [],
          listPrintSizes: async () => [],
          getConfig: async () => {
            throw new Error('unused');
          },
          listPaymentAccounts: async () => [],
        },
      });

      try {
        const res = await request(errApp)
          .post('/graphql')
          .send({ query: `query { catalogCategories { id } }` });

        expect(res.body.errors).toHaveLength(1);
        expect(res.body.errors[0].message).toBe('Terjadi kesalahan pada server.');
        expect(res.body.errors[0].extensions).toEqual({
          code: 'INTERNAL_SERVER_ERROR',
          httpStatus: 500,
        });
        expect(JSON.stringify(res.body)).not.toContain('password_hash');
        expect(JSON.stringify(res.body)).not.toContain('stacktrace');

        // Introspection dinonaktifkan di production
        const introspectRes = await request(errApp)
          .post('/graphql')
          .send({ query: `query { __schema { queryType { name } } }` });
        expect(introspectRes.status).toBe(400);
      } finally {
        await stop();
      }
    });

    it('menolak payload prototype pollution (__proto__ / constructor / prototype) pada JSONObject scalar', () => {
      const maliciousPayload = JSON.parse('{"__proto__":{"polluted":true},"safe":"ok"}') as Record<
        string,
        unknown
      >;
      expect(() => JSONObjectScalar.parseValue(maliciousPayload)).toThrow(/__proto__/);
      expect(() =>
        JSONObjectScalar.parseValue({ nested: { constructor: { prototype: {} } } })
      ).toThrow(/constructor/);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('originCheck menolak POST /graphql lintas-origin asing (403) dan rate limiter tidak memblokir katalog', async () => {
      const csrfRes = await request(app)
        .post('/graphql')
        .set('Origin', 'https://evil.example')
        .send({ query: `query { catalogCategories { id } }` });
      expect(csrfRes.status).toBe(403);

      for (let i = 0; i < 3; i += 1) {
        await request(app)
          .post('/graphql')
          .send({
            query: `mutation Login($input: LoginInput!) { login(input: $input) { user { email } } }`,
            variables: { input: { email: 'budi@example.com', password: 'wrong' } },
          });
      }

      const throttledLogin = await request(app)
        .post('/graphql')
        .send({
          query: `mutation Login($input: LoginInput!) { login(input: $input) { user { email } } }`,
          variables: { input: { email: 'budi@example.com', password: 'wrong' } },
        });
      expect(throttledLogin.status).toBe(429);

      const catalogOk = await request(app)
        .post('/graphql')
        .send({ query: `query { catalogCategories { id slug } }` });
      expect(catalogOk.status).toBe(200);
      expect(catalogOk.body.data.catalogCategories).toHaveLength(2);
    });
  });
});
