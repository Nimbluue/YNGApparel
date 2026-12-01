import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  COLLECTION_STATUS,
  MODEL_COLOR_MODE,
  USER_ROLE,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type CreateCatalogCategoryDto,
  type CreateCatalogCollectionDto,
  type CreateFabricColorDto,
  type CreateFabricDto,
  type CreateGarmentModelDto,
  type CreateModelColorVariantDto,
  type CreatePrintSizeDto,
  type CreateSizeDto,
  type FabricColorDto,
  type FabricDto,
  type GarmentModelDto,
  type HardDeleteMasterResultDto,
  type PrintSizeDto,
  type SizeDto,
} from '@yng/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
const { createAdminRouter } = await import('../src/routes/adminRoutes.js');
const { createAdminMasterService } = await import('../src/services/adminMasterService.js');

const STORAGE_PUBLIC_BASE = 'https://cdn.example.test/storage/v1/object/public/catalog';

function createInMemoryHardDeleteStore() {
  const now = () => '2026-12-01T08:00:00.000Z';
  let modelIdSeq = 1;
  let fabricIdSeq = 1;
  let colorIdSeq = 1;
  let sizeIdSeq = 1;
  let printSizeIdSeq = 1;

  const categories = new Map<string, CatalogCategoryRow>();
  const collections = new Map<string, CatalogCollectionRow>();
  const models = new Map<number, GarmentModelRow>();
  const modelVariants = new Map<string, ModelColorVariantRow>();
  const modelFabrics = new Map<number, Set<number>>();
  const cartModelLinks = new Map<string, { model_id: number; fabric_id: number }>();
  const wishlistLinks = new Set<string>(); // `${userId}:${modelId}`
  const fabrics = new Map<number, FabricRow>();
  const fabricColors = new Map<number, FabricColorRow>();
  const sizes = new Map<number, SizeRow>();
  const printSizes = new Map<number, PrintSizeRow>();

  // Usage tracker representing persisted order records
  const modelOrderIds = new Map<number, Set<number>>();
  const fabricOrderIds = new Map<number, Set<number>>();
  const fabricColorOrderIds = new Map<number, Set<number>>();
  const sizeOrderIds = new Map<number, Set<number>>();
  const printSizeOrderIds = new Map<number, Set<number>>();

  const removeMock = vi.fn(
    async (_bucket: string, _paths: string | readonly string[]) => [] as unknown[]
  );

  function countActiveModelsForCategory(categoryId: string): number {
    return [...models.values()].filter((m) => m.is_active && m.category_id === categoryId).length;
  }

  function countActiveModelsForCollection(collectionId: string): number {
    return [...models.values()].filter((m) => m.is_active && m.collection_id === collectionId)
      .length;
  }

  function countModelOrders(modelId: number): number {
    return modelOrderIds.get(modelId)?.size ?? 0;
  }

  function countFabricColorOrders(colorId: number): number {
    return fabricColorOrderIds.get(colorId)?.size ?? 0;
  }

  function countFabricOrders(fabricId: number): number {
    const orderSet = new Set<number>(fabricOrderIds.get(fabricId) ?? []);
    for (const fc of fabricColors.values()) {
      if (fc.fabric_id === fabricId) {
        for (const oid of fabricColorOrderIds.get(fc.id) ?? []) {
          orderSet.add(oid);
        }
      }
    }
    return orderSet.size;
  }

  function countSizeOrders(sizeId: number): number {
    return sizeOrderIds.get(sizeId)?.size ?? 0;
  }

  function countPrintSizeOrders(printSizeId: number): number {
    return printSizeOrderIds.get(printSizeId)?.size ?? 0;
  }

  const masterRepo: MasterRepository = {
    async listCategories(includeInactive) {
      return [...categories.values()]
        .filter((c) => includeInactive || c.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((c) => ({ ...c, active_model_count: countActiveModelsForCategory(c.id) }));
    },
    async findCategoryById(id) {
      const c = categories.get(id);
      return c ? { ...c, active_model_count: countActiveModelsForCategory(c.id) } : null;
    },
    async createCategory(input: CreateCatalogCategoryDto) {
      const created: CatalogCategoryRow = {
        id: crypto.randomUUID(),
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        size_chart_image_path: input.sizeChartImagePath ?? null,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        active_model_count: 0,
        created_at: now(),
        updated_at: now(),
      };
      categories.set(created.id, created);
      return { ...created };
    },
    async updateCategory(id, patch) {
      const current = categories.get(id);
      if (!current) return null;
      const updated = {
        ...current,
        ...patch,
        size_chart_image_path:
          patch.sizeChartImagePath !== undefined
            ? patch.sizeChartImagePath
            : current.size_chart_image_path,
        sort_order: patch.sortOrder ?? current.sort_order,
        is_active: patch.isActive ?? current.is_active,
        updated_at: now(),
      };
      categories.set(id, updated);
      return { ...updated, active_model_count: countActiveModelsForCategory(id) };
    },
    async deactivateCategory(id) {
      const current = categories.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false, updated_at: now() };
      categories.set(id, updated);
      return { ...updated, active_model_count: countActiveModelsForCategory(id) };
    },
    async hardDeleteCategory(id) {
      const current = categories.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const activeCount = countActiveModelsForCategory(id);
      if (activeCount > 0) {
        throw new AppError(
          `Kategori tidak dapat dihapus permanen karena masih dipakai oleh ${activeCount} model aktif. Pindahkan atau nonaktifkan model terkait terlebih dahulu.`,
          409
        );
      }
      categories.delete(id);
      for (const [mid, m] of models.entries()) {
        if (m.category_id === id) {
          models.set(mid, { ...m, category_id: null });
        }
      }
      return {
        deleted: { ...current },
        storagePaths: current.size_chart_image_path ? [current.size_chart_image_path] : [],
      };
    },
    async reorderCategories() {
      return this.listCategories(true);
    },
    async replaceCategoryCollections() {
      return null;
    },

    async listCollections(includeInactive) {
      return [...collections.values()]
        .filter((c) => includeInactive || c.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((c) => ({ ...c, active_model_count: countActiveModelsForCollection(c.id) }));
    },
    async findCollectionById(id) {
      const c = collections.get(id);
      return c ? { ...c, active_model_count: countActiveModelsForCollection(c.id) } : null;
    },
    async createCollection(input: CreateCatalogCollectionDto) {
      const created: CatalogCollectionRow = {
        id: crypto.randomUUID(),
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        status: input.status ?? COLLECTION_STATUS.ACTIVE,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        active_model_count: 0,
        created_at: now(),
        updated_at: now(),
      };
      collections.set(created.id, created);
      return { ...created };
    },
    async updateCollection(id, patch) {
      const current = collections.get(id);
      if (!current) return null;
      const updated = {
        ...current,
        ...patch,
        sort_order: patch.sortOrder ?? current.sort_order,
        is_active: patch.isActive ?? current.is_active,
        updated_at: now(),
      };
      collections.set(id, updated);
      return { ...updated, active_model_count: countActiveModelsForCollection(id) };
    },
    async deactivateCollection(id) {
      const current = collections.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false, updated_at: now() };
      collections.set(id, updated);
      return { ...updated, active_model_count: countActiveModelsForCollection(id) };
    },
    async hardDeleteCollection(id) {
      const current = collections.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const activeCount = countActiveModelsForCollection(id);
      if (activeCount > 0) {
        throw new AppError(
          `Koleksi tidak dapat dihapus permanen karena masih dipakai oleh ${activeCount} model aktif. Pindahkan atau nonaktifkan model terkait terlebih dahulu.`,
          409
        );
      }
      collections.delete(id);
      for (const [mid, m] of models.entries()) {
        if (m.collection_id === id) {
          models.set(mid, { ...m, collection_id: null });
        }
      }
      return { deleted: { ...current } };
    },
    async reorderCollections() {
      return this.listCollections(true);
    },

    async listModels(includeInactive) {
      const list = [...models.values()]
        .filter((m) => includeInactive || m.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
        .map((m) => ({ ...m, order_usage_count: countModelOrders(m.id) }));
      const fabricIdsByModel = new Map<number, number[]>();
      const categoriesById = new Map<string, CatalogCategoryRow>();
      const collectionsById = new Map<string, CatalogCollectionRow>();
      const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();
      for (const m of list) {
        fabricIdsByModel.set(m.id, [...(modelFabrics.get(m.id) ?? new Set<number>())]);
        if (m.category_id && categories.has(m.category_id)) {
          categoriesById.set(m.category_id, categories.get(m.category_id)!);
        }
        if (m.collection_id && collections.has(m.collection_id)) {
          collectionsById.set(m.collection_id, collections.get(m.collection_id)!);
        }
        colorVariantsByModel.set(
          m.id,
          [...modelVariants.values()].filter((v) => v.model_id === m.id)
        );
      }
      return {
        models: list,
        fabricIdsByModel,
        categoriesById,
        collectionsById,
        colorVariantsByModel,
      };
    },
    async findModelById(id) {
      const m = models.get(id);
      return m ? { ...m, order_usage_count: countModelOrders(id) } : null;
    },
    async findModelFabricIds(modelId) {
      return [...(modelFabrics.get(modelId) ?? new Set<number>())];
    },
    async createModel(input: CreateGarmentModelDto) {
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
      return { ...created };
    },
    async updateModel(id, patch) {
      const current = models.get(id);
      if (!current) return null;
      const updated = {
        ...current,
        ...patch,
        base_price: patch.basePrice ?? current.base_price,
        image_path: patch.imagePath !== undefined ? patch.imagePath : current.image_path,
        category_id: patch.categoryId !== undefined ? patch.categoryId : current.category_id,
        collection_id:
          patch.collectionId !== undefined ? patch.collectionId : current.collection_id,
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
    async hardDeleteModel(id) {
      const current = models.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const orderCount = countModelOrders(id);
      if (orderCount > 0) {
        throw new AppError(
          `Model tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }
      const variantPaths: string[] = [];
      for (const [vid, variant] of modelVariants.entries()) {
        if (variant.model_id === id) {
          if (variant.image_path) {
            variantPaths.push(variant.image_path);
          }
          modelVariants.delete(vid);
        }
      }
      modelFabrics.delete(id);
      for (const [cid, cart] of cartModelLinks.entries()) {
        if (cart.model_id === id) {
          cartModelLinks.delete(cid);
        }
      }
      for (const key of [...wishlistLinks]) {
        if (key.endsWith(`:${id}`)) {
          wishlistLinks.delete(key);
        }
      }
      models.delete(id);
      const storagePaths = [current.image_path, ...variantPaths].filter((p): p is string =>
        Boolean(p)
      );
      return { deleted: { ...current }, storagePaths };
    },
    async replaceModelFabrics(modelId, fabricIds) {
      if (!models.has(modelId)) return null;
      modelFabrics.set(modelId, new Set(fabricIds));
      return [...fabricIds];
    },

    async listModelColorVariants(modelId, includeInactive) {
      return [...modelVariants.values()]
        .filter((v) => v.model_id === modelId && (includeInactive || v.is_active))
        .map((v) => ({ ...v }));
    },
    async findModelColorVariantById(modelId, variantId) {
      const v = modelVariants.get(variantId);
      return v && v.model_id === modelId ? { ...v } : null;
    },
    async createModelColorVariant(modelId, input: CreateModelColorVariantDto) {
      const created: ModelColorVariantRow = {
        id: crypto.randomUUID(),
        model_id: modelId,
        name: input.name,
        hex_code: input.hexCode,
        image_path: input.imagePath ?? null,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        created_at: now(),
        updated_at: now(),
      };
      modelVariants.set(created.id, created);
      return { ...created };
    },
    async updateModelColorVariant() {
      return null;
    },
    async deleteModelColorVariant() {
      return null;
    },
    async reorderModelColorVariants() {
      return [];
    },

    async listFabrics(includeInactive) {
      const list = [...fabrics.values()]
        .filter((f) => includeInactive || f.is_active)
        .map((f) => ({ ...f, order_usage_count: countFabricOrders(f.id) }));
      const colorsByFabric = new Map<number, FabricColorRow[]>();
      for (const f of list) {
        colorsByFabric.set(
          f.id,
          [...fabricColors.values()]
            .filter((c) => c.fabric_id === f.id && (includeInactive || c.is_active))
            .map((c) => ({ ...c, order_usage_count: countFabricColorOrders(c.id) }))
        );
      }
      return { fabrics: list, colorsByFabric };
    },
    async findFabricById(id) {
      const f = fabrics.get(id);
      return f ? { ...f, order_usage_count: countFabricOrders(id) } : null;
    },
    async createFabric(input: CreateFabricDto) {
      const created: FabricRow = {
        id: fabricIdSeq++,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        gsm_weight: input.gsmWeight ?? null,
        thickness_level: input.thicknessLevel ?? 3,
        comfort_level: input.comfortLevel ?? null,
        additional_price: input.additionalPrice ?? 0,
        image_path: input.imagePath ?? null,
        macro_image_path: input.macroImagePath ?? null,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
        created_at: now(),
        updated_at: now(),
      };
      fabrics.set(created.id, created);
      return { ...created };
    },
    async updateFabric(id, patch) {
      const current = fabrics.get(id);
      if (!current) return null;
      const updated = {
        ...current,
        ...patch,
        is_active: patch.isActive ?? current.is_active,
        updated_at: now(),
      };
      fabrics.set(id, updated);
      return { ...updated };
    },
    async deactivateFabric(id) {
      const current = fabrics.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false, updated_at: now() };
      fabrics.set(id, updated);
      return { ...updated };
    },
    async hardDeleteFabric(id) {
      const current = fabrics.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const orderCount = countFabricOrders(id);
      if (orderCount > 0) {
        throw new AppError(
          `Bahan tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }
      for (const set of modelFabrics.values()) {
        set.delete(id);
      }
      for (const [cid, fc] of fabricColors.entries()) {
        if (fc.fabric_id === id) {
          fabricColors.delete(cid);
        }
      }
      for (const [cartId, cart] of cartModelLinks.entries()) {
        if (cart.fabric_id === id) {
          cartModelLinks.delete(cartId);
        }
      }
      fabrics.delete(id);
      const storagePaths = [current.image_path, current.macro_image_path].filter((p): p is string =>
        Boolean(p)
      );
      return { deleted: { ...current }, storagePaths };
    },

    async listFabricColors(fabricId, includeInactive) {
      return [...fabricColors.values()]
        .filter((c) => c.fabric_id === fabricId && (includeInactive || c.is_active))
        .map((c) => ({ ...c, order_usage_count: countFabricColorOrders(c.id) }));
    },
    async findFabricColorById(fabricId, colorId) {
      const c = fabricColors.get(colorId);
      return c && c.fabric_id === fabricId ? { ...c } : null;
    },
    async createFabricColor(fabricId, input: CreateFabricColorDto) {
      const created: FabricColorRow = {
        id: colorIdSeq++,
        fabric_id: fabricId,
        color_name: input.colorName,
        color_hex: input.colorHex,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
      };
      fabricColors.set(created.id, created);
      return { ...created };
    },
    async updateFabricColor(fabricId, colorId, patch) {
      const current = fabricColors.get(colorId);
      if (!current || current.fabric_id !== fabricId) return null;
      const updated = {
        ...current,
        color_name: patch.colorName ?? current.color_name,
        color_hex: patch.colorHex ?? current.color_hex,
        sort_order: patch.sortOrder ?? current.sort_order,
        is_active: patch.isActive ?? current.is_active,
      };
      fabricColors.set(colorId, updated);
      return { ...updated };
    },
    async deactivateFabricColor(fabricId, colorId) {
      const current = fabricColors.get(colorId);
      if (!current || current.fabric_id !== fabricId) return null;
      const updated = { ...current, is_active: false };
      fabricColors.set(colorId, updated);
      return { ...updated };
    },
    async hardDeleteFabricColor(fabricId, colorId) {
      const current = fabricColors.get(colorId);
      if (!current || current.fabric_id !== fabricId) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const orderCount = countFabricColorOrders(colorId);
      if (orderCount > 0) {
        throw new AppError(
          `Warna bahan tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }
      fabricColors.delete(colorId);
      return { deleted: { ...current } };
    },

    async listSizes(includeInactive) {
      return [...sizes.values()]
        .filter((s) => includeInactive || s.is_active)
        .map((s) => ({ ...s, order_usage_count: countSizeOrders(s.id) }));
    },
    async findSizeById(id) {
      const s = sizes.get(id);
      return s ? { ...s } : null;
    },
    async createSize(input: CreateSizeDto) {
      const created: SizeRow = {
        id: sizeIdSeq++,
        code: input.code,
        sort_order: input.sortOrder ?? 0,
        extra_charge: input.extraCharge ?? 0,
        is_active: input.isActive ?? true,
      };
      sizes.set(created.id, created);
      return { ...created };
    },
    async updateSize(id, patch) {
      const current = sizes.get(id);
      if (!current) return null;
      const updated = { ...current, ...patch, is_active: patch.isActive ?? current.is_active };
      sizes.set(id, updated);
      return { ...updated };
    },
    async deactivateSize(id) {
      const current = sizes.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false };
      sizes.set(id, updated);
      return { ...updated };
    },
    async hardDeleteSize(id) {
      const current = sizes.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const orderCount = countSizeOrders(id);
      if (orderCount > 0) {
        throw new AppError(
          `Ukuran tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }
      sizes.delete(id);
      return { deleted: { ...current } };
    },

    async listPrintSizes(includeInactive) {
      return [...printSizes.values()]
        .filter((ps) => includeInactive || ps.is_active)
        .map((ps) => ({ ...ps, order_usage_count: countPrintSizeOrders(ps.id) }));
    },
    async findPrintSizeById(id) {
      const ps = printSizes.get(id);
      return ps ? { ...ps } : null;
    },
    async createPrintSize(input: CreatePrintSizeDto) {
      const created: PrintSizeRow = {
        id: printSizeIdSeq++,
        code: input.code,
        name: input.name,
        dimensions_cm: input.dimensionsCm,
        width_cm: input.widthCm,
        height_cm: input.heightCm,
        price_per_spot: input.pricePerSpot,
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive ?? true,
      };
      printSizes.set(created.id, created);
      return { ...created };
    },
    async updatePrintSize(id, patch) {
      const current = printSizes.get(id);
      if (!current) return null;
      const updated = { ...current, ...patch, is_active: patch.isActive ?? current.is_active };
      printSizes.set(id, updated);
      return { ...updated };
    },
    async deactivatePrintSize(id) {
      const current = printSizes.get(id);
      if (!current) return null;
      const updated = { ...current, is_active: false };
      printSizes.set(id, updated);
      return { ...updated };
    },
    async hardDeletePrintSize(id) {
      const current = printSizes.get(id);
      if (!current) return null;
      if (current.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }
      const orderCount = countPrintSizeOrders(id);
      if (orderCount > 0) {
        throw new AppError(
          `Ukuran sablon tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }
      printSizes.delete(id);
      return { deleted: { ...current } };
    },

    async listPaymentAccounts() {
      return [] as PaymentAccountRow[];
    },
    async findPaymentAccountById() {
      return null;
    },
    async createPaymentAccount() {
      throw new AppError('Unused in test.', 500);
    },
    async updatePaymentAccount() {
      return null;
    },
    async deactivatePaymentAccount() {
      return null;
    },
    async listSettings() {
      return [] as AppSettingRow[];
    },
    async updateSettingsAtomically() {
      return [] as AppSettingRow[];
    },
  };

  return {
    masterRepo,
    removeMock,
    categories,
    collections,
    models,
    modelVariants,
    modelFabrics,
    cartModelLinks,
    wishlistLinks,
    fabrics,
    fabricColors,
    sizes,
    printSizes,
    modelOrderIds,
    fabricOrderIds,
    fabricColorOrderIds,
    sizeOrderIds,
    printSizeOrderIds,
  };
}

describe('Admin Master Safe Conditional Hard Delete & Pembersihan Storage', () => {
  let server: http.Server;
  let baseUrl = '';
  let adminToken = '';
  let userToken = '';
  let store: ReturnType<typeof createInMemoryHardDeleteStore>;

  const adminUser: AuthDbUserRow = {
    id: 1,
    user_uuid: '11111111-1111-4111-8111-111111111111',
    role: USER_ROLE.ADMIN,
    full_name: 'Admin Studio',
    email: 'admin@yng.test',
    whatsapp: null,
    is_active: true,
    token_version: 0,
  };

  const customerUser: AuthDbUserRow = {
    id: 2,
    user_uuid: '22222222-2222-4222-8222-222222222222',
    role: USER_ROLE.USER,
    full_name: 'Pelanggan Demo',
    email: 'user@yng.test',
    whatsapp: '6281234567890',
    is_active: true,
    token_version: 0,
  };

  beforeAll(async () => {
    store = createInMemoryHardDeleteStore();
    const adminService = createAdminMasterService({
      masterRepo: store.masterRepo,
      catalogStorage: {
        upload: vi.fn(async () => ({ id: '1', path: 'unused', fullPath: 'unused' })),
        remove: store.removeMock,
      },
      getPublicCatalogUrl: (filePath) => (filePath ? `${STORAGE_PUBLIC_BASE}/${filePath}` : null),
    });

    const requireAuthMiddleware = createRequireAuth(async (uuid) => {
      if (uuid === adminUser.user_uuid) return adminUser;
      if (uuid === customerUser.user_uuid) return customerUser;
      return null;
    });

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(originCheck);
    app.use(
      '/api/admin',
      createAdminRouter({
        requireAuthMiddleware,
        masterService: adminService,
      })
    );
    app.use(notFoundHandler);
    app.use(errorHandler);

    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    adminToken = signAuthToken({
      userUuid: adminUser.user_uuid,
      role: USER_ROLE.ADMIN,
      tokenVersion: adminUser.token_version,
    });
    userToken = signAuthToken({
      userUuid: customerUser.user_uuid,
      role: USER_ROLE.USER,
      tokenVersion: customerUser.token_version,
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  beforeEach(() => {
    store.categories.clear();
    store.collections.clear();
    store.models.clear();
    store.modelVariants.clear();
    store.modelFabrics.clear();
    store.cartModelLinks.clear();
    store.wishlistLinks.clear();
    store.fabrics.clear();
    store.fabricColors.clear();
    store.sizes.clear();
    store.printSizes.clear();
    store.modelOrderIds.clear();
    store.fabricOrderIds.clear();
    store.fabricColorOrderIds.clear();
    store.sizeOrderIds.clear();
    store.printSizeOrderIds.clear();
    store.removeMock.mockClear();
  });

  async function request<T>(
    method: string,
    path: string,
    options: { token?: string; origin?: string } = {}
  ): Promise<{ status: number; body: T }> {
    const headers: Record<string, string> = {};
    if (options.origin !== undefined) {
      headers.Origin = options.origin;
    } else if (method !== 'GET') {
      headers.Origin = 'http://localhost:5173';
    }
    if (options.token) {
      headers.Cookie = `${env.cookieName}=${options.token}`;
    }

    const res = await fetch(`${baseUrl}${path}`, { method, headers });
    const body = (await res.json()) as T;
    return { status: res.status, body };
  }

  it('menegakkan autentikasi ADMIN, CSRF Origin, dan 404 jika item tidak ditemukan', async () => {
    const unauth = await request<ApiErrorResponse>('DELETE', '/api/admin/models/1/permanent');
    expect(unauth.status).toBe(401);

    const asUser = await request<ApiErrorResponse>('DELETE', '/api/admin/models/1/permanent', {
      token: userToken,
    });
    expect(asUser.status).toBe(403);

    const badOrigin = await request<ApiErrorResponse>('DELETE', '/api/admin/models/1/permanent', {
      token: adminToken,
      origin: 'https://evil.example',
    });
    expect(badOrigin.status).toBe(403);

    const missingModel = await request<ApiErrorResponse>(
      'DELETE',
      '/api/admin/models/999/permanent',
      {
        token: adminToken,
      }
    );
    expect(missingModel.status).toBe(404);

    const missingCategory = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/categories/${crypto.randomUUID()}/permanent`,
      { token: adminToken }
    );
    expect(missingCategory.status).toBe(404);
  });

  it('menolak hapus permanen (409) bila item masih berstatus Aktif di seluruh 7 entitas master', async () => {
    const cat = await store.masterRepo.createCategory({
      name: 'Hoodie',
      slug: 'hoodie',
      sizeChartImagePath: 'size-charts/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png',
    });
    const col = await store.masterRepo.createCollection({
      name: 'Urban',
      slug: 'urban',
    });
    const fabric = await store.masterRepo.createFabric({
      code: 'FL300',
      name: 'Fleece 300gsm',
      imagePath: 'fabrics/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp',
    });
    const color = await store.masterRepo.createFabricColor(fabric.id, {
      colorName: 'Hitam',
      colorHex: '#111111',
    });
    const model = await store.masterRepo.createModel({
      slug: 'hoodie-boxy',
      name: 'Hoodie Boxy',
      basePrice: 150000,
      imagePath: 'models/cccccccccccccccccccccccccccccccc.webp',
    });
    const size = await store.masterRepo.createSize({ code: 'M' });
    const printSize = await store.masterRepo.createPrintSize({
      code: 'A4',
      name: 'A4',
      dimensionsCm: '21 x 29.7 cm',
      widthCm: 21,
      heightCm: 29.7,
      pricePerSpot: 25000,
    });

    const paths = [
      `/api/admin/categories/${cat.id}/permanent`,
      `/api/admin/collections/${col.id}/permanent`,
      `/api/admin/fabrics/${fabric.id}/permanent`,
      `/api/admin/fabrics/${fabric.id}/colors/${color.id}/permanent`,
      `/api/admin/models/${model.id}/permanent`,
      `/api/admin/sizes/${size.id}/permanent`,
      `/api/admin/print-sizes/${printSize.id}/permanent`,
    ];

    for (const path of paths) {
      const res = await request<ApiErrorResponse>('DELETE', path, { token: adminToken });
      expect(res.status).toBe(409);
      expect(res.body.message).toContain('Nonaktifkan item terlebih dahulu');
    }

    expect(store.removeMock).not.toHaveBeenCalled();
  });

  it('menolak hapus permanen (409) untuk item nonaktif yang dipakai pesanan atau model aktif, dan mengembalikan metadata kelayakan di DTO list', async () => {
    const cat = await store.masterRepo.createCategory({
      name: 'T-Shirt',
      slug: 't-shirt',
      isActive: false,
    });
    const col = await store.masterRepo.createCollection({
      name: 'Basic Series',
      slug: 'basic-series',
      isActive: false,
    });
    const activeModel = await store.masterRepo.createModel({
      slug: 'tee-active',
      name: 'Tee Active',
      basePrice: 80000,
      categoryId: cat.id,
      collectionId: col.id,
      isActive: true,
    });
    const inactiveUsedModel = await store.masterRepo.createModel({
      slug: 'tee-archived',
      name: 'Tee Archived',
      basePrice: 75000,
      isActive: false,
    });
    const fabric = await store.masterRepo.createFabric({
      code: 'CC24S',
      name: 'Combed 24s',
      isActive: false,
    });
    const color = await store.masterRepo.createFabricColor(fabric.id, {
      colorName: 'Putih',
      colorHex: '#FFFFFF',
      isActive: false,
    });
    const size = await store.masterRepo.createSize({ code: 'L', isActive: false });
    const printSize = await store.masterRepo.createPrintSize({
      code: 'A3',
      name: 'A3',
      dimensionsCm: '29.7 x 42 cm',
      widthCm: 29.7,
      heightCm: 42,
      pricePerSpot: 35000,
      isActive: false,
    });

    // Tandai pemakaian pada pesanan
    store.modelOrderIds.set(inactiveUsedModel.id, new Set([101, 102]));
    store.fabricOrderIds.set(fabric.id, new Set([101]));
    store.fabricColorOrderIds.set(color.id, new Set([101]));
    store.sizeOrderIds.set(size.id, new Set([101, 102, 103]));
    store.printSizeOrderIds.set(printSize.id, new Set([101]));

    // Cek DTO list memuat flag & reason yang akurat
    const [catList, colList, modelList, fabricList, colorList, sizeList, psList] =
      await Promise.all([
        request<ApiSuccessResponse<CatalogCategoryDto[]>>(
          'GET',
          '/api/admin/categories?includeInactive=true',
          { token: adminToken }
        ),
        request<ApiSuccessResponse<CatalogCollectionDto[]>>(
          'GET',
          '/api/admin/collections?includeInactive=true',
          { token: adminToken }
        ),
        request<ApiSuccessResponse<GarmentModelDto[]>>(
          'GET',
          '/api/admin/models?includeInactive=true',
          { token: adminToken }
        ),
        request<ApiSuccessResponse<FabricDto[]>>('GET', '/api/admin/fabrics?includeInactive=true', {
          token: adminToken,
        }),
        request<ApiSuccessResponse<FabricColorDto[]>>(
          'GET',
          `/api/admin/fabrics/${fabric.id}/colors?includeInactive=true`,
          { token: adminToken }
        ),
        request<ApiSuccessResponse<SizeDto[]>>('GET', '/api/admin/sizes?includeInactive=true', {
          token: adminToken,
        }),
        request<ApiSuccessResponse<PrintSizeDto[]>>(
          'GET',
          '/api/admin/print-sizes?includeInactive=true',
          { token: adminToken }
        ),
      ]);

    expect(catList.body.data[0]?.canHardDelete).toBe(false);
    expect(catList.body.data[0]?.hardDeleteBlockedReason).toContain('1 model aktif');

    expect(colList.body.data[0]?.canHardDelete).toBe(false);
    expect(colList.body.data[0]?.hardDeleteBlockedReason).toContain('1 model aktif');

    const archivedModelDto = modelList.body.data.find((m) => m.id === inactiveUsedModel.id);
    expect(archivedModelDto?.orderUsageCount).toBe(2);
    expect(archivedModelDto?.canHardDelete).toBe(false);
    expect(archivedModelDto?.hardDeleteBlockedReason).toContain('2 pesanan');

    const activeModelDto = modelList.body.data.find((m) => m.id === activeModel.id);
    expect(activeModelDto?.canHardDelete).toBe(false);

    expect(fabricList.body.data[0]?.orderUsageCount).toBe(1);
    expect(fabricList.body.data[0]?.canHardDelete).toBe(false);
    expect(colorList.body.data[0]?.orderUsageCount).toBe(1);
    expect(colorList.body.data[0]?.canHardDelete).toBe(false);
    expect(sizeList.body.data[0]?.orderUsageCount).toBe(3);
    expect(sizeList.body.data[0]?.canHardDelete).toBe(false);
    expect(psList.body.data[0]?.orderUsageCount).toBe(1);
    expect(psList.body.data[0]?.canHardDelete).toBe(false);

    // Cek endpoint permanent mengembalikan 409 Conflict
    const resCat = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/categories/${cat.id}/permanent`,
      { token: adminToken }
    );
    expect(resCat.status).toBe(409);

    const resCol = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/collections/${col.id}/permanent`,
      { token: adminToken }
    );
    expect(resCol.status).toBe(409);

    const resModel = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/models/${inactiveUsedModel.id}/permanent`,
      { token: adminToken }
    );
    expect(resModel.status).toBe(409);
    expect(resModel.body.message).toContain('2 pesanan');

    const resFabric = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/fabrics/${fabric.id}/permanent`,
      { token: adminToken }
    );
    expect(resFabric.status).toBe(409);

    const resColor = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/fabrics/${fabric.id}/colors/${color.id}/permanent`,
      { token: adminToken }
    );
    expect(resColor.status).toBe(409);

    const resSize = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/sizes/${size.id}/permanent`,
      { token: adminToken }
    );
    expect(resSize.status).toBe(409);

    const resPs = await request<ApiErrorResponse>(
      'DELETE',
      `/api/admin/print-sizes/${printSize.id}/permanent`,
      { token: adminToken }
    );
    expect(resPs.status).toBe(409);
    expect(store.removeMock).not.toHaveBeenCalled();
  });

  it('berhasil menghapus permanen item nonaktif tanpa riwayat pesanan dan membersihkan aset di Supabase Storage', async () => {
    const cat = await store.masterRepo.createCategory({
      name: 'Crewneck Lama',
      slug: 'crewneck-lama',
      sizeChartImagePath: 'size-charts/11111111111111111111111111111111.png',
      isActive: false,
    });
    const col = await store.masterRepo.createCollection({
      name: 'Koleksi Arsip',
      slug: 'koleksi-arsip',
      isActive: false,
    });
    const unusedFabric = await store.masterRepo.createFabric({
      code: 'OLD20S',
      name: 'Cotton Lama',
      imagePath: 'fabrics/22222222222222222222222222222222.webp',
      macroImagePath: 'fabrics/33333333333333333333333333333333.webp',
      isActive: false,
    });
    const unusedColor = await store.masterRepo.createFabricColor(unusedFabric.id, {
      colorName: 'Abu Tua',
      colorHex: '#4B5563',
      isActive: false,
    });
    const unusedModel = await store.masterRepo.createModel({
      slug: 'crewneck-test',
      name: 'Crewneck Test',
      basePrice: 120000,
      imagePath: 'models/44444444444444444444444444444444.webp',
      categoryId: cat.id,
      collectionId: col.id,
      colorMode: MODEL_COLOR_MODE.VARIANTS,
      isActive: false,
    });
    const v1 = await store.masterRepo.createModelColorVariant(unusedModel.id, {
      name: 'Navy',
      hexCode: '#1E293B',
      imagePath: 'model-variants/55555555555555555555555555555555.webp',
    });
    const v2 = await store.masterRepo.createModelColorVariant(unusedModel.id, {
      name: 'Burgundy',
      hexCode: '#7F1D1D',
      imagePath: 'model-variants/66666666666666666666666666666666.webp',
    });

    // Relasi non-order model yang harus bersih bersama hard delete
    await store.masterRepo.replaceModelFabrics(unusedModel.id, [unusedFabric.id]);
    store.cartModelLinks.set('cart-1', { model_id: unusedModel.id, fabric_id: unusedFabric.id });
    store.wishlistLinks.add(`2:${unusedModel.id}`);

    const unusedSize = await store.masterRepo.createSize({ code: '5XL', isActive: false });
    const unusedPrintSize = await store.masterRepo.createPrintSize({
      code: 'LOGO-S',
      name: 'Logo Kecil',
      dimensionsCm: '8 x 8 cm',
      widthCm: 8,
      heightCm: 8,
      pricePerSpot: 12000,
      isActive: false,
    });

    // Pastikan model & kategori nonaktif dengan model nonaktif terhitung layak hapus
    const listModels = await request<ApiSuccessResponse<GarmentModelDto[]>>(
      'GET',
      '/api/admin/models?includeInactive=true',
      { token: adminToken }
    );
    expect(listModels.body.data[0]?.canHardDelete).toBe(true);
    expect(listModels.body.data[0]?.hardDeleteBlockedReason).toBeNull();

    // 1. Hard delete Kategori (dipakai hanya model nonaktif -> tetap boleh)
    const delCat = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/categories/${cat.id}/permanent`,
      { token: adminToken }
    );
    expect(delCat.status).toBe(200);
    expect(delCat.body.data).toEqual({ id: cat.id, deleted: true });
    expect(store.categories.has(cat.id)).toBe(false);
    expect(store.models.get(unusedModel.id)?.category_id).toBeNull();
    expect(store.removeMock).toHaveBeenCalledWith(STORAGE_BUCKETS.CATALOG, [
      'size-charts/11111111111111111111111111111111.png',
    ]);

    store.removeMock.mockClear();

    // 2. Hard delete Koleksi
    const delCol = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/collections/${col.id}/permanent`,
      { token: adminToken }
    );
    expect(delCol.status).toBe(200);
    expect(store.collections.has(col.id)).toBe(false);

    // 3. Hard delete Model (membersihkan varian, cart, wishlist, relasi bahan, dan seluruh foto model + varian)
    const delModel = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/models/${unusedModel.id}/permanent`,
      { token: adminToken }
    );
    expect(delModel.status).toBe(200);
    expect(delModel.body.data).toEqual({ id: unusedModel.id, deleted: true });
    expect(store.models.has(unusedModel.id)).toBe(false);
    expect(store.modelVariants.has(v1.id)).toBe(false);
    expect(store.modelVariants.has(v2.id)).toBe(false);
    expect(store.cartModelLinks.size).toBe(0);
    expect(store.wishlistLinks.size).toBe(0);
    expect(store.removeMock).toHaveBeenCalledWith(STORAGE_BUCKETS.CATALOG, [
      'models/44444444444444444444444444444444.webp',
      'model-variants/55555555555555555555555555555555.webp',
      'model-variants/66666666666666666666666666666666.webp',
    ]);

    store.removeMock.mockClear();

    // 4. Hard delete Warna Bahan terlebih dahulu, lalu Bahan beserta 2 foto seratnya
    const delColor = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/fabrics/${unusedFabric.id}/colors/${unusedColor.id}/permanent`,
      { token: adminToken }
    );
    expect(delColor.status).toBe(200);
    expect(store.fabricColors.has(unusedColor.id)).toBe(false);

    const delFabric = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/fabrics/${unusedFabric.id}/permanent`,
      { token: adminToken }
    );
    expect(delFabric.status).toBe(200);
    expect(store.fabrics.has(unusedFabric.id)).toBe(false);
    expect(store.removeMock).toHaveBeenCalledWith(STORAGE_BUCKETS.CATALOG, [
      'fabrics/22222222222222222222222222222222.webp',
      'fabrics/33333333333333333333333333333333.webp',
    ]);

    // 5. Hard delete Ukuran & Ukuran Sablon
    const delSize = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/sizes/${unusedSize.id}/permanent`,
      { token: adminToken }
    );
    expect(delSize.status).toBe(200);
    expect(store.sizes.has(unusedSize.id)).toBe(false);

    const delPs = await request<ApiSuccessResponse<HardDeleteMasterResultDto>>(
      'DELETE',
      `/api/admin/print-sizes/${unusedPrintSize.id}/permanent`,
      { token: adminToken }
    );
    expect(delPs.status).toBe(200);
    expect(store.printSizes.has(unusedPrintSize.id)).toBe(false);
  });
});
