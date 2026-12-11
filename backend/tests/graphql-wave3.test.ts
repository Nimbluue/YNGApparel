import {
  CANCEL_REQUEST_STATUS,
  CANCELLATION_ELIGIBILITY,
  COLLECTION_STATUS,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_SHIPPING_CONFIG,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  MODEL_COLOR_MODE,
  ORDER_SOURCE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRINT_POSITION,
  PRODUCTION_STATUS,
  REFUND_STATUS,
  SHIPPING_METHOD,
  USER_ROLE,
  getCourierByCode,
  getPaymentStageLabel,
  getProductionStatusLabel,
  normalizeHomepageConfig,
  normalizeShippingConfig,
  type AdminKanbanBoardDto,
  type AdminOrderCardDto,
  type AdminOrderDetailDto,
  type AdminOrderReportRowDto,
  type AdminPaymentListItemDto,
  type AdminReportKpiDto,
  type AdminTopCustomerItemDto,
  type AdminTopModelItemDto,
  type AppSettingsResponseDto,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type FabricColorDto,
  type FabricDto,
  type GarmentModelDto,
  type HardDeleteMasterResultDto,
  type ModelColorVariantDto,
  type PaymentAccountDto,
  type PrintSizeDto,
  type SizeDto,
} from '@yng/shared';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AdminReportRepository } from '../src/models/adminReportModel.js';
import type { AdminMasterService } from '../src/services/adminMasterService.js';
import type { AdminOrderService } from '../src/services/adminOrderService.js';
import { createAdminReportService } from '../src/services/adminReportService.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { createGraphQLTestApp } = await import('../src/graphql/index.js');
const { signAuthToken } = await import('../src/middleware/auth.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000001';
const CUSTOMER_UUID = '00000000-0000-4000-8000-000000000002';
const CAT_UUID = '11111111-1111-4111-8111-111111111111';
const COL_UUID = '22222222-2222-4222-8222-222222222222';
const COL2_UUID = '22222222-2222-4222-8222-222222222223';
const ORDER_UUID = '33333333-3333-4333-8333-333333333333';
const PAYMENT_UUID = '44444444-4444-4444-8444-444444444444';
const VARIANT_UUID = '55555555-5555-4555-8555-555555555555';

const adminUserRow: AuthDbUserRow = {
  id: 1,
  user_uuid: ADMIN_UUID,
  full_name: 'Superadmin Studio',
  email: 'admin@yngapparel.com',
  whatsapp: '6281200000001',
  role: USER_ROLE.SUPERADMIN,
  is_active: true,
  token_version: 1,
};

const customerUserRow: AuthDbUserRow = {
  id: 2,
  user_uuid: CUSTOMER_UUID,
  full_name: 'Pelanggan Biasa',
  email: 'user@yngapparel.com',
  whatsapp: '6281200000002',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const adminCookie = `${env.cookieName}=${signAuthToken({
  userUuid: adminUserRow.user_uuid,
  role: adminUserRow.role,
  tokenVersion: adminUserRow.token_version,
})}`;
const customerCookie = `${env.cookieName}=${signAuthToken({
  userUuid: customerUserRow.user_uuid,
  role: customerUserRow.role,
  tokenVersion: customerUserRow.token_version,
})}`;

function createSampleOrderDetail(): AdminOrderDetailDto {
  const now = '2026-12-03T09:00:00.000Z';
  return {
    id: 101,
    transactionUuid: ORDER_UUID,
    orderCode: 'YNG-20261203-0001',
    userId: 2,
    source: ORDER_SOURCE.WEBSITE,
    customerName: 'Budi Santoso',
    customerWhatsapp: '6281234567890',
    fulfillmentType: FULFILLMENT_TYPE.SHIP,
    shippingMethod: SHIPPING_METHOD.COURIER,
    provinceName: 'DKI Jakarta',
    cityName: 'Jakarta Selatan',
    districtName: 'Kebayoran Baru',
    postalCode: '12110',
    fullAddress: 'Jl. Senopati No. 10',
    totalQty: 12,
    totalWeightGram: 3150,
    dpMinQtySnapshot: 6,
    isDpEligible: true,
    paymentScheme: PAYMENT_SCHEME.DP,
    dpPercentSnapshot: 50,
    subtotalAmount: 1_200_000,
    discountAmount: 0,
    discountNote: null,
    shippingCost: 0,
    shippingFee: 0,
    grandTotal: 1_200_000,
    dpRequiredAmount: 600_000,
    remainingBalance: 600_000,
    refundedAmount: 0,
    productionStatus: PRODUCTION_STATUS.NEW_ORDER,
    designStatus: DESIGN_STATUS.PENDING,
    designReviewNotes: null,
    adminNotes: null,
    estimatedFinishDate: null,
    courierCode: null,
    shippingCourier: null,
    shippingService: null,
    shippingEtd: null,
    trackingReceiptNumber: null,
    courierInfo: null,
    trackingUrl: null,
    shippedAt: null,
    receivedAt: null,
    receivedByRole: null,
    deliveryProofUrl: null,
    deliveryNote: null,
    canConfirmReceived: false,
    autoCompleteAt: null,
    paymentDueAt: '2026-12-04T09:00:00.000Z',
    cancelledReason: null,
    cancelledAt: null,
    completedAt: null,
    readyToProcess: false,
    addressIncomplete: false,
    cancelRequest: {
      status: CANCEL_REQUEST_STATUS.PENDING,
      reason: 'Ingin ganti ukuran sebagian',
      refundInfo: 'BCA 123456 a.n. Budi',
      refundRequired: false,
      refundAmount: 0,
      refundStatus: REFUND_STATUS.NOT_REQUIRED,
      refundBankName: null,
      refundAccountNumber: null,
      refundAccountHolder: null,
      hasRefundProof: false,
      refundProofUrl: null,
      refundReference: null,
      refundedAt: null,
      requestedAt: now,
      resolvedAt: null,
      adminNote: null,
    },
    cancellationEligibility: CANCELLATION_ELIGIBILITY.LOCKED,
    cancellationInfo: {
      mode: CANCELLATION_ELIGIBILITY.LOCKED,
      canCancel: false,
      requiresRefundDetails: false,
      estimatedRefundAmount: 0,
    },
    createdAt: now,
    updatedAt: now,
    items: [
      {
        id: 11,
        modelId: 1,
        fabricId: 1,
        fabricColorId: 1,
        modelName: 'Heavyweight Boxy Tee',
        fabricName: 'Cotton Combed 20s',
        isCustomColor: false,
        colorName: 'Jet Black',
        colorHex: '#111111',
        needsDesignHelp: false,
        productionNotes: 'Jahitan rantai pundak',
        lockedBasePrice: 85_000,
        lockedFabricPrice: 15_000,
        itemQty: 12,
        lineSubtotal: 1_200_000,
        sizes: [{ sizeCode: 'L', qty: 12, lockedExtraCharge: 0 }],
        prints: [
          {
            id: 21,
            printSizeCode: 'A3',
            printPosition: PRINT_POSITION.BACK_CENTER,
            designFileName: 'back-art.png',
            hasDesignFile: true,
            lockedSpotPrice: 0,
            designFileUrl: 'https://cdn.example.com/back-art.png',
          },
        ],
      },
    ],
    payments: [
      {
        paymentUuid: PAYMENT_UUID,
        paymentStage: PAYMENT_STAGE.DP,
        paymentStageLabel: getPaymentStageLabel(PAYMENT_STAGE.DP),
        paymentMethod: PAYMENT_METHOD.BANK_TRANSFER,
        paymentAccountId: 1,
        amount: 600_000,
        status: PAYMENT_STATUS.PENDING,
        hasProof: true,
        proofImageUrl: 'https://cdn.example.com/proof.jpg',
        rejectionReason: null,
        proofUploadedAt: now,
        verifiedAt: null,
        createdAt: now,
      },
    ],
    qcPhotos: [
      {
        id: 77,
        photoUrl: 'https://cdn.example.com/qc-77.jpg',
        createdAt: now,
      },
    ],
    statusHistory: [
      {
        fromStatus: null,
        toStatus: PRODUCTION_STATUS.NEW_ORDER,
        notes: 'Pesanan masuk',
        createdAt: now,
      },
    ],
  };
}

describe('Migrasi GraphQL & Apollo Server — Gelombang 3 (Admin Panel)', () => {
  let app: Express;
  let categories: CatalogCategoryDto[];
  let collections: CatalogCollectionDto[];
  let models: GarmentModelDto[];
  let fabrics: FabricDto[];
  let sizes: SizeDto[];
  let printSizes: PrintSizeDto[];
  let paymentAccounts: PaymentAccountDto[];
  let settingsState: AppSettingsResponseDto;
  let orderDetailState: AdminOrderDetailDto;
  let paymentItemState: AdminPaymentListItemDto;

  beforeAll(async () => {
    const mockMasterService: AdminMasterService = {
      async uploadCatalogImage() {
        return { path: 'models/mock.webp', mimeType: 'image/webp', sizeBytes: 1200 };
      },
      async listCategories() {
        return categories;
      },
      async createCategory(input) {
        const created: CatalogCategoryDto = {
          id: CAT_UUID,
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          sizeChartImagePath: input.sizeChartImagePath ?? null,
          sizeChartImageUrl: null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          activeModelCount: 0,
          collectionIds: [],
          canHardDelete: false,
          hardDeleteBlockedReason: 'Nonaktifkan dahulu',
          createdAt: '2026-12-03T00:00:00.000Z',
          updatedAt: '2026-12-03T00:00:00.000Z',
        };
        categories = [...categories, created];
        return created;
      },
      async updateCategory(id, patch) {
        const idx = categories.findIndex((c) => c.id === id);
        if (idx === -1) throw new AppError('Kategori tidak ditemukan.', 404);
        categories[idx] = { ...categories[idx]!, ...patch };
        return categories[idx]!;
      },
      async deactivateCategory(id) {
        const idx = categories.findIndex((c) => c.id === id);
        if (idx === -1) throw new AppError('Kategori tidak ditemukan.', 404);
        categories[idx] = { ...categories[idx]!, isActive: false, canHardDelete: true };
        return categories[idx]!;
      },
      async hardDeleteCategory(id): Promise<HardDeleteMasterResultDto> {
        const target = categories.find((c) => c.id === id);
        if (!target) throw new AppError('Kategori tidak ditemukan.', 404);
        if (target.isActive) {
          throw new AppError(
            'Nonaktifkan kategori terlebih dahulu sebelum menghapus permanen.',
            409
          );
        }
        categories = categories.filter((c) => c.id !== id);
        return { id, deleted: true };
      },
      async reorderCategories(items) {
        for (const item of items) {
          const found = categories.find((c) => c.id === item.id);
          if (found) found.sortOrder = item.sortOrder;
        }
        return categories;
      },
      async replaceCategoryCollections(id, collectionIds) {
        const idx = categories.findIndex((c) => c.id === id);
        if (idx === -1) throw new AppError('Kategori tidak ditemukan.', 404);
        categories[idx] = { ...categories[idx]!, collectionIds };
        return categories[idx]!;
      },
      async listCollections() {
        return collections;
      },
      async createCollection(input) {
        const created: CatalogCollectionDto = {
          id: COL2_UUID,
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          status: input.status ?? COLLECTION_STATUS.ACTIVE,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          activeModelCount: 0,
          canHardDelete: true,
          hardDeleteBlockedReason: null,
          createdAt: '2026-12-03T00:00:00.000Z',
          updatedAt: '2026-12-03T00:00:00.000Z',
        };
        collections = [...collections, created];
        return created;
      },
      async updateCollection(id, patch) {
        const idx = collections.findIndex((c) => c.id === id);
        if (idx === -1) throw new AppError('Koleksi tidak ditemukan.', 404);
        collections[idx] = { ...collections[idx]!, ...patch };
        return collections[idx]!;
      },
      async deactivateCollection(id) {
        const idx = collections.findIndex((c) => c.id === id);
        if (idx === -1) throw new AppError('Koleksi tidak ditemukan.', 404);
        collections[idx] = { ...collections[idx]!, isActive: false };
        return collections[idx]!;
      },
      async hardDeleteCollection(id): Promise<HardDeleteMasterResultDto> {
        collections = collections.filter((c) => c.id !== id);
        return { id, deleted: true };
      },
      async reorderCollections() {
        return collections;
      },
      async listModels() {
        return models;
      },
      async createModel(input) {
        const created: GarmentModelDto = {
          id: 2,
          slug: input.slug,
          name: input.name,
          description: input.description ?? null,
          basePrice: input.basePrice,
          weightGram: input.weightGram ?? 250,
          imagePath: input.imagePath ?? null,
          imageUrl: null,
          mockupTemplate: input.mockupTemplate ?? null,
          categoryId: input.categoryId ?? null,
          collectionId: input.collectionId ?? null,
          category: null,
          collection: null,
          colorMode: input.colorMode ?? MODEL_COLOR_MODE.VARIANTS,
          defaultColorName: input.defaultColorName ?? null,
          defaultColorHex: input.defaultColorHex ?? null,
          allowCustomColor: input.allowCustomColor ?? true,
          colorVariants: (input.colorVariants ?? []).map((v, idx) => ({
            id: VARIANT_UUID,
            name: v.name,
            hexCode: v.hexCode,
            imagePath: v.imagePath ?? null,
            imageUrl: null,
            sortOrder: v.sortOrder ?? idx,
            isActive: v.isActive ?? true,
          })),
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          fabricIds: [],
          orderUsageCount: 0,
          canHardDelete: false,
          hardDeleteBlockedReason: 'Nonaktifkan dahulu',
          createdAt: '2026-12-03T00:00:00.000Z',
          updatedAt: '2026-12-03T00:00:00.000Z',
        };
        models = [...models, created];
        return created;
      },
      async updateModel(id, patch) {
        const idx = models.findIndex((m) => m.id === id);
        if (idx === -1) throw new AppError('Model tidak ditemukan.', 404);
        models[idx] = { ...models[idx]!, ...patch };
        return models[idx]!;
      },
      async deactivateModel(id) {
        const idx = models.findIndex((m) => m.id === id);
        if (idx === -1) throw new AppError('Model tidak ditemukan.', 404);
        models[idx] = { ...models[idx]!, isActive: false, canHardDelete: true };
        return models[idx]!;
      },
      async hardDeleteModel(id): Promise<HardDeleteMasterResultDto> {
        models = models.filter((m) => m.id !== id);
        return { id, deleted: true };
      },
      async replaceModelFabrics(modelId, fabricIds) {
        const idx = models.findIndex((m) => m.id === modelId);
        if (idx === -1) throw new AppError('Model tidak ditemukan.', 404);
        models[idx] = { ...models[idx]!, fabricIds };
        return models[idx]!;
      },
      async listModelColorVariants(modelId) {
        return models.find((m) => m.id === modelId)?.colorVariants ?? [];
      },
      async createModelColorVariant(modelId, input) {
        const model = models.find((m) => m.id === modelId);
        if (!model) throw new AppError('Model tidak ditemukan.', 404);
        const variant: ModelColorVariantDto = {
          id: VARIANT_UUID,
          name: input.name,
          hexCode: input.hexCode,
          imagePath: input.imagePath ?? null,
          imageUrl: null,
          sortOrder: input.sortOrder ?? model.colorVariants.length,
          isActive: input.isActive ?? true,
        };
        model.colorVariants = [...model.colorVariants, variant];
        return variant;
      },
      async updateModelColorVariant(modelId, variantId, patch) {
        const model = models.find((m) => m.id === modelId);
        const variant = model?.colorVariants.find((v) => v.id === variantId);
        if (!variant) throw new AppError('Varian warna tidak ditemukan.', 404);
        Object.assign(variant, patch);
        return variant;
      },
      async deleteModelColorVariant(modelId, variantId) {
        const model = models.find((m) => m.id === modelId);
        const variant = model?.colorVariants.find((v) => v.id === variantId);
        if (!model || !variant) throw new AppError('Varian warna tidak ditemukan.', 404);
        model.colorVariants = model.colorVariants.filter((v) => v.id !== variantId);
        return variant;
      },
      async reorderModelColorVariants(modelId, items) {
        const model = models.find((m) => m.id === modelId);
        if (!model) throw new AppError('Model tidak ditemukan.', 404);
        for (const item of items) {
          const found = model.colorVariants.find((v) => v.id === item.id);
          if (found) found.sortOrder = item.sortOrder;
        }
        return model.colorVariants;
      },
      async listFabrics() {
        return fabrics;
      },
      async createFabric(input) {
        const created: FabricDto = {
          id: 2,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          gsmWeight: input.gsmWeight ?? null,
          thicknessLevel: input.thicknessLevel ?? 3,
          comfortLevel: input.comfortLevel ?? 5,
          additionalPrice: input.additionalPrice ?? 0,
          imagePath: null,
          imageUrl: null,
          macroImagePath: null,
          macroImageUrl: null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          colors: [],
          orderUsageCount: 0,
          canHardDelete: true,
          hardDeleteBlockedReason: null,
          createdAt: '2026-12-03T00:00:00.000Z',
          updatedAt: '2026-12-03T00:00:00.000Z',
        };
        fabrics = [...fabrics, created];
        return created;
      },
      async updateFabric(id, patch) {
        const idx = fabrics.findIndex((f) => f.id === id);
        if (idx === -1) throw new AppError('Bahan tidak ditemukan.', 404);
        fabrics[idx] = { ...fabrics[idx]!, ...patch };
        return fabrics[idx]!;
      },
      async deactivateFabric(id) {
        const idx = fabrics.findIndex((f) => f.id === id);
        if (idx === -1) throw new AppError('Bahan tidak ditemukan.', 404);
        fabrics[idx] = { ...fabrics[idx]!, isActive: false };
        return fabrics[idx]!;
      },
      async hardDeleteFabric(id): Promise<HardDeleteMasterResultDto> {
        fabrics = fabrics.filter((f) => f.id !== id);
        return { id, deleted: true };
      },
      async listFabricColors(fabricId) {
        return fabrics.find((f) => f.id === fabricId)?.colors ?? [];
      },
      async createFabricColor(fabricId, input) {
        const fabric = fabrics.find((f) => f.id === fabricId);
        if (!fabric) throw new AppError('Bahan tidak ditemukan.', 404);
        const color: FabricColorDto = {
          id: 10,
          fabricId,
          colorName: input.colorName,
          colorHex: input.colorHex,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          orderUsageCount: 0,
          canHardDelete: true,
          hardDeleteBlockedReason: null,
        };
        fabric.colors = [...fabric.colors, color];
        return color;
      },
      async updateFabricColor(fabricId, colorId, patch) {
        const color = fabrics.find((f) => f.id === fabricId)?.colors.find((c) => c.id === colorId);
        if (!color) throw new AppError('Warna bahan tidak ditemukan.', 404);
        Object.assign(color, patch);
        return color;
      },
      async deactivateFabricColor(fabricId, colorId) {
        const color = fabrics.find((f) => f.id === fabricId)?.colors.find((c) => c.id === colorId);
        if (!color) throw new AppError('Warna bahan tidak ditemukan.', 404);
        color.isActive = false;
        return color;
      },
      async hardDeleteFabricColor(fabricId, colorId): Promise<HardDeleteMasterResultDto> {
        const fabric = fabrics.find((f) => f.id === fabricId);
        if (fabric) fabric.colors = fabric.colors.filter((c) => c.id !== colorId);
        return { id: colorId, deleted: true };
      },
      async listSizes() {
        return sizes;
      },
      async createSize(input) {
        const created: SizeDto = {
          id: 2,
          code: input.code,
          sortOrder: input.sortOrder ?? 0,
          extraCharge: input.extraCharge ?? 0,
          isActive: input.isActive ?? true,
          orderUsageCount: 0,
          canHardDelete: true,
          hardDeleteBlockedReason: null,
        };
        sizes = [...sizes, created];
        return created;
      },
      async updateSize(id, patch) {
        const idx = sizes.findIndex((s) => s.id === id);
        if (idx === -1) throw new AppError('Ukuran tidak ditemukan.', 404);
        sizes[idx] = { ...sizes[idx]!, ...patch };
        return sizes[idx]!;
      },
      async deactivateSize(id) {
        const idx = sizes.findIndex((s) => s.id === id);
        if (idx === -1) throw new AppError('Ukuran tidak ditemukan.', 404);
        sizes[idx] = { ...sizes[idx]!, isActive: false };
        return sizes[idx]!;
      },
      async hardDeleteSize(id): Promise<HardDeleteMasterResultDto> {
        sizes = sizes.filter((s) => s.id !== id);
        return { id, deleted: true };
      },
      async listPrintSizes() {
        return printSizes;
      },
      async createPrintSize(input) {
        const created: PrintSizeDto = {
          id: 2,
          code: input.code,
          name: input.name,
          dimensionsCm: input.dimensionsCm,
          widthCm: input.widthCm,
          heightCm: input.heightCm,
          pricePerSpot: input.pricePerSpot,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          orderUsageCount: 0,
          canHardDelete: true,
          hardDeleteBlockedReason: null,
        };
        printSizes = [...printSizes, created];
        return created;
      },
      async updatePrintSize(id, patch) {
        const idx = printSizes.findIndex((p) => p.id === id);
        if (idx === -1) throw new AppError('Ukuran sablon tidak ditemukan.', 404);
        printSizes[idx] = { ...printSizes[idx]!, ...patch };
        return printSizes[idx]!;
      },
      async deactivatePrintSize(id) {
        const idx = printSizes.findIndex((p) => p.id === id);
        if (idx === -1) throw new AppError('Ukuran sablon tidak ditemukan.', 404);
        printSizes[idx] = { ...printSizes[idx]!, isActive: false };
        return printSizes[idx]!;
      },
      async hardDeletePrintSize(id): Promise<HardDeleteMasterResultDto> {
        printSizes = printSizes.filter((p) => p.id !== id);
        return { id, deleted: true };
      },
      async listPaymentAccounts() {
        return paymentAccounts;
      },
      async createPaymentAccount(input) {
        const created: PaymentAccountDto = {
          id: 2,
          method: input.method,
          providerName: input.providerName,
          accountNumber: input.accountNumber ?? null,
          accountHolder: input.accountHolder,
          qrImagePath: input.qrImagePath ?? null,
          qrImageUrl: null,
          instructions: input.instructions ?? null,
          isActive: input.isActive ?? true,
          createdAt: '2026-12-03T00:00:00.000Z',
          updatedAt: '2026-12-03T00:00:00.000Z',
        };
        paymentAccounts = [...paymentAccounts, created];
        return created;
      },
      async updatePaymentAccount(id, patch) {
        const idx = paymentAccounts.findIndex((a) => a.id === id);
        if (idx === -1) throw new AppError('Rekening tidak ditemukan.', 404);
        paymentAccounts[idx] = { ...paymentAccounts[idx]!, ...patch };
        return paymentAccounts[idx]!;
      },
      async deactivatePaymentAccount(id) {
        const idx = paymentAccounts.findIndex((a) => a.id === id);
        if (idx === -1) throw new AppError('Rekening tidak ditemukan.', 404);
        paymentAccounts[idx] = { ...paymentAccounts[idx]!, isActive: false };
        return paymentAccounts[idx]!;
      },
      async getSettings() {
        return settingsState;
      },
      async updateSettings(patch) {
        const { homepageConfig, shippingConfig, ...scalarPatch } = patch;
        settingsState = {
          ...settingsState,
          settings: {
            ...settingsState.settings,
            ...scalarPatch,
          },
          homepageConfig: homepageConfig
            ? normalizeHomepageConfig(homepageConfig)
            : settingsState.homepageConfig,
          shippingConfig: shippingConfig
            ? normalizeShippingConfig(shippingConfig)
            : settingsState.shippingConfig,
        };
        return settingsState;
      },
    } satisfies AdminMasterService;

    const mockOrderService: AdminOrderService = {
      async listOrders(filters) {
        const card: AdminOrderCardDto = {
          id: orderDetailState.id,
          transactionUuid: orderDetailState.transactionUuid,
          orderCode: orderDetailState.orderCode,
          source: orderDetailState.source,
          customerName: orderDetailState.customerName,
          customerWhatsapp: orderDetailState.customerWhatsapp,
          fulfillmentType: orderDetailState.fulfillmentType,
          shippingMethod: orderDetailState.shippingMethod,
          totalQty: orderDetailState.totalQty,
          totalWeightGram: orderDetailState.totalWeightGram,
          paymentScheme: orderDetailState.paymentScheme,
          dpPercentSnapshot: orderDetailState.dpPercentSnapshot,
          shippingFee: orderDetailState.shippingFee,
          grandTotal: orderDetailState.grandTotal,
          remainingBalance: orderDetailState.remainingBalance,
          productionStatus: orderDetailState.productionStatus,
          designStatus: orderDetailState.designStatus,
          initialPaymentStatus: PAYMENT_STATUS.PENDING,
          initialPaymentHasProof: true,
          hasPendingProof: true,
          readyToProcess: orderDetailState.readyToProcess,
          addressIncomplete: orderDetailState.addressIncomplete,
          hasCustomColor: false,
          qcPhotoCount: orderDetailState.qcPhotos.length,
          courierCode: orderDetailState.courierCode,
          shippingCourier: orderDetailState.shippingCourier,
          shippingService: orderDetailState.shippingService,
          shippingEtd: orderDetailState.shippingEtd,
          trackingReceiptNumber: orderDetailState.trackingReceiptNumber,
          paymentDueAt: orderDetailState.paymentDueAt,
          estimatedFinishDate: orderDetailState.estimatedFinishDate,
          cancelRequestStatus: orderDetailState.cancelRequest.status,
          cancelRequest: orderDetailState.cancelRequest,
          cancellationEligibility: orderDetailState.cancellationEligibility,
          createdAt: orderDetailState.createdAt,
        };
        const matchesCancel =
          !filters.cancelRequest || card.cancelRequestStatus === filters.cancelRequest;
        return {
          items: matchesCancel ? [card] : [],
          meta: {
            page: filters.page,
            limit: filters.limit,
            total: matchesCancel ? 1 : 0,
            totalPages: 1,
          },
        };
      },
      async getKanbanBoard(): Promise<AdminKanbanBoardDto> {
        const { items } = await this.listOrders({ page: 1, limit: 20 });
        return {
          columns: [
            {
              status: PRODUCTION_STATUS.NEW_ORDER,
              label: getProductionStatusLabel(PRODUCTION_STATUS.NEW_ORDER),
              count: items.length,
              orders: items,
            },
          ],
          archivedCounts: { completed: 3, cancelled: 1 },
        };
      },
      async getOrderDetail(transactionUuid) {
        if (transactionUuid !== orderDetailState.transactionUuid) {
          throw new AppError('Pesanan tidak ditemukan.', 404);
        }
        return orderDetailState;
      },
      async transitionStatus({ toStatus, notes }) {
        orderDetailState = {
          ...orderDetailState,
          productionStatus: toStatus,
          statusHistory: [
            ...orderDetailState.statusHistory,
            {
              fromStatus: orderDetailState.productionStatus,
              toStatus,
              notes: notes ?? null,
              createdAt: '2026-12-03T10:00:00.000Z',
            },
          ],
        };
        return orderDetailState;
      },
      async reviewDesign({ designStatus, designReviewNotes }) {
        orderDetailState = {
          ...orderDetailState,
          designStatus,
          designReviewNotes,
        };
        return orderDetailState;
      },
      async cancelOrder({ reason, refundedAmount }) {
        orderDetailState = {
          ...orderDetailState,
          productionStatus: PRODUCTION_STATUS.CANCELLED,
          cancelledReason: reason,
          refundedAmount: refundedAmount ?? 0,
          cancelRequest: {
            ...orderDetailState.cancelRequest,
            status: CANCEL_REQUEST_STATUS.APPROVED,
            resolvedAt: '2026-12-03T10:05:00.000Z',
          },
        };
        return orderDetailState;
      },
      async rejectCancelRequest({ adminNote }) {
        orderDetailState = {
          ...orderDetailState,
          cancelRequest: {
            ...orderDetailState.cancelRequest,
            status: CANCEL_REQUEST_STATUS.REJECTED,
            resolvedAt: '2026-12-03T10:05:00.000Z',
            adminNote,
          },
        };
        return orderDetailState;
      },
      async updateDiscount({ discountAmount, discountNote }) {
        orderDetailState = {
          ...orderDetailState,
          discountAmount,
          discountNote,
          grandTotal:
            orderDetailState.subtotalAmount - discountAmount + orderDetailState.shippingCost,
        };
        return orderDetailState;
      },
      async updateAddress({ patch }) {
        orderDetailState = {
          ...orderDetailState,
          ...patch,
        };
        return orderDetailState;
      },
      async updateNotes({ adminNotes, estimatedFinishDate }) {
        orderDetailState = {
          ...orderDetailState,
          ...(adminNotes !== undefined ? { adminNotes } : {}),
          ...(estimatedFinishDate !== undefined ? { estimatedFinishDate } : {}),
        };
        return orderDetailState;
      },
      async listPayments(filters) {
        const matchesProof =
          filters.hasProof === undefined || paymentItemState.hasProof === filters.hasProof;
        return {
          items: matchesProof ? [paymentItemState] : [],
          meta: {
            page: filters.page,
            limit: filters.limit,
            total: matchesProof ? 1 : 0,
            totalPages: 1,
          },
        };
      },
      async verifyOrRejectPayment({ paymentUuid, approve, rejectionReason }) {
        if (paymentUuid !== paymentItemState.paymentUuid) {
          throw new AppError('Tagihan pembayaran tidak ditemukan.', 404);
        }
        paymentItemState = {
          ...paymentItemState,
          status: approve ? PAYMENT_STATUS.VERIFIED : PAYMENT_STATUS.REJECTED,
          rejectionReason: approve ? null : rejectionReason,
          verifiedAt: approve ? '2026-12-03T10:15:00.000Z' : null,
        };
        return paymentItemState;
      },
      async uploadQcPhotos() {
        return orderDetailState.qcPhotos;
      },
      async deleteQcPhoto({ photoId }) {
        orderDetailState = {
          ...orderDetailState,
          qcPhotos: orderDetailState.qcPhotos.filter((p) => p.id !== photoId),
        };
        return { deletedId: photoId };
      },
      async updateShippingCost({ shippingCost }) {
        orderDetailState = {
          ...orderDetailState,
          shippingCost,
          grandTotal:
            orderDetailState.subtotalAmount - orderDetailState.discountAmount + shippingCost,
        };
        return orderDetailState;
      },
      async updateShipment({ shippingCourier, shippingService, trackingReceiptNumber }) {
        const courier = getCourierByCode(shippingCourier);
        orderDetailState = {
          ...orderDetailState,
          shippingCourier,
          shippingService,
          trackingReceiptNumber,
          courierInfo: courier
            ? {
                code: courier.code,
                name: courier.name,
                trackingUrl: courier.trackingUrl,
                supportsDeepLink: courier.supportsDeepLink,
              }
            : null,
        };
        return orderDetailState;
      },
      async generateOrderSpkPdf() {
        return { orderCode: orderDetailState.orderCode, pdfBuffer: Buffer.from('%PDF-1.4') };
      },
      async createManualOrder({ payload }) {
        return {
          ...orderDetailState,
          orderCode: 'YNG-MANUAL-0001',
          source: payload.source,
          customerName: payload.customerName,
          customerWhatsapp: payload.customerWhatsapp,
          fulfillmentType: payload.fulfillmentType,
          paymentScheme: payload.paymentScheme,
          adminNotes: payload.adminNotes ?? null,
        };
      },
      async uploadRefundProof() {
        return orderDetailState;
      },
      async completeRefund({ refundReference, adminNote }) {
        orderDetailState = {
          ...orderDetailState,
          productionStatus: PRODUCTION_STATUS.CANCELLED,
          cancelRequest: {
            ...orderDetailState.cancelRequest,
            status: CANCEL_REQUEST_STATUS.APPROVED,
            refundStatus: REFUND_STATUS.REFUNDED,
            refundReference,
            adminNote: adminNote ?? orderDetailState.cancelRequest.adminNote,
            refundedAt: '2026-12-03T10:15:00.000Z',
            resolvedAt: '2026-12-03T10:15:00.000Z',
          },
        };
        return orderDetailState;
      },
    } satisfies AdminOrderService;

    const kpiStub: AdminReportKpiDto = {
      verifiedRevenue: 2_400_000,
      grossVerifiedPayments: 2_500_000,
      refundedAmount: 100_000,
      totalOrders: 4,
      activeOrders: 2,
      completedOrders: 1,
      cancelledOrders: 1,
      totalQty: 48,
      outstandingBalance: 900_000,
    };

    const mockReportRepo: AdminReportRepository = {
      async getOperationalSnapshot() {
        return {
          newOrdersCount: 2,
          pendingPaymentProofCount: 1,
          readyToProcessCount: 1,
          printQueueCount: 1,
          awaitingSettlementCount: 0,
          overdueOrdersCount: 0,
          incompleteAddressCount: 0,
        };
      },
      async getPeriodKpi() {
        return kpiStub;
      },
      async getSalesSeries(_range, groupBy) {
        return [
          {
            period: groupBy === 'month' ? '2026-12' : '2026-12-03',
            orderCount: 4,
            totalQty: 48,
            grossVerified: 2_500_000,
            refundedAmount: 100_000,
            netRevenue: 2_400_000,
          },
        ];
      },
      async getStatusAndSourceBreakdowns() {
        return {
          byStatus: [
            {
              status: PRODUCTION_STATUS.NEW_ORDER,
              label: getProductionStatusLabel(PRODUCTION_STATUS.NEW_ORDER),
              orderCount: 2,
              totalQty: 24,
              grandTotal: 1_500_000,
            },
          ],
          bySource: [
            {
              source: ORDER_SOURCE.WEBSITE,
              orderCount: 3,
              totalQty: 36,
              grandTotal: 2_000_000,
            },
          ],
        };
      },
      async getOrderReportRows(): Promise<AdminOrderReportRowDto[]> {
        return [
          {
            transactionUuid: ORDER_UUID,
            orderCode: 'YNG-20261203-0001',
            createdAt: '2026-12-03T09:00:00.000Z',
            source: ORDER_SOURCE.WEBSITE,
            customerName: 'Budi Santoso',
            customerWhatsapp: '6281234567890',
            fulfillmentType: FULFILLMENT_TYPE.SHIP,
            productionStatus: PRODUCTION_STATUS.NEW_ORDER,
            totalQty: 12,
            grandTotal: 1_200_000,
            verifiedPaid: 600_000,
            refundedAmount: 0,
            remainingBalance: 600_000,
          },
        ];
      },
      async getTopModels(_range, limit): Promise<AdminTopModelItemDto[]> {
        return [
          {
            modelId: 1,
            modelName: `Heavyweight Boxy Tee (limit ${limit})`,
            orderCount: 4,
            totalQty: 48,
            totalRevenue: 2_400_000,
            revenueSharePercent: 100,
          },
        ];
      },
      async getTopCustomers(): Promise<AdminTopCustomerItemDto[]> {
        return [
          {
            customerWhatsapp: '6281234567890',
            customerName: 'Budi Santoso',
            hasAccount: true,
            orderCount: 2,
            totalQty: 24,
            totalSpent: 1_800_000,
            verifiedPaid: 1_200_000,
            outstandingBalance: 600_000,
            lastOrderAt: '2026-12-03T09:00:00.000Z',
          },
        ];
      },
    };

    const reportService = createAdminReportService({
      reportRepo: mockReportRepo,
      nowFn: () => new Date('2026-12-03T10:00:00.000Z'),
    });

    const built = await createGraphQLTestApp({
      adminMasterService: mockMasterService,
      adminOrderService: mockOrderService,
      adminReportService: reportService,
      findUserByUuid: async (uuid) => {
        if (uuid === ADMIN_UUID) return adminUserRow;
        if (uuid === CUSTOMER_UUID) return customerUserRow;
        return null;
      },
    });
    app = built.app;
  });

  afterAll(async () => {
    // Apollo Express middleware test instance cleaned up automatically at suite exit
  });

  beforeEach(() => {
    categories = [
      {
        id: CAT_UUID,
        name: 'T-Shirts',
        slug: 't-shirts',
        description: null,
        sizeChartImagePath: null,
        sizeChartImageUrl: null,
        sortOrder: 1,
        isActive: true,
        activeModelCount: 1,
        collectionIds: [COL_UUID],
        canHardDelete: false,
        hardDeleteBlockedReason: 'Nonaktifkan dahulu',
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ];
    collections = [
      {
        id: COL_UUID,
        name: 'Essential',
        slug: 'essential',
        description: null,
        status: COLLECTION_STATUS.ACTIVE,
        sortOrder: 1,
        isActive: true,
        activeModelCount: 1,
        canHardDelete: false,
        hardDeleteBlockedReason: null,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ];
    models = [
      {
        id: 1,
        slug: 'boxy-tee',
        name: 'Heavyweight Boxy Tee',
        description: null,
        basePrice: 85_000,
        weightGram: 250,
        imagePath: null,
        imageUrl: null,
        mockupTemplate: null,
        categoryId: CAT_UUID,
        collectionId: COL_UUID,
        category: { id: CAT_UUID, name: 'T-Shirts', slug: 't-shirts', sizeChartImageUrl: null },
        collection: {
          id: COL_UUID,
          name: 'Essential',
          slug: 'essential',
          status: COLLECTION_STATUS.ACTIVE,
        },
        colorMode: MODEL_COLOR_MODE.VARIANTS,
        defaultColorName: null,
        defaultColorHex: null,
        allowCustomColor: true,
        colorVariants: [
          {
            id: VARIANT_UUID,
            name: 'Jet Black',
            hexCode: '#111111',
            imagePath: null,
            imageUrl: null,
            sortOrder: 0,
            isActive: true,
          },
        ],
        sortOrder: 1,
        isActive: true,
        fabricIds: [1],
        orderUsageCount: 0,
        canHardDelete: false,
        hardDeleteBlockedReason: 'Masih aktif',
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ];
    fabrics = [];
    sizes = [];
    printSizes = [];
    paymentAccounts = [
      {
        id: 1,
        method: PAYMENT_METHOD.BANK_TRANSFER,
        providerName: 'BCA',
        accountNumber: '1234567890',
        accountHolder: 'PT YNG Apparel',
        qrImagePath: null,
        qrImageUrl: null,
        instructions: 'Sertakan kode order',
        isActive: true,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ];
    settingsState = {
      settings: {
        store_name: 'YNG Apparel',
        admin_whatsapp: '6281200000001',
        dp_percent: 50,
        dp_min_qty: 6,
        initial_payment_due_hours: 24,
        auto_complete_days: 7,
        dpi_ok_min: 200,
        dpi_warn_min: 120,
        max_design_file_mb: 10,
        signed_url_expiry_seconds: 3600,
        temp_upload_ttl_hours: 24,
        production_estimate_text: '7-10 hari kerja',
      },
      items: [
        {
          key: 'store_name',
          value: 'YNG Apparel',
          description: 'Nama toko',
          updatedAt: '2026-12-03T00:00:00.000Z',
        },
      ],
      homepageConfig: DEFAULT_HOMEPAGE_CONFIG,
      shippingConfig: DEFAULT_SHIPPING_CONFIG,
    };
    orderDetailState = createSampleOrderDetail();
    paymentItemState = {
      paymentUuid: PAYMENT_UUID,
      orderTransactionUuid: ORDER_UUID,
      orderCode: 'YNG-20261203-0001',
      customerName: 'Budi Santoso',
      customerWhatsapp: '6281234567890',
      productionStatus: PRODUCTION_STATUS.NEW_ORDER,
      paymentStage: PAYMENT_STAGE.DP,
      paymentStageLabel: getPaymentStageLabel(PAYMENT_STAGE.DP),
      paymentMethod: PAYMENT_METHOD.BANK_TRANSFER,
      paymentAccountId: 1,
      amount: 600_000,
      status: PAYMENT_STATUS.PENDING,
      hasProof: true,
      proofImageUrl: 'https://cdn.example.com/proof.jpg',
      rejectionReason: null,
      proofUploadedAt: '2026-12-03T09:00:00.000Z',
      verifiedAt: null,
      createdAt: '2026-12-03T09:00:00.000Z',
    };
  });

  describe('RBAC Ketat (401 Guest, 403 USER, 200 ADMIN + Cache-Control: no-store)', () => {
    it('menolak Guest (401) dan USER biasa (403) di ketiga domain admin', async () => {
      const queries = [
        'query { adminModels { id } }',
        'query { adminOrders { items { transactionUuid } } }',
        'query { adminDashboard { kpi { totalOrders } } }',
      ];

      for (const query of queries) {
        const guestRes = await request(app).post('/graphql').send({ query });
        expect(guestRes.status).toBe(200);
        expect(guestRes.body.errors[0].extensions.httpStatus).toBe(401);

        const userRes = await request(app)
          .post('/graphql')
          .set('Cookie', [customerCookie])
          .send({ query });
        expect(userRes.status).toBe(200);
        expect(userRes.body.errors[0].extensions.httpStatus).toBe(403);

        const adminRes = await request(app)
          .post('/graphql')
          .set('Cookie', [adminCookie])
          .send({ query });
        expect(adminRes.status).toBe(200);
        expect(adminRes.headers['cache-control']).toBe('no-store');
      }

      const guestMutRes = await request(app).post('/graphql').send({
        query: `mutation { updateAdminSettings(input: { store_name: "Hacker" }) { settings { store_name } } }`,
      });
      expect(guestMutRes.status).toBe(200);
      expect(guestMutRes.body.errors[0].extensions.httpStatus).toBe(401);

      const userMutRes = await request(app).post('/graphql').set('Cookie', [customerCookie]).send({
        query: `mutation { deactivateAdminPaymentAccount(id: 1) { id } }`,
      });
      expect(userMutRes.status).toBe(200);
      expect(userMutRes.body.errors[0].extensions.httpStatus).toBe(403);
    });
  });

  describe('Admin Master, Varian Warna, Hard Delete, & Homepage CMS', () => {
    it('menangani kategori, relasi koleksi, dan proteksi 2-step hard delete', async () => {
      // Masih aktif -> 409
      const blockedRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($id: String!) {
              hardDeleteAdminCategory(id: $id) { id deleted }
            }
          `,
          variables: { id: CAT_UUID },
        });
      expect(blockedRes.status).toBe(200);
      expect(blockedRes.body.errors[0].extensions.httpStatus).toBe(409);

      // Replace relasi koleksi + nonaktifkan + hard delete berhasil
      const replaceRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($id: String!, $input: ReplaceCategoryCollectionsInput!) {
              replaceAdminCategoryCollections(id: $id, input: $input) {
                id
                collectionIds
              }
            }
          `,
          variables: { id: CAT_UUID, input: { collectionIds: [COL_UUID, COL2_UUID] } },
        });
      expect(replaceRes.status).toBe(200);
      expect(replaceRes.body.data.replaceAdminCategoryCollections.collectionIds).toEqual([
        COL_UUID,
        COL2_UUID,
      ]);

      await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `mutation($id: String!) { deactivateAdminCategory(id: $id) { id isActive } }`,
          variables: { id: CAT_UUID },
        });

      const deleteRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `mutation($id: String!) { hardDeleteAdminCategory(id: $id) { id deleted } }`,
          variables: { id: CAT_UUID },
        });
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.hardDeleteAdminCategory).toEqual({
        id: CAT_UUID,
        deleted: true,
      });
    });

    it('membuat model, mengelola varian warna, rekening, dan menyimpan Homepage CMS (5 Hero + capsuleDrops)', async () => {
      const createModelRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($input: CreateGarmentModelInput!) {
              createAdminModel(input: $input) {
                id
                slug
                colorMode
                colorVariants { id name hexCode }
              }
            }
          `,
          variables: {
            input: {
              slug: 'heavy-hoodie',
              name: 'Heavyweight Hoodie',
              basePrice: 185_000,
              colorMode: 'VARIANTS',
              colorVariants: [{ name: 'Ash Heather', hexCode: '#CCCCCC' }],
            },
          },
        });
      expect(createModelRes.status).toBe(200);
      expect(createModelRes.body.data.createAdminModel.slug).toBe('heavy-hoodie');

      // Rekening pembayaran
      const accRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($input: CreatePaymentAccountInput!) {
              createAdminPaymentAccount(input: $input) { id method providerName }
            }
          `,
          variables: {
            input: {
              method: 'QRIS',
              providerName: 'YNG QRIS',
              accountHolder: 'YNG Studio',
              accountNumber: null,
            },
          },
        });
      expect(accRes.status).toBe(200);
      expect(accRes.body.data.createAdminPaymentAccount.method).toBe('QRIS');

      // Homepage CMS 5 Hero + capsuleDrops
      const settingsRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($input: UpdateAdminSettingsInput!) {
              updateAdminSettings(input: $input) {
                settings { store_name dp_percent }
                homepageConfig {
                  hero { collectionSlugs }
                  capsuleDrops { titleId titleEn }
                }
              }
            }
          `,
          variables: {
            input: {
              store_name: 'YNG Studio Official',
              dp_percent: 55,
              homepageConfig: {
                sections: DEFAULT_HOMEPAGE_CONFIG.sections,
                hero: {
                  ...DEFAULT_HOMEPAGE_CONFIG.hero,
                  mode: 'MANUAL',
                  collectionSlugs: ['c-1', 'c-2', 'c-3', 'c-4', 'c-5'],
                },
                categories: DEFAULT_HOMEPAGE_CONFIG.categories,
                collectionChapters: DEFAULT_HOMEPAGE_CONFIG.collectionChapters,
                capsuleDrops: { titleId: 'Rilis Kapsul', titleEn: 'Capsule Drops' },
                catalogCallout: DEFAULT_HOMEPAGE_CONFIG.catalogCallout,
              },
            },
          },
        });
      expect(settingsRes.status).toBe(200);
      expect(settingsRes.headers['cache-control']).toBe('no-store');
      expect(settingsRes.body.data.updateAdminSettings.settings.store_name).toBe(
        'YNG Studio Official'
      );
      expect(
        settingsRes.body.data.updateAdminSettings.homepageConfig.hero.collectionSlugs
      ).toHaveLength(5);
      expect(settingsRes.body.data.updateAdminSettings.homepageConfig.capsuleDrops).toEqual({
        titleId: 'Rilis Kapsul',
        titleEn: 'Capsule Drops',
      });

      // > 5 Hero collectionSlugs ditolak Zod (400)
      const invalidHeroRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `mutation($input: UpdateAdminSettingsInput!) { updateAdminSettings(input: $input) { settings { store_name } } }`,
          variables: {
            input: {
              homepageConfig: {
                ...DEFAULT_HOMEPAGE_CONFIG,
                hero: {
                  ...DEFAULT_HOMEPAGE_CONFIG.hero,
                  mode: 'MANUAL',
                  collectionSlugs: ['c-1', 'c-2', 'c-3', 'c-4', 'c-5', 'c-6'],
                },
              },
            },
          },
        });
      expect(invalidHeroRes.status).toBe(200);
      expect(invalidHeroRes.body.errors[0].extensions.httpStatus).toBe(400);
    });
  });

  describe('Admin Orders, Manual Order, QC Photo, & Pembayaran', () => {
    it('mendukung query daftar/kanban/detail, mutasi operasional order, order manual, dan verifikasi/penolakan pembayaran', async () => {
      const listRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            query($filter: AdminOrderListFilterInput) {
              adminOrders(filter: $filter) {
                items { transactionUuid orderCode cancelRequestStatus }
                meta { total }
              }
            }
          `,
          variables: { filter: { cancelRequest: 'PENDING', page: 1, limit: 10 } },
        });
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.adminOrders.items).toHaveLength(1);
      expect(listRes.body.data.adminOrders.items[0].cancelRequestStatus).toBe('PENDING');

      const manualRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($input: AdminCreateManualOrderInput!) {
              createAdminManualOrder(input: $input) {
                orderCode
                source
                customerName
                paymentScheme
              }
            }
          `,
          variables: {
            input: {
              source: 'WHATSAPP',
              customerName: 'Rina Manual',
              customerWhatsapp: '6281399998888',
              fulfillmentType: 'PICKUP',
              paymentScheme: 'FULL',
              items: [
                {
                  modelId: 1,
                  fabricId: 1,
                  sizes: [{ sizeId: 1, qty: 10 }],
                },
              ],
              paymentReceived: { received: true, paymentMethod: 'BANK_TRANSFER' },
            },
          },
        });
      expect(manualRes.status).toBe(200);
      expect(manualRes.body.data.createAdminManualOrder).toEqual({
        orderCode: 'YNG-MANUAL-0001',
        source: 'WHATSAPP',
        customerName: 'Rina Manual',
        paymentScheme: 'FULL',
      });

      const qcDelRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $photoId: SafeInt!) {
              deleteAdminOrderQcPhoto(uuid: $uuid, photoId: $photoId) {
                deletedId
              }
            }
          `,
          variables: { uuid: ORDER_UUID, photoId: 77 },
        });
      expect(qcDelRes.status).toBe(200);
      expect(qcDelRes.body.data.deleteAdminOrderQcPhoto).toEqual({ deletedId: 77 });

      const trackRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $input: AdminUpdateShipmentInput!) {
              updateAdminOrderTracking(uuid: $uuid, input: $input) {
                shippingCourier
                trackingReceiptNumber
                courierInfo { code name }
              }
            }
          `,
          variables: {
            uuid: ORDER_UUID,
            input: {
              shippingCourier: 'JNE',
              shippingService: 'REG',
              trackingReceiptNumber: 'JNE123456789',
            },
          },
        });
      expect(trackRes.status).toBe(200);
      expect(trackRes.body.data.updateAdminOrderTracking.courierInfo.code).toBe('JNE');

      const rejectCancelRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $input: AdminRejectCancelRequestInput!) {
              rejectAdminOrderCancelRequest(uuid: $uuid, input: $input) {
                cancelRequest { status adminNote resolvedAt }
              }
            }
          `,
          variables: {
            uuid: ORDER_UUID,
            input: { adminNote: 'Kain sudah dipotong sesuai permintaan.' },
          },
        });
      expect(rejectCancelRes.status).toBe(200);
      expect(rejectCancelRes.body.data.rejectAdminOrderCancelRequest.cancelRequest.status).toBe(
        'REJECTED'
      );

      const verifyRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($paymentUuid: String!, $input: AdminVerifyPaymentInput!) {
              verifyAdminPayment(paymentUuid: $paymentUuid, input: $input) {
                paymentUuid
                status
              }
            }
          `,
          variables: { paymentUuid: PAYMENT_UUID, input: { approve: true } },
        });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.verifyAdminPayment.status).toBe('VERIFIED');
    });
  });

  describe('Admin Dashboard & Reports', () => {
    it('mengembalikan KPI dashboard dan 4 laporan admin dengan Cache-Control: no-store serta menolak tanggal tidak valid', async () => {
      const dashRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            query($filter: AdminReportFilterInput) {
              adminDashboard(filter: $filter) {
                range { allTime }
                kpi { verifiedRevenue totalOrders totalQty }
                operational { newOrdersCount pendingPaymentProofCount }
              }
              adminSalesReport(filter: $filter) {
                groupBy
                series { period netRevenue }
              }
              adminOrdersReport(filter: $filter) {
                rows { orderCode grandTotal }
              }
              adminTopModelsReport(filter: $filter) {
                items { modelName revenueSharePercent }
              }
              adminTopCustomersReport(filter: $filter) {
                items { customerName orderCount }
              }
            }
          `,
          variables: {
            filter: { allTime: true, groupBy: 'month', limit: 5 },
          },
        });
      expect(dashRes.status).toBe(200);
      expect(dashRes.headers['cache-control']).toBe('no-store');
      expect(dashRes.body.data.adminDashboard.kpi.verifiedRevenue).toBe(2_400_000);
      expect(dashRes.body.data.adminSalesReport.groupBy).toBe('month');
      expect(dashRes.body.data.adminSalesReport.series[0].period).toBe('2026-12');
      expect(dashRes.body.data.adminTopModelsReport.items[0].modelName).toContain('limit 5');
      expect(dashRes.body.data.adminTopCustomersReport.items[0].customerName).toBe('Budi Santoso');

      const invalidDateRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `query($filter: AdminReportFilterInput) { adminDashboard(filter: $filter) { kpi { totalOrders } } }`,
          variables: { filter: { startDate: '2026-02-30' } },
        });
      expect(invalidDateRes.status).toBe(200);
      expect(invalidDateRes.body.errors[0].extensions.httpStatus).toBe(400);
    });
  });
});
