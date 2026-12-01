import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  FULFILLMENT_TYPE,
  MODEL_COLOR_MODE,
  PAYMENT_SCHEME,
  USER_ROLE,
  type CartItemDto,
  type CartListResponseDto,
  type CreateCatalogCategoryDto,
  type CreateCatalogCollectionDto,
  type CreateFabricColorDto,
  type CreateFabricDto,
  type CreateGarmentModelDto,
  type CreateModelColorVariantDto,
  type CreatePaymentAccountDto,
  type CreatePrintSizeDto,
  type CreateSizeDto,
  type GarmentModelDto,
  type ModelColorVariantDto,
  type OrderDetailDto,
  type PricingQuoteResponseDto,
  type PublicGarmentModelDto,
  type PublicModelDetailDto,
  type ReorderModelColorVariantsDto,
  type UpdateCatalogCategoryDto,
  type UpdateCatalogCollectionDto,
  type UpdateFabricColorDto,
  type UpdateFabricDto,
  type UpdateGarmentModelDto,
  type UpdateModelColorVariantDto,
  type UpdatePaymentAccountDto,
  type UpdatePrintSizeDto,
  type UpdateSizeDto,
} from '@yng/shared';
import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CartItemRow, CartRepository } from '../src/models/cartModel.js';
import type { CatalogRepository, PricingLookupIds } from '../src/models/catalogModel.js';
import type {
  AppSettingRow,
  CatalogCategoryRow,
  CatalogCollectionRow,
  FabricColorRow,
  FabricRow,
  GarmentModelRow,
  MasterRepository,
  ModelColorVariantRow,
  PaymentAccountRow,
  PrintSizeRow,
  SizeRow,
} from '../src/models/masterModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { STORAGE_BUCKETS } = await import('../src/config/constants.js');
const { createRequireAuth, signAuthToken } = await import('../src/middleware/auth.js');
const { AppError, errorHandler, notFoundHandler } =
  await import('../src/middleware/errorHandler.js');
const { originCheck } = await import('../src/middleware/originCheck.js');
const { createOrderModel } = await import('../src/models/orderModel.js');
const { createAdminRouter } = await import('../src/routes/adminRoutes.js');
const { createCartRouter } = await import('../src/routes/cartRoutes.js');
const { createOrderRouter } = await import('../src/routes/orderRoutes.js');
const { createPublicRouter } = await import('../src/routes/publicRoutes.js');
const { createAdminMasterService } = await import('../src/services/adminMasterService.js');
const { createCartService } = await import('../src/services/cartService.js');
const { createCatalogService } = await import('../src/services/catalogService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createPricingService } = await import('../src/services/pricingService.js');

const STORAGE_PUBLIC_BASE = 'https://cdn.example.test/storage/v1/object/public/catalog';

function createPgUniqueError(constraint: string): Error & { code: string; constraint: string } {
  const err = new Error(
    `duplicate key value violates unique constraint "${constraint}"`
  ) as Error & {
    code: string;
    constraint: string;
  };
  err.code = '23505';
  err.constraint = constraint;
  return err;
}

function makeQueryResult<T extends QueryResultRow>(rows: T[]): QueryResult<T> {
  return {
    rows,
    rowCount: rows.length,
    command: 'SELECT',
    oid: 0,
    fields: [],
  };
}

function createInMemoryColorVariantsEnv() {
  const now = () => '2026-11-30T10:00:00.000Z';
  let modelIdSeq = 1;
  let cartIdSeq = 1;
  let orderIdSeq = 1;
  let orderItemIdSeq = 1;
  let paymentIdSeq = 1;

  const models = new Map<number, GarmentModelRow>();
  const colorVariants = new Map<string, ModelColorVariantRow>();
  const modelFabrics = new Map<number, Set<number>>();
  const fabrics = new Map<number, FabricRow>([
    [
      10,
      {
        id: 10,
        code: 'COMBED24S',
        name: 'Cotton Combed 24s',
        description: null,
        gsm_weight: 185,
        thickness_level: 3,
        comfort_level: 5,
        additional_price: 0,
        image_path: null,
        macro_image_path: null,
        sort_order: 1,
        is_active: true,
        created_at: now(),
        updated_at: now(),
      },
    ],
  ]);
  const fabricColors = new Map<number, FabricColorRow>([
    [
      100,
      {
        id: 100,
        fabric_id: 10,
        color_name: 'Hitam Solid',
        color_hex: '#111111',
        sort_order: 1,
        is_active: true,
      },
    ],
  ]);
  const sizes = new Map<number, SizeRow>([
    [1, { id: 1, code: 'M', sort_order: 1, extra_charge: 0, is_active: true }],
    [2, { id: 2, code: 'XXL', sort_order: 2, extra_charge: 10000, is_active: true }],
  ]);
  const printSizes = new Map<number, PrintSizeRow>([
    [
      1,
      {
        id: 1,
        code: 'A4',
        name: 'A4 Front',
        dimensions_cm: '21 x 29.7 cm',
        width_cm: 21,
        height_cm: 29.7,
        price_per_spot: 20000,
        sort_order: 1,
        is_active: true,
      },
    ],
  ]);
  const settings: AppSettingRow[] = [
    {
      setting_key: 'store_name',
      setting_value: 'YNG Apparel',
      description: null,
      updated_at: now(),
    },
    {
      setting_key: 'admin_whatsapp',
      setting_value: '628111111111',
      description: null,
      updated_at: now(),
    },
    { setting_key: 'dp_percent', setting_value: '70', description: null, updated_at: now() },
    { setting_key: 'dp_min_qty', setting_value: '12', description: null, updated_at: now() },
    {
      setting_key: 'initial_payment_due_hours',
      setting_value: '24',
      description: null,
      updated_at: now(),
    },
    {
      setting_key: 'production_estimate_text',
      setting_value: '7-14 hari kerja',
      description: null,
      updated_at: now(),
    },
    {
      setting_key: 'max_design_file_mb',
      setting_value: '20',
      description: null,
      updated_at: now(),
    },
  ];
  const cartItems = new Map<string, CartItemRow>();
  const insertedOrderItems: Array<{
    order_id: number;
    model_id: number;
    fabric_id: number;
    fabric_color_id: number | null;
    is_custom_color: boolean;
    color_name: string;
    color_hex: string | null;
  }> = [];

  const removedCatalogPaths: Array<{ bucket: string; paths: string[] }> = [];

  const masterRepo: MasterRepository = {
    async listCategories() {
      return [] as CatalogCategoryRow[];
    },
    async findCategoryById() {
      return null;
    },
    async createCategory(_input: CreateCatalogCategoryDto): Promise<CatalogCategoryRow> {
      throw new AppError('Unused', 500);
    },
    async updateCategory(_id: string, _patch: UpdateCatalogCategoryDto) {
      return null;
    },
    async deactivateCategory() {
      return null;
    },
    async hardDeleteCategory() {
      return null;
    },
    async replaceCategoryCollections() {
      return null;
    },
    async reorderCategories() {
      return [];
    },
    async listCollections() {
      return [] as CatalogCollectionRow[];
    },
    async findCollectionById() {
      return null;
    },
    async createCollection(_input: CreateCatalogCollectionDto): Promise<CatalogCollectionRow> {
      throw new AppError('Unused', 500);
    },
    async updateCollection(_id: string, _patch: UpdateCatalogCollectionDto) {
      return null;
    },
    async deactivateCollection() {
      return null;
    },
    async hardDeleteCollection() {
      return null;
    },
    async reorderCollections() {
      return [];
    },

    async listModels(includeInactive) {
      const list = [...models.values()]
        .filter((m) => includeInactive || m.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      const fabricIdsByModel = new Map<number, number[]>();
      const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();
      for (const m of list) {
        fabricIdsByModel.set(
          m.id,
          [...(modelFabrics.get(m.id) ?? new Set<number>())].sort((a, b) => a - b)
        );
        colorVariantsByModel.set(
          m.id,
          [...colorVariants.values()]
            .filter((v) => v.model_id === m.id)
            .sort((a, b) => a.sort_order - b.sort_order)
        );
      }
      return {
        models: list.map((m) => ({ ...m })),
        fabricIdsByModel,
        categoriesById: new Map(),
        collectionsById: new Map(),
        colorVariantsByModel,
      };
    },

    async findModelById(id) {
      const row = models.get(id);
      return row ? { ...row } : null;
    },

    async findModelFabricIds(modelId) {
      return [...(modelFabrics.get(modelId) ?? new Set<number>())].sort((a, b) => a - b);
    },

    async createModel(input: CreateGarmentModelDto) {
      for (const existing of models.values()) {
        if (existing.slug === input.slug) {
          throw createPgUniqueError('garment_models_slug_key');
        }
      }
      const created: GarmentModelRow = {
        id: modelIdSeq++,
        slug: input.slug,
        name: input.name,
        description: input.description ?? null,
        base_price: input.basePrice,
        image_path: input.imagePath ?? null,
        mockup_template: input.mockupTemplate ?? null,
        category_id: input.categoryId ?? null,
        collection_id: input.collectionId ?? null,
        color_mode: input.colorMode ?? MODEL_COLOR_MODE.FABRIC_PRESET,
        default_color_name: input.defaultColorName ?? null,
        default_color_hex: input.defaultColorHex ?? null,
        allow_custom_color: input.allowCustomColor ?? false,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        created_at: now(),
        updated_at: now(),
      };
      models.set(created.id, created);

      if (input.colorVariants && input.colorVariants.length > 0) {
        for (let idx = 0; idx < input.colorVariants.length; idx += 1) {
          const v = input.colorVariants[idx]!;
          await this.createModelColorVariant(created.id, {
            ...v,
            sortOrder: v.sortOrder ?? idx,
          });
        }
      }

      return { ...created };
    },

    async updateModel(id, patch: UpdateGarmentModelDto) {
      const current = models.get(id);
      if (!current) return null;
      const updated: GarmentModelRow = {
        ...current,
        slug: patch.slug ?? current.slug,
        name: patch.name ?? current.name,
        description: patch.description !== undefined ? patch.description : current.description,
        base_price: patch.basePrice ?? current.base_price,
        image_path: patch.imagePath !== undefined ? patch.imagePath : current.image_path,
        mockup_template:
          patch.mockupTemplate !== undefined ? patch.mockupTemplate : current.mockup_template,
        category_id: patch.categoryId !== undefined ? patch.categoryId : current.category_id,
        collection_id:
          patch.collectionId !== undefined ? patch.collectionId : current.collection_id,
        color_mode: patch.colorMode ?? current.color_mode,
        default_color_name:
          patch.defaultColorName !== undefined
            ? patch.defaultColorName
            : current.default_color_name,
        default_color_hex:
          patch.defaultColorHex !== undefined ? patch.defaultColorHex : current.default_color_hex,
        allow_custom_color:
          patch.allowCustomColor !== undefined
            ? patch.allowCustomColor
            : current.allow_custom_color,
        sort_order: patch.sortOrder ?? current.sort_order,
        is_active: patch.isActive ?? current.is_active,
        updated_at: now(),
      };
      models.set(id, updated);
      return { ...updated };
    },

    async deactivateModel(id) {
      const current = models.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false, updated_at: now() };
      models.set(id, updated);
      return { ...updated };
    },
    async hardDeleteModel() {
      return null;
    },

    async replaceModelFabrics(modelId, fabricIds) {
      if (!models.has(modelId)) return null;
      const uniqueIds = [...new Set(fabricIds)];
      modelFabrics.set(modelId, new Set(uniqueIds));
      return uniqueIds;
    },

    async listModelColorVariants(modelId, includeInactive) {
      return [...colorVariants.values()]
        .filter((v) => v.model_id === modelId && (includeInactive || v.is_active))
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
        .map((v) => ({ ...v }));
    },

    async findModelColorVariantById(modelId, variantId) {
      const v = colorVariants.get(variantId);
      if (!v || v.model_id !== modelId) return null;
      return { ...v };
    },

    async createModelColorVariant(modelId, input: CreateModelColorVariantDto) {
      const normalizedName = input.name.trim();
      for (const existing of colorVariants.values()) {
        if (
          existing.model_id === modelId &&
          existing.name.trim().toLowerCase() === normalizedName.toLowerCase()
        ) {
          throw createPgUniqueError('uq_gmcv_model_lower_name');
        }
      }
      const created: ModelColorVariantRow = {
        id: crypto.randomUUID(),
        model_id: modelId,
        name: normalizedName,
        hex_code: input.hexCode.trim().toUpperCase(),
        image_path: input.imagePath ?? null,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        created_at: now(),
        updated_at: now(),
      };
      colorVariants.set(created.id, created);
      return { ...created };
    },

    async updateModelColorVariant(modelId, variantId, patch: UpdateModelColorVariantDto) {
      const current = colorVariants.get(variantId);
      if (!current || current.model_id !== modelId) return null;
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      for (const existing of colorVariants.values()) {
        if (
          existing.id !== variantId &&
          existing.model_id === modelId &&
          existing.name.trim().toLowerCase() === nextName.toLowerCase()
        ) {
          throw createPgUniqueError('uq_gmcv_model_lower_name');
        }
      }
      const updated: ModelColorVariantRow = {
        ...current,
        name: nextName,
        hex_code:
          patch.hexCode !== undefined ? patch.hexCode.trim().toUpperCase() : current.hex_code,
        image_path: patch.imagePath !== undefined ? patch.imagePath : current.image_path,
        sort_order: patch.sortOrder ?? current.sort_order,
        is_active: patch.isActive ?? current.is_active,
        updated_at: now(),
      };
      colorVariants.set(variantId, updated);
      return { ...updated };
    },

    async deleteModelColorVariant(modelId, variantId) {
      const current = colorVariants.get(variantId);
      if (!current || current.model_id !== modelId) return null;
      colorVariants.delete(variantId);
      return { ...current };
    },

    async reorderModelColorVariants(modelId, items: ReorderModelColorVariantsDto['items']) {
      for (const item of items) {
        const current = colorVariants.get(item.id);
        if (!current || current.model_id !== modelId) {
          throw new AppError('Sebagian varian warna tidak ditemukan pada model pakaian ini.', 400);
        }
      }
      for (const item of items) {
        const current = colorVariants.get(item.id)!;
        colorVariants.set(item.id, { ...current, sort_order: item.sortOrder, updated_at: now() });
      }
      return this.listModelColorVariants(modelId, true);
    },

    async listFabrics() {
      return { fabrics: [...fabrics.values()], colorsByFabric: new Map() };
    },
    async findFabricById(id) {
      return fabrics.get(id) ?? null;
    },
    async createFabric(_input: CreateFabricDto): Promise<FabricRow> {
      throw new AppError('Unused', 500);
    },
    async updateFabric(_id: number, _patch: UpdateFabricDto) {
      return null;
    },
    async deactivateFabric() {
      return null;
    },
    async hardDeleteFabric() {
      return null;
    },
    async listFabricColors() {
      return [];
    },
    async findFabricColorById() {
      return null;
    },
    async createFabricColor(_fid: number, _input: CreateFabricColorDto): Promise<FabricColorRow> {
      throw new AppError('Unused', 500);
    },
    async updateFabricColor(_fid: number, _cid: number, _patch: UpdateFabricColorDto) {
      return null;
    },
    async deactivateFabricColor() {
      return null;
    },
    async hardDeleteFabricColor() {
      return null;
    },
    async listSizes() {
      return [...sizes.values()];
    },
    async findSizeById() {
      return null;
    },
    async createSize(_input: CreateSizeDto): Promise<SizeRow> {
      throw new AppError('Unused', 500);
    },
    async updateSize(_id: number, _patch: UpdateSizeDto) {
      return null;
    },
    async deactivateSize() {
      return null;
    },
    async hardDeleteSize() {
      return null;
    },
    async listPrintSizes() {
      return [...printSizes.values()];
    },
    async findPrintSizeById() {
      return null;
    },
    async createPrintSize(_input: CreatePrintSizeDto): Promise<PrintSizeRow> {
      throw new AppError('Unused', 500);
    },
    async updatePrintSize(_id: number, _patch: UpdatePrintSizeDto) {
      return null;
    },
    async deactivatePrintSize() {
      return null;
    },
    async hardDeletePrintSize() {
      return null;
    },
    async listPaymentAccounts() {
      return [] as PaymentAccountRow[];
    },
    async findPaymentAccountById() {
      return null;
    },
    async createPaymentAccount(_input: CreatePaymentAccountDto): Promise<PaymentAccountRow> {
      throw new AppError('Unused', 500);
    },
    async updatePaymentAccount(_id: number, _patch: UpdatePaymentAccountDto) {
      return null;
    },
    async deactivatePaymentAccount() {
      return null;
    },
    async listSettings() {
      return settings;
    },
    async updateSettingsAtomically() {
      return settings;
    },
  };

  const catalogRepo: CatalogRepository = {
    async listActiveCategories() {
      return [];
    },
    async listActiveCollections() {
      return [];
    },
    async listActiveModels() {
      const list = [...models.values()]
        .filter((m) => m.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      const fabricIdsByModel = new Map<number, number[]>();
      const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();
      for (const m of list) {
        fabricIdsByModel.set(m.id, [...(modelFabrics.get(m.id) ?? new Set<number>())]);
        colorVariantsByModel.set(
          m.id,
          [...colorVariants.values()]
            .filter((v) => v.model_id === m.id && v.is_active)
            .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
        );
      }
      return {
        models: list.map((m) => ({ ...m })),
        fabricIdsByModel,
        categoriesById: new Map(),
        collectionsById: new Map(),
        colorVariantsByModel,
      };
    },
    async findActiveModelDetailBySlug(slug: string) {
      const model = [...models.values()].find((m) => m.slug === slug && m.is_active);
      if (!model) return null;
      const linkedIds = [...(modelFabrics.get(model.id) ?? new Set<number>())];
      const modelFabricRows = linkedIds
        .map((id) => fabrics.get(id))
        .filter((f): f is FabricRow => Boolean(f && f.is_active));
      const colorsByFabric = new Map<number, FabricColorRow[]>();
      for (const f of modelFabricRows) {
        colorsByFabric.set(
          f.id,
          [...fabricColors.values()].filter((c) => c.fabric_id === f.id && c.is_active)
        );
      }
      const activeVariants = [...colorVariants.values()]
        .filter((v) => v.model_id === model.id && v.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
      return {
        model: { ...model },
        category: null,
        collection: null,
        fabrics: modelFabricRows,
        colorsByFabric,
        colorVariants: activeVariants,
      };
    },
    async listActiveFabrics() {
      return { fabrics: [...fabrics.values()], colorsByFabric: new Map() };
    },
    async listActiveSizes() {
      return [...sizes.values()];
    },
    async listActivePrintSizes() {
      return [...printSizes.values()];
    },
    async listPublicSettings() {
      return settings;
    },
    async listActivePaymentAccounts() {
      return [];
    },
    async loadPricingReferenceData(_lookup: PricingLookupIds) {
      const modelsById = new Map<number, GarmentModelRow>();
      for (const m of models.values()) {
        modelsById.set(m.id, { ...m });
      }
      const compatibleModelFabrics = new Set<string>();
      for (const [mid, fids] of modelFabrics.entries()) {
        for (const fid of fids) {
          compatibleModelFabrics.add(`${mid}:${fid}`);
        }
      }
      const colorVariantsByModelId = new Map<number, ModelColorVariantRow[]>();
      for (const v of colorVariants.values()) {
        const list = colorVariantsByModelId.get(v.model_id) ?? [];
        list.push({ ...v });
        colorVariantsByModelId.set(v.model_id, list);
      }
      return {
        modelsById,
        fabricsById: new Map(fabrics),
        compatibleModelFabrics,
        fabricColorsById: new Map(fabricColors),
        colorVariantsByModelId,
        sizesById: new Map(sizes),
        printSizesById: new Map(printSizes),
        dpMinQty: 12,
        dpPercent: 70,
      };
    },
  };

  const cartRepo: CartRepository = {
    async listByUser(userId) {
      return [...cartItems.values()].filter((c) => c.user_id === userId);
    },
    async findByUuidAndUser(userId, cartItemUuid) {
      const row = cartItems.get(cartItemUuid);
      return row && row.user_id === userId ? row : null;
    },
    async createAtomic(input) {
      const created: CartItemRow = {
        id: cartIdSeq++,
        cart_item_uuid: crypto.randomUUID(),
        user_id: input.userId,
        model_id: input.modelId,
        fabric_id: input.fabricId,
        config: input.config,
        config_version: 1,
        created_at: now(),
        updated_at: now(),
      };
      cartItems.set(created.cart_item_uuid, created);
      return created;
    },
    async updateAtomic(input) {
      const current = cartItems.get(input.cartItemUuid);
      if (!current || current.user_id !== input.userId) return null;
      const previousConfig = current.config;
      const updated: CartItemRow = {
        ...current,
        model_id: input.modelId,
        fabric_id: input.fabricId,
        config: input.config,
        updated_at: now(),
      };
      cartItems.set(updated.cart_item_uuid, updated);
      return { updated, previousConfig, otherCartItems: [] };
    },
    async deleteAtomic(userId, cartItemUuid) {
      const current = cartItems.get(cartItemUuid);
      if (!current || current.user_id !== userId) return null;
      cartItems.delete(cartItemUuid);
      return { deleted: current, remainingCartItems: [] };
    },
  };

  const USER_CUSTOMER = {
    id: 501,
    userUuid: '55555555-5555-4555-8555-555555555555',
    fullName: 'Pelanggan Varian',
    email: 'varian@example.com',
    whatsapp: '6281234567890',
    role: USER_ROLE.USER,
    tokenVersion: 1,
  };

  const fakeClient = {
    async query<T extends QueryResultRow = QueryResultRow>(
      sql: string,
      params: unknown[] = []
    ): Promise<QueryResult<T>> {
      if (sql.includes('FROM users')) {
        return makeQueryResult([
          {
            id: USER_CUSTOMER.id,
            user_uuid: USER_CUSTOMER.userUuid,
            full_name: USER_CUSTOMER.fullName,
            whatsapp: USER_CUSTOMER.whatsapp,
          } as unknown as T,
        ]);
      }
      if (sql.includes('FROM orders') && sql.includes('idempotency_key')) {
        return makeQueryResult([]);
      }
      if (sql.includes('FROM cart_items') && sql.includes('FOR UPDATE')) {
        const uuids = (params[1] as string[]) ?? [];
        const matched = [...cartItems.values()].filter(
          (row) => row.user_id === params[0] && uuids.includes(row.cart_item_uuid)
        );
        return makeQueryResult(matched as unknown as T[]);
      }
      if (sql.includes('FROM cart_items') && !sql.includes('DELETE')) {
        return makeQueryResult([]);
      }
      if (sql.includes('FROM app_settings')) {
        return makeQueryResult([{ setting_value: '24' } as unknown as T]);
      }
      if (sql.includes('INSERT INTO orders')) {
        const id = orderIdSeq++;
        return makeQueryResult([
          {
            id,
            transaction_uuid: crypto.randomUUID(),
            order_code: String(params[0]),
          } as unknown as T,
        ]);
      }
      if (sql.includes('INSERT INTO order_items')) {
        // Simulasikan CHECK constraint chk_oi_color yang diperbarui migrasi 006
        const fabricColorId = params[5] as number | null;
        const isCustomColor = Boolean(params[6]);
        const colorName = String(params[7] ?? '').trim();
        if (!isCustomColor && fabricColorId === null && colorName.length === 0) {
          throw new Error('chk_oi_color violated');
        }
        insertedOrderItems.push({
          order_id: Number(params[0]),
          model_id: Number(params[1]),
          fabric_id: Number(params[2]),
          fabric_color_id: fabricColorId,
          is_custom_color: isCustomColor,
          color_name: colorName,
          color_hex: (params[8] as string | null) ?? null,
        });
        return makeQueryResult([{ id: orderItemIdSeq++ } as unknown as T]);
      }
      if (sql.includes('INSERT INTO payments')) {
        return makeQueryResult([
          {
            id: paymentIdSeq++,
            payment_uuid: crypto.randomUUID(),
          } as unknown as T,
        ]);
      }
      if (sql.includes('DELETE FROM cart_items')) {
        const uuids = Array.isArray(params[1]) ? (params[1] as string[]) : [];
        for (const uuid of uuids) {
          cartItems.delete(uuid);
        }
        return makeQueryResult([]);
      }
      return makeQueryResult([]);
    },
  } as unknown as PoolClient;

  const rawOrderRepo = createOrderModel({
    query: async () => makeQueryResult([]),
    withTransaction: async (fn) => fn(fakeClient),
  });

  const orderRepo = {
    ...rawOrderRepo,
    async findOrderDetailByUuid(transactionUuid: string) {
      if (insertedOrderItems.length === 0) return null;
      return {
        order: {
          id: 1,
          transaction_uuid: transactionUuid,
          order_code: 'YNG-VARIAN',
          user_id: USER_CUSTOMER.id,
          source: 'WEBSITE',
          idempotency_key: null,
          customer_name: USER_CUSTOMER.fullName,
          customer_whatsapp: USER_CUSTOMER.whatsapp,
          fulfillment_type: FULFILLMENT_TYPE.PICKUP,
          province_name: null,
          city_name: null,
          district_name: null,
          postal_code: null,
          full_address: null,
          total_qty: 4,
          dp_min_qty_snapshot: 12,
          is_dp_eligible: false,
          payment_scheme: PAYMENT_SCHEME.FULL,
          dp_percent_snapshot: null,
          subtotal_amount: 455000,
          discount_amount: 0,
          discount_note: null,
          shipping_cost: 0,
          grand_total: 455000,
          dp_required_amount: 455000,
          remaining_balance: 455000,
          refunded_amount: 0,
          production_status: 'NEW_ORDER',
          design_status: 'PENDING',
          design_review_notes: null,
          admin_notes: null,
          estimated_finish_date: null,
          shipping_courier: null,
          shipping_service: null,
          tracking_receipt_number: null,
          shipped_at: null,
          payment_due_at: now(),
          cancelled_reason: null,
          cancelled_at: null,
          completed_at: null,
          cancel_request_status: 'NONE',
          cancel_request_reason: null,
          cancel_request_refund_info: null,
          cancel_requested_at: null,
          cancel_request_resolved_at: null,
          cancel_request_admin_note: null,
          created_at: now(),
          updated_at: now(),
        },
        items: insertedOrderItems.map((item, idx) => ({
          id: idx + 1,
          order_id: item.order_id,
          model_id: item.model_id,
          fabric_id: item.fabric_id,
          model_name: models.get(item.model_id)?.name ?? 'Model',
          fabric_name: 'Cotton Combed 24s',
          fabric_color_id: item.fabric_color_id,
          is_custom_color: item.is_custom_color,
          color_name: item.color_name,
          color_hex: item.color_hex,
          needs_design_help: false,
          production_notes: null,
          locked_base_price: 95000,
          locked_fabric_price: 0,
          item_qty: 1,
          line_subtotal: 95000,
        })),
        itemSizes: [],
        itemPrints: [],
        payments: [],
        qcPhotos: [],
        statusHistory: [],
      };
    },
  } as ReturnType<typeof createOrderModel>;

  const adminMasterService = createAdminMasterService({
    masterRepo,
    catalogStorage: {
      upload: vi.fn(async (_bucket, filePath) => ({ id: '1', path: filePath, fullPath: filePath })),
      remove: vi.fn(async (bucket, paths) => {
        const list = Array.isArray(paths) ? [...paths] : [paths];
        removedCatalogPaths.push({ bucket, paths: list });
        return [];
      }),
    },
    getPublicCatalogUrl: (filePath) => (filePath ? `${STORAGE_PUBLIC_BASE}/${filePath}` : null),
  });

  const catalogService = createCatalogService({
    catalogRepo,
    getPublicCatalogUrl: (filePath) => (filePath ? `${STORAGE_PUBLIC_BASE}/${filePath}` : null),
  });

  const pricingService = createPricingService({ catalogRepo });
  const cartService = createCartService({
    cartRepo,
    catalogRepo,
    removeStorageFiles: vi.fn(async () => []),
  });
  const orderService = createOrderService({
    orderRepo,
    catalogRepo,
    storage: {
      upload: vi.fn(async (_bucket, filePath) => ({ id: '1', path: filePath, fullPath: filePath })),
      download: vi.fn(async () => Buffer.from('')),
      move: vi.fn(async () => ({ message: 'ok' })),
      remove: vi.fn(async () => []),
      getSignedUrl: vi.fn(async () => 'https://signed.example.test/file'),
    },
    getPublicCatalogUrl: (filePath) => (filePath ? `${STORAGE_PUBLIC_BASE}/${filePath}` : null),
  });

  function reset() {
    modelIdSeq = 1;
    cartIdSeq = 1;
    orderIdSeq = 1;
    orderItemIdSeq = 1;
    paymentIdSeq = 1;
    models.clear();
    colorVariants.clear();
    modelFabrics.clear();
    cartItems.clear();
    insertedOrderItems.length = 0;
    removedCatalogPaths.length = 0;
  }

  return {
    reset,
    models,
    colorVariants,
    modelFabrics,
    cartItems,
    insertedOrderItems,
    removedCatalogPaths,
    adminMasterService,
    catalogService,
    pricingService,
    cartService,
    orderService,
    USER_CUSTOMER,
  };
}

describe('Paket C — Mode Warna per Model & Multi-Varian Warna (+ Foto Otomatis)', () => {
  const store = createInMemoryColorVariantsEnv();

  const adminUser: AuthDbUserRow = {
    id: 1,
    user_uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    role: USER_ROLE.ADMIN,
    full_name: 'Admin Studio',
    email: 'admin@yng.test',
    whatsapp: null,
    is_active: true,
    token_version: 1,
  };

  const customerUser: AuthDbUserRow = {
    id: store.USER_CUSTOMER.id,
    user_uuid: store.USER_CUSTOMER.userUuid,
    role: USER_ROLE.USER,
    full_name: store.USER_CUSTOMER.fullName,
    email: store.USER_CUSTOMER.email,
    whatsapp: store.USER_CUSTOMER.whatsapp,
    is_active: true,
    token_version: 1,
  };

  let server: http.Server;
  let baseUrl: string;
  let adminCookie: string;
  let userCookie: string;

  beforeAll(async () => {
    const authMiddleware = createRequireAuth(async (userUuid) => {
      if (userUuid === adminUser.user_uuid) return adminUser;
      if (userUuid === customerUser.user_uuid) return customerUser;
      return null;
    });

    const userOnlyAuth: RequestHandler = (req, _res, next) => {
      req.user = store.USER_CUSTOMER;
      next();
    };

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api', originCheck);
    app.use(
      '/api/admin',
      createAdminRouter({
        requireAuthMiddleware: authMiddleware,
        masterService: store.adminMasterService,
      })
    );
    app.use(
      '/api',
      createPublicRouter({
        catalogService: store.catalogService,
        pricingService: store.pricingService,
        requireAuthMiddleware: authMiddleware,
      })
    );
    app.use(
      '/api/cart',
      createCartRouter({
        requireAuthMiddleware: userOnlyAuth,
        cartService: store.cartService,
      })
    );
    app.use(
      '/api/orders',
      createOrderRouter({
        requireAuthMiddleware: userOnlyAuth,
        orderService: store.orderService,
      })
    );
    app.use(notFoundHandler);
    app.use(errorHandler);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    adminCookie = `${env.cookieName}=${signAuthToken({
      userUuid: adminUser.user_uuid,
      role: USER_ROLE.ADMIN,
      tokenVersion: adminUser.token_version,
    })}`;
    userCookie = `${env.cookieName}=${signAuthToken({
      userUuid: customerUser.user_uuid,
      role: USER_ROLE.USER,
      tokenVersion: customerUser.token_version,
    })}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    store.reset();
  });

  function adminHeaders(cookie = adminCookie): Record<string, string> {
    return {
      Origin: 'http://localhost:5173',
      Cookie: cookie,
      'Content-Type': 'application/json',
    };
  }

  function userHeaders(): Record<string, string> {
    return {
      Origin: 'http://localhost:5173',
      Cookie: userCookie,
      'Content-Type': 'application/json',
    };
  }

  it('Admin dapat mengelola CRUD & reorder varian warna model, memvalidasi hex/duplikat/folder, serta membersihkan foto lama saat update/delete', async () => {
    // 1. Buat model baru dengan colorMode VARIANTS + varian awal
    const hexPath1 = 'model-variants/11111111111111111111111111111111.webp';
    const hexPath2 = 'model-variants/22222222222222222222222222222222.webp';
    const hexPath3 = 'model-variants/33333333333333333333333333333333.png';

    const createModelRes = await fetch(`${baseUrl}/api/admin/models`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({
        slug: 'hoodie-basic-studio',
        name: 'Hoodie Basic Studio',
        basePrice: 175000,
        imagePath: 'models/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp',
        colorMode: MODEL_COLOR_MODE.VARIANTS,
        allowCustomColor: false,
        colorVariants: [
          { name: 'Jet Black', hexCode: '#111111', imagePath: hexPath1, sortOrder: 0 },
          { name: 'Mist Grey', hexCode: '#d4d4d4', imagePath: hexPath2, sortOrder: 1 },
        ],
      }),
    });
    expect(createModelRes.status).toBe(201);
    const createdModel = ((await createModelRes.json()) as { data: GarmentModelDto }).data;
    expect(createdModel.colorMode).toBe(MODEL_COLOR_MODE.VARIANTS);
    expect(createdModel.colorVariants).toHaveLength(2);
    expect(createdModel.colorVariants[0]?.imageUrl).toBe(`${STORAGE_PUBLIC_BASE}/${hexPath1}`);
    expect(createdModel.colorVariants[1]?.hexCode).toBe('#D4D4D4');

    // 2. Proteksi role USER (403) dan Guest (401)
    expect(
      (
        await fetch(`${baseUrl}/api/admin/models/${createdModel.id}/color-variants`, {
          headers: { Origin: 'http://localhost:5173', Cookie: userCookie },
        })
      ).status
    ).toBe(403);
    expect(
      (await fetch(`${baseUrl}/api/admin/models/${createdModel.id}/color-variants`)).status
    ).toBe(401);

    // 3. Validasi hex invalid (400), path folder salah (400), dan nama duplikat case-insensitive (409)
    expect(
      (
        await fetch(`${baseUrl}/api/admin/models/${createdModel.id}/color-variants`, {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({ name: 'Olive', hexCode: 'invalid' }),
        })
      ).status
    ).toBe(400);

    expect(
      (
        await fetch(`${baseUrl}/api/admin/models/${createdModel.id}/color-variants`, {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({
            name: 'Olive',
            hexCode: '#556B2F',
            imagePath: 'fabrics/11111111111111111111111111111111.webp',
          }),
        })
      ).status
    ).toBe(400);

    expect(
      (
        await fetch(`${baseUrl}/api/admin/models/${createdModel.id}/color-variants`, {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({ name: 'jet black', hexCode: '#000000' }),
        })
      ).status
    ).toBe(409);

    // 4. Tambah varian ke-3 yang nonaktif, lalu uji GET default vs ?includeInactive=true
    const addInactiveRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          name: 'Deep Olive',
          hexCode: '#4A5D23',
          sortOrder: 2,
          isActive: false,
        }),
      }
    );
    expect(addInactiveRes.status).toBe(201);
    const addedVariant = ((await addInactiveRes.json()) as { data: ModelColorVariantDto }).data;

    // Nama warna sama pada model berbeda tetap diizinkan (201)
    const model2Res = await fetch(`${baseUrl}/api/admin/models`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({
        slug: 'tee-basic-studio',
        name: 'Tee Basic Studio',
        basePrice: 85000,
        colorMode: MODEL_COLOR_MODE.VARIANTS,
      }),
    });
    const model2 = ((await model2Res.json()) as { data: GarmentModelDto }).data;
    expect(
      (
        await fetch(`${baseUrl}/api/admin/models/${model2.id}/color-variants`, {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({ name: 'Jet Black', hexCode: '#111111' }),
        })
      ).status
    ).toBe(201);

    const activeOnlyRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants`,
      { headers: { Cookie: adminCookie } }
    );
    expect(((await activeOnlyRes.json()) as { data: ModelColorVariantDto[] }).data).toHaveLength(2);

    const allVariantsRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants?includeInactive=true`,
      { headers: { Cookie: adminCookie } }
    );
    const allVariants = ((await allVariantsRes.json()) as { data: ModelColorVariantDto[] }).data;
    expect(allVariants).toHaveLength(3);

    // 5. Reorder varian warna (Mist Grey -> urutan 0, Jet Black -> urutan 1)
    const jetBlack = createdModel.colorVariants[0]!;
    const mistGrey = createdModel.colorVariants[1]!;
    const reorderRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants/reorder`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify({
          items: [
            { id: mistGrey.id, sortOrder: 0 },
            { id: jetBlack.id, sortOrder: 1 },
            { id: addedVariant.id, sortOrder: 2 },
          ],
        }),
      }
    );
    expect(reorderRes.status).toBe(200);
    const reordered = ((await reorderRes.json()) as { data: ModelColorVariantDto[] }).data;
    expect(reordered.map((v) => v.name)).toEqual(['Mist Grey', 'Jet Black', 'Deep Olive']);

    // 6. Katalog publik hanya menampilkan varian aktif sesuai urutan + imageUrl
    const publicListRes = await fetch(`${baseUrl}/api/catalog/models`);
    expect(publicListRes.status).toBe(200);
    const publicModels = ((await publicListRes.json()) as { data: PublicGarmentModelDto[] }).data;
    const publicHoodie = publicModels.find((m) => m.id === createdModel.id);
    expect(publicHoodie?.colorMode).toBe(MODEL_COLOR_MODE.VARIANTS);
    expect(publicHoodie?.colorVariants.map((v) => v.name)).toEqual(['Mist Grey', 'Jet Black']);

    const publicDetailRes = await fetch(`${baseUrl}/api/catalog/models/hoodie-basic-studio`);
    expect(publicDetailRes.status).toBe(200);
    const publicDetail = ((await publicDetailRes.json()) as { data: PublicModelDetailDto }).data;
    expect(publicDetail.colorVariants).toHaveLength(2);
    expect(publicDetail.colorVariants[0]?.imageUrl).toBe(`${STORAGE_PUBLIC_BASE}/${hexPath2}`);

    // 7. PATCH ganti foto varian memicu cleanup foto lama & DELETE varian menghapus foto
    const patchVariantRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants/${jetBlack.id}`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify({ imagePath: hexPath3, name: 'Pitch Black' }),
      }
    );
    expect(patchVariantRes.status).toBe(200);
    expect(store.removedCatalogPaths).toContainEqual({
      bucket: STORAGE_BUCKETS.CATALOG,
      paths: [hexPath1],
    });

    const deleteVariantRes = await fetch(
      `${baseUrl}/api/admin/models/${createdModel.id}/color-variants/${jetBlack.id}`,
      {
        method: 'DELETE',
        headers: adminHeaders(),
      }
    );
    expect(deleteVariantRes.status).toBe(200);
    expect(store.removedCatalogPaths).toContainEqual({
      bucket: STORAGE_BUCKETS.CATALOG,
      paths: [hexPath3],
    });
  });

  it('Mendukung pricing quote, cart, dan checkout order untuk seluruh 3 mode warna (FIXED, VARIANTS, FABRIC_PRESET)', async () => {
    // Siapkan 3 model berbeda mode warna yang terhubung dengan fabricId 10
    const modelFixed = await store.adminMasterService.createModel({
      slug: 'graphic-tee-light-grey',
      name: 'Graphic Tee Light Grey',
      basePrice: 120000,
      colorMode: MODEL_COLOR_MODE.FIXED,
      defaultColorName: 'Light Grey',
      defaultColorHex: '#D1D5DB',
      allowCustomColor: false,
    });
    await store.adminMasterService.replaceModelFabrics(modelFixed.id, [10]);

    const modelVariants = await store.adminMasterService.createModel({
      slug: 'basic-boxy-tee',
      name: 'Basic Boxy Tee',
      basePrice: 95000,
      colorMode: MODEL_COLOR_MODE.VARIANTS,
      allowCustomColor: true,
      colorVariants: [
        { name: 'Cream', hexCode: '#F5F0E6', isActive: true, sortOrder: 0 },
        { name: 'Arsip Merah', hexCode: '#991B1B', isActive: false, sortOrder: 1 },
      ],
    });
    await store.adminMasterService.replaceModelFabrics(modelVariants.id, [10]);

    const modelPreset = await store.adminMasterService.createModel({
      slug: 'custom-polo-preset',
      name: 'Custom Polo Preset',
      basePrice: 110000,
      colorMode: MODEL_COLOR_MODE.FABRIC_PRESET,
    });
    await store.adminMasterService.replaceModelFabrics(modelPreset.id, [10]);

    // A. Mode FIXED: quote berhasil tanpa fabricColorId; custom color ditolak (400) karena allowCustomColor = false
    const fixedQuoteRes = await fetch(`${baseUrl}/api/pricing/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            modelId: modelFixed.id,
            fabricId: 10,
            isCustomColor: false,
            colorName: 'Light Grey',
            sizes: [{ sizeId: 1, qty: 2 }],
          },
        ],
      }),
    });
    expect(fixedQuoteRes.status).toBe(200);
    const fixedQuote = ((await fixedQuoteRes.json()) as { data: PricingQuoteResponseDto }).data;
    expect(fixedQuote.items[0]?.colorName).toBe('Light Grey');
    expect(fixedQuote.items[0]?.colorHex).toBe('#D1D5DB');
    expect(fixedQuote.items[0]?.fabricColorId).toBeNull();
    expect(fixedQuote.subtotalAmount).toBe(240000);

    const fixedCustomRejected = await fetch(`${baseUrl}/api/pricing/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            modelId: modelFixed.id,
            fabricId: 10,
            isCustomColor: true,
            colorName: 'Navy Custom',
            sizes: [{ sizeId: 1, qty: 1 }],
          },
        ],
      }),
    });
    expect(fixedCustomRejected.status).toBe(400);

    // B. Mode VARIANTS: varian aktif (200), varian nonaktif (400), warna custom saat allowCustomColor=true (200)
    const variantsQuoteRes = await fetch(`${baseUrl}/api/pricing/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            modelId: modelVariants.id,
            fabricId: 10,
            isCustomColor: false,
            colorName: 'cream',
            sizes: [{ sizeId: 1, qty: 3 }],
          },
          {
            modelId: modelVariants.id,
            fabricId: 10,
            isCustomColor: true,
            colorName: 'Olive Sage',
            colorHex: '#6B7D5C',
            sizes: [{ sizeId: 1, qty: 1 }],
          },
        ],
      }),
    });
    expect(variantsQuoteRes.status).toBe(200);
    const variantsQuote = ((await variantsQuoteRes.json()) as { data: PricingQuoteResponseDto })
      .data;
    expect(variantsQuote.items[0]?.colorName).toBe('Cream');
    expect(variantsQuote.items[0]?.colorHex).toBe('#F5F0E6');
    expect(variantsQuote.items[1]?.isCustomColor).toBe(true);
    expect(variantsQuote.items[1]?.colorName).toBe('Olive Sage');

    const inactiveVariantRejected = await fetch(`${baseUrl}/api/pricing/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            modelId: modelVariants.id,
            fabricId: 10,
            isCustomColor: false,
            colorName: 'Arsip Merah',
            sizes: [{ sizeId: 1, qty: 1 }],
          },
        ],
      }),
    });
    expect(inactiveVariantRejected.status).toBe(400);

    // C. Masukkan ketiga mode ke Keranjang (POST /api/cart/items) dan verifikasi isAvailable & harga
    const addFixedCartRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: userHeaders(),
      body: JSON.stringify({
        modelId: modelFixed.id,
        fabricId: 10,
        isCustomColor: false,
        sizes: [{ sizeId: 1, qty: 2 }],
      }),
    });
    expect(addFixedCartRes.status).toBe(201);
    const fixedCartItem = ((await addFixedCartRes.json()) as { data: CartItemDto }).data;
    expect(fixedCartItem.config.colorName).toBe('Light Grey');
    expect(fixedCartItem.config.colorHex).toBe('#D1D5DB');
    expect(fixedCartItem.isAvailable).toBe(true);

    const addVariantCartRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: userHeaders(),
      body: JSON.stringify({
        modelId: modelVariants.id,
        fabricId: 10,
        isCustomColor: false,
        colorName: 'Cream',
        sizes: [{ sizeId: 2, qty: 1 }],
      }),
    });
    expect(addVariantCartRes.status).toBe(201);
    const variantCartItem = ((await addVariantCartRes.json()) as { data: CartItemDto }).data;
    expect(variantCartItem.config.colorName).toBe('Cream');
    expect(variantCartItem.lineSubtotal).toBe(105000);

    const addPresetCartRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: userHeaders(),
      body: JSON.stringify({
        modelId: modelPreset.id,
        fabricId: 10,
        fabricColorId: 100,
        sizes: [{ sizeId: 1, qty: 1 }],
      }),
    });
    expect(addPresetCartRes.status).toBe(201);
    const presetCartItem = ((await addPresetCartRes.json()) as { data: CartItemDto }).data;

    const cartListRes = await fetch(`${baseUrl}/api/cart/items`, { headers: userHeaders() });
    expect(cartListRes.status).toBe(200);
    const cartList = ((await cartListRes.json()) as { data: CartListResponseDto }).data;
    expect(cartList.items).toHaveLength(3);
    expect(cartList.items.every((item) => item.isAvailable)).toBe(true);

    // D. Checkout semua 3 item ke Order (POST /api/orders) tanpa terbentur CHECK warna
    const checkoutRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: userHeaders(),
      body: JSON.stringify({
        cartItemUuids: [
          fixedCartItem.cartItemUuid,
          variantCartItem.cartItemUuid,
          presetCartItem.cartItemUuid,
        ],
        fulfillmentType: FULFILLMENT_TYPE.PICKUP,
        paymentScheme: PAYMENT_SCHEME.FULL,
      }),
    });
    expect(checkoutRes.status).toBe(201);
    const createdOrder = ((await checkoutRes.json()) as { data: OrderDetailDto }).data;
    expect(createdOrder.transactionUuid).toBeTruthy();

    expect(store.insertedOrderItems).toHaveLength(3);
    expect(store.insertedOrderItems[0]).toMatchObject({
      model_id: modelFixed.id,
      fabric_color_id: null,
      is_custom_color: false,
      color_name: 'Light Grey',
      color_hex: '#D1D5DB',
    });
    expect(store.insertedOrderItems[1]).toMatchObject({
      model_id: modelVariants.id,
      fabric_color_id: null,
      is_custom_color: false,
      color_name: 'Cream',
      color_hex: '#F5F0E6',
    });
    expect(store.insertedOrderItems[2]).toMatchObject({
      model_id: modelPreset.id,
      fabric_color_id: 100,
      is_custom_color: false,
      color_name: 'Hitam Solid',
      color_hex: '#111111',
    });
  });
});
