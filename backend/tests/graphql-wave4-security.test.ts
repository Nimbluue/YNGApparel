import {
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_SHIPPING_CONFIG,
  FULFILLMENT_TYPE,
  ORDER_SOURCE,
  PAYMENT_SCHEME,
  PRODUCTION_STATUS,
  SHIPPING_METHOD,
  USER_ROLE,
  toPublicShippingConfig,
  type AdminOrderDetailDto,
  type OrderDetailDto,
  type OrderPaymentsResponseDto,
  type OrderSummaryDto,
  type PaginationMeta,
  type PublicCatalogCategoryDto,
  type PublicCatalogCollectionDto,
  type PublicCatalogConfigDto,
  type PublicFabricDto,
  type PublicGarmentModelDto,
  type PublicModelDetailDto,
  type PublicPaymentAccountDto,
  type PublicPrintSizeDto,
  type PublicSizeDto,
  type TrackerOrderDto,
} from '@yng/shared';
import rateLimit from 'express-rate-limit';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AdminReportRepository } from '../src/models/adminReportModel.js';
import type { RegionRepository } from '../src/models/regionModel.js';
import type { AdminMasterService } from '../src/services/adminMasterService.js';
import type { AdminOrderService } from '../src/services/adminOrderService.js';
import { createAdminReportService } from '../src/services/adminReportService.js';
import type { AuthService } from '../src/services/authService.js';
import type { CatalogModelsFilter, CatalogService } from '../src/services/catalogService.js';
import type { DesignUploadService } from '../src/services/designUploadService.js';
import type { OrderService } from '../src/services/orderService.js';
import { createRegionService } from '../src/services/regionService.js';
import type { TrackerService } from '../src/services/trackerService.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { createApp } = await import('../src/app.js');
const { signAuthToken } = await import('../src/middleware/auth.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000010';
const USER_A_UUID = '00000000-0000-4000-8000-000000000011';
const USER_B_UUID = '00000000-0000-4000-8000-000000000012';
const ORDER_B_UUID = '33333333-3333-4333-8333-333333333312';
const PAYMENT_B_UUID = '44444444-4444-4444-8444-444444444412';

const adminUserRow: AuthDbUserRow = {
  id: 1,
  user_uuid: ADMIN_UUID,
  role: USER_ROLE.SUPERADMIN,
  full_name: 'Superadmin Cutover',
  email: 'admin@yngapparel.com',
  whatsapp: '6281200000010',
  is_active: true,
  token_version: 1,
};

const userARow: AuthDbUserRow = {
  id: 2,
  user_uuid: USER_A_UUID,
  role: USER_ROLE.USER,
  full_name: 'Pelanggan A',
  email: 'usera@yngapparel.com',
  whatsapp: '6281200000011',
  is_active: true,
  token_version: 1,
};

const userBRow: AuthDbUserRow = {
  id: 3,
  user_uuid: USER_B_UUID,
  role: USER_ROLE.USER,
  full_name: 'Pelanggan B',
  email: 'userb@yngapparel.com',
  whatsapp: '6281200000012',
  is_active: true,
  token_version: 1,
};

const adminCookie = `${env.cookieName}=${signAuthToken({
  userUuid: adminUserRow.user_uuid,
  role: adminUserRow.role,
  tokenVersion: adminUserRow.token_version,
})}`;

const userACookie = `${env.cookieName}=${signAuthToken({
  userUuid: userARow.user_uuid,
  role: userARow.role,
  tokenVersion: userARow.token_version,
})}`;

const userBCookie = `${env.cookieName}=${signAuthToken({
  userUuid: userBRow.user_uuid,
  role: userBRow.role,
  tokenVersion: userBRow.token_version,
})}`;

function createUserOrderDetailB(): OrderDetailDto {
  const now = '2026-12-03T10:00:00.000Z';
  return {
    transactionUuid: ORDER_B_UUID,
    orderCode: 'YNG-B20001',
    source: ORDER_SOURCE.WEBSITE,
    customerName: 'Pelanggan B',
    customerWhatsapp: '6281200000012',
    fulfillmentType: FULFILLMENT_TYPE.PICKUP,
    shippingMethod: SHIPPING_METHOD.PICKUP,
    provinceName: null,
    cityName: null,
    districtName: null,
    postalCode: null,
    fullAddress: null,
    totalQty: 6,
    totalWeightGram: 1650,
    dpMinQtySnapshot: 6,
    isDpEligible: true,
    paymentScheme: PAYMENT_SCHEME.FULL,
    dpPercentSnapshot: 50,
    subtotalAmount: 600_000,
    discountAmount: 0,
    discountNote: null,
    shippingCost: 0,
    shippingFee: 0,
    grandTotal: 600_000,
    dpRequiredAmount: 600_000,
    remainingBalance: 600_000,
    productionStatus: PRODUCTION_STATUS.NEW_ORDER,
    designStatus: 'PENDING',
    designReviewNotes: null,
    estimatedFinishDate: null,
    courierCode: 'PICKUP',
    shippingCourier: 'PICKUP',
    shippingService: 'SELF_PICKUP',
    shippingEtd: 'Siap diambil setelah QC selesai',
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
    paymentDueAt: null,
    paymentDeadlineAt: null,
    estimatedLeadTime: {
      minWorkdays: 5,
      maxWorkdays: 7,
      estimatedCompletionMinAt: null,
      estimatedCompletionMaxAt: null,
    },
    canResubmitDesign: false,
    cancelledReason: null,
    cancelledAt: null,
    completedAt: null,
    cancelRequest: {
      status: 'NONE',
      reason: null,
      refundInfo: null,
      refundRequired: false,
      refundAmount: 0,
      refundStatus: 'NOT_REQUIRED',
      refundBankName: null,
      refundAccountNumber: null,
      refundAccountHolder: null,
      hasRefundProof: false,
      refundProofUrl: null,
      refundReference: null,
      refundedAt: null,
      requestedAt: null,
      resolvedAt: null,
      adminNote: null,
    },
    cancellationEligibility: 'INSTANT',
    cancellationInfo: {
      mode: 'INSTANT',
      canCancel: true,
      requiresRefundDetails: false,
      estimatedRefundAmount: 0,
    },
    createdAt: now,
    updatedAt: now,
    items: [],
    payments: [],
    paymentAccounts: [],
    qcPhotos: [],
    statusHistory: [],
    reviews: [],
    reviewableModels: [],
  };
}

describe('Migrasi GraphQL & Apollo Server — Gelombang 4 (Cutover Final & Regresi Keamanan)', () => {
  let regionFetchCalls = 0;
  let lastCatalogSearch: string | null = null;
  let forceInternalSqlError = false;

  const findUserByUuid = async (uuid: string): Promise<AuthDbUserRow | null> => {
    if (uuid === ADMIN_UUID) return adminUserRow;
    if (uuid === USER_A_UUID) return userARow;
    if (uuid === USER_B_UUID) return userBRow;
    return null;
  };

  const mockRegionRepo: RegionRepository = {
    async fetchProvinces() {
      regionFetchCalls += 1;
      return [{ id: '31', name: 'DKI JAKARTA' }];
    },
    async fetchRegencies() {
      regionFetchCalls += 1;
      return [{ id: '3174', name: 'KOTA JAKARTA SELATAN' }];
    },
    async fetchDistricts() {
      regionFetchCalls += 1;
      return [{ id: '3174010', name: 'KEBAYORAN BARU' }];
    },
  };
  const regionService = createRegionService(mockRegionRepo);

  const mockAuthService: AuthService = {
    async register() {
      return {
        requiresVerification: true,
        email: userARow.email,
        cooldownSeconds: 60,
        expiresInSeconds: 600,
        user: {
          id: userARow.id,
          userUuid: userARow.user_uuid,
          fullName: userARow.full_name,
          email: userARow.email,
          whatsapp: userARow.whatsapp,
          role: userARow.role,
          hasLocalPassword: true,
          googleLinked: false,
          tokenVersion: userARow.token_version,
        },
      };
    },
    async verifyRegistrationOtp() {
      throw new AppError('Kode OTP tidak valid.', 400);
    },
    async resendRegistrationOtp() {
      return {
        message: 'OTP dikirim.',
        email: userARow.email,
        cooldownSeconds: 60,
        expiresInSeconds: 600,
      };
    },
    async login() {
      throw new AppError('Email atau password salah.', 401);
    },
    async loginWithGoogle() {
      throw new AppError('Token Google tidak valid.', 401);
    },
    async changePassword() {
      throw new AppError('Tidak diimplementasikan pada mock.', 400);
    },
    async requestPasswordReset() {
      return {
        message: 'Jika email terdaftar, tautan reset telah dikirim.',
      };
    },
    async resetPassword() {
      throw new AppError('Token tidak valid.', 400);
    },
  };

  const mockCatalogService: CatalogService = {
    async listCategories(): Promise<PublicCatalogCategoryDto[]> {
      return [];
    },
    async listCollections(): Promise<PublicCatalogCollectionDto[]> {
      return [];
    },
    async listModels(filter?: CatalogModelsFilter): Promise<PublicGarmentModelDto[]> {
      if (forceInternalSqlError) {
        throw new Error(
          'syntax error at or near "SELECT password_hash FROM users WHERE email = $1"'
        );
      }
      lastCatalogSearch = filter?.search ?? null;
      return [
        {
          id: 1,
          slug: 'boxy-tee',
          name: 'Heavyweight Boxy Tee',
          description: null,
          basePrice: 85_000,
          weightGram: 250,
          imageUrl: null,
          mockupTemplate: null,
          categoryId: null,
          collectionId: null,
          category: null,
          collection: null,
          colorMode: 'FIXED',
          defaultColorName: 'Jet Black',
          defaultColorHex: '#111111',
          allowCustomColor: false,
          colorVariants: [],
          averageRating: 0,
          reviewCount: 0,
          sortOrder: 1,
          fabricIds: [1],
        },
      ];
    },
    async getModelBySlug(): Promise<PublicModelDetailDto> {
      throw new AppError('Model tidak ditemukan.', 404);
    },
    async listFabrics(): Promise<PublicFabricDto[]> {
      return [];
    },
    async listSizes(): Promise<PublicSizeDto[]> {
      return [{ id: 1, code: 'L', extraCharge: 0, sortOrder: 1 }];
    },
    async listPrintSizes(): Promise<PublicPrintSizeDto[]> {
      return [];
    },
    async getConfig(): Promise<PublicCatalogConfigDto> {
      return {
        storeName: 'YNG Apparel',
        adminWhatsapp: '6281200000001',
        dpPercent: 50,
        dpMinQty: 6,
        productionEstimateText: '7-10 hari kerja',
        maxDesignFileMb: 10,
        homepageConfig: DEFAULT_HOMEPAGE_CONFIG,
        shippingConfig: toPublicShippingConfig(DEFAULT_SHIPPING_CONFIG),
      };
    },
    async listPaymentAccounts(): Promise<PublicPaymentAccountDto[]> {
      return [];
    },
  };

  const mockOrderService: OrderService = {
    async checkoutFromCart() {
      return { order: createUserOrderDetailB(), deduplicated: false };
    },
    async listMyOrders(): Promise<{ items: OrderSummaryDto[]; meta: PaginationMeta }> {
      return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
    },
    async getMyOrderDetail(userId: number, transactionUuid: string): Promise<OrderDetailDto> {
      if (userId !== userBRow.id || transactionUuid !== ORDER_B_UUID) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return createUserOrderDetailB();
    },
    async getOrderPayments(): Promise<OrderPaymentsResponseDto> {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async uploadPaymentProof() {
      throw new AppError('Tagihan pembayaran tidak ditemukan.', 404);
    },
    async cancelMyOrder() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async cancelOrderByTracker() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async uploadDeliveryProof() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async confirmOrderReceived() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async resubmitOrderItemDesign() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
  };

  const mockTrackerService: TrackerService = {
    async lookupByCodeAndWhatsapp(): Promise<TrackerOrderDto> {
      throw new AppError('Data pesanan tidak ditemukan.', 404);
    },
    async getByMagicLinkUuid(): Promise<TrackerOrderDto> {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
    async uploadPaymentProofViaTracker() {
      throw new AppError('Tagihan pembayaran tidak ditemukan.', 404);
    },
    async cancelOrderViaTracker() {
      throw new AppError('Pesanan tidak ditemukan.', 404);
    },
  };

  const mockDesignUploadService: DesignUploadService = {
    async uploadCustomerDesign() {
      return {
        fileRef: `designs/carts/${USER_A_UUID}/mock.png`,
        fileName: 'mock.png',
        mimeType: 'image/png',
        sizeBytes: 128,
        width: 1000,
        height: 1000,
      };
    },
  };

  const dummyAdminSettings = {
    settings: {
      store_name: 'YNG Apparel',
      admin_whatsapp: '6281200000010',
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
    items: [],
    homepageConfig: DEFAULT_HOMEPAGE_CONFIG,
  };

  const mockAdminMasterService = {
    async uploadCatalogImage() {
      return { path: 'models/mock.webp', mimeType: 'image/webp' as const, sizeBytes: 128 };
    },
    async getSettings() {
      return dummyAdminSettings;
    },
    async updateSettings() {
      return dummyAdminSettings;
    },
  } as unknown as AdminMasterService;

  const mockAdminOrderService = {
    async listOrders() {
      return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
    },
    async uploadQcPhotos() {
      return [];
    },
    async generateOrderSpkPdf(transactionUuid: string) {
      if (transactionUuid !== ORDER_B_UUID) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return {
        orderCode: 'YNG-B20001',
        pdfBuffer: Buffer.from('%PDF-1.4\n%MockSPK\n%%EOF'),
      };
    },
    async createManualOrder(): Promise<AdminOrderDetailDto> {
      throw new AppError('Mock unused.', 400);
    },
    async uploadRefundProof(): Promise<AdminOrderDetailDto> {
      throw new AppError('Mock unused.', 404);
    },
    async completeRefund(): Promise<AdminOrderDetailDto> {
      throw new AppError('Mock unused.', 404);
    },
  } as unknown as AdminOrderService;

  const mockReportRepo: AdminReportRepository = {
    async getOperationalSnapshot() {
      return {
        newOrdersCount: 1,
        pendingPaymentProofCount: 0,
        readyToProcessCount: 1,
        printQueueCount: 0,
        awaitingSettlementCount: 0,
        overdueOrdersCount: 0,
        incompleteAddressCount: 0,
      };
    },
    async getPeriodKpi() {
      return {
        verifiedRevenue: 1_000_000,
        grossVerifiedPayments: 1_000_000,
        refundedAmount: 0,
        totalOrders: 1,
        activeOrders: 1,
        completedOrders: 0,
        cancelledOrders: 0,
        totalQty: 6,
        outstandingBalance: 0,
      };
    },
    async getSalesSeries() {
      return [];
    },
    async getStatusAndSourceBreakdowns() {
      return { byStatus: [], bySource: [] };
    },
    async getOrderReportRows() {
      return [
        {
          transactionUuid: ORDER_B_UUID,
          orderCode: 'YNG-B20001',
          createdAt: '2026-12-03T10:00:00.000Z',
          source: ORDER_SOURCE.WEBSITE,
          customerName: 'Pelanggan B',
          customerWhatsapp: '6281200000012',
          fulfillmentType: FULFILLMENT_TYPE.PICKUP,
          productionStatus: PRODUCTION_STATUS.NEW_ORDER,
          totalQty: 6,
          grandTotal: 600_000,
          verifiedPaid: 600_000,
          refundedAmount: 0,
          remainingBalance: 0,
        },
      ];
    },
    async getTopModels() {
      return [];
    },
    async getTopCustomers() {
      return [];
    },
  };

  const adminReportService = createAdminReportService({
    reportRepo: mockReportRepo,
    nowFn: () => new Date('2026-12-03T10:00:00.000Z'),
  });

  let cutoverApp: ReturnType<typeof createApp>;
  let devApp: ReturnType<typeof createApp>;
  let prodApp: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const strictLoginLimiter = rateLimit({
      windowMs: 60_000,
      max: 2,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        errors: [
          {
            message: 'Terlalu banyak percobaan login.',
            extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
          },
        ],
        data: null,
      },
    });

    const strictTrackerLimiter = rateLimit({
      windowMs: 60_000,
      max: 2,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        errors: [
          {
            message: 'Terlalu banyak permintaan pelacakan.',
            extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
          },
        ],
        data: null,
      },
    });

    cutoverApp = createApp({
      nodeEnv: 'test',
      enableGeneralLimiter: false,
      findUserByUuid,
      authService: mockAuthService,
      catalogService: mockCatalogService,
      regionService,
      orderService: mockOrderService,
      trackerService: mockTrackerService,
      designUploadService: mockDesignUploadService,
      adminMasterService: mockAdminMasterService,
      masterService: mockAdminMasterService,
      adminOrderService: mockAdminOrderService,
      adminReportService,
      loginLimiter: strictLoginLimiter,
      trackerLimiter: strictTrackerLimiter,
    });

    devApp = createApp({
      nodeEnv: 'development',
      enableGeneralLimiter: false,
      findUserByUuid,
      authService: mockAuthService,
      catalogService: mockCatalogService,
      regionService,
      orderService: mockOrderService,
      trackerService: mockTrackerService,
      designUploadService: mockDesignUploadService,
      adminMasterService: mockAdminMasterService,
      masterService: mockAdminMasterService,
      adminOrderService: mockAdminOrderService,
      adminReportService,
    });

    prodApp = createApp({
      nodeEnv: 'production',
      enableGeneralLimiter: false,
      findUserByUuid,
      authService: mockAuthService,
      catalogService: mockCatalogService,
      regionService,
      orderService: mockOrderService,
      trackerService: mockTrackerService,
      designUploadService: mockDesignUploadService,
      adminMasterService: mockAdminMasterService,
      masterService: mockAdminMasterService,
      adminOrderService: mockAdminOrderService,
      adminReportService,
    });

    await Promise.all([
      cutoverApp.ensureGraphQLStarted(),
      devApp.ensureGraphQLStarted(),
      prodApp.ensureGraphQLStarted(),
    ]);
  });

  afterAll(async () => {
    await Promise.all([cutoverApp.stopGraphQL(), devApp.stopGraphQL(), prodApp.stopGraphQL()]);
  });

  beforeEach(() => {
    regionFetchCalls = 0;
    lastCatalogSearch = null;
    forceInternalSqlError = false;
    regionService.clearCache();
  });

  describe('1. Cutover Permukaan HTTP (REST JSON -> 404, Health + 10 Endpoint Biner Hidup)', () => {
    it('mengembalikan 404 untuk seluruh rute REST JSON lama pada live createApp()', async () => {
      const legacyRoutes: Array<{ method: 'get' | 'post'; path: string }> = [
        { method: 'post', path: '/api/auth/login' },
        { method: 'get', path: '/api/catalog/models' },
        { method: 'get', path: '/api/me/addresses' },
        { method: 'get', path: '/api/cart/items' },
        { method: 'get', path: '/api/orders' },
        { method: 'post', path: '/api/track' },
        { method: 'get', path: '/api/wishlist' },
        { method: 'get', path: '/api/regions/provinces' },
        { method: 'get', path: '/api/admin/models' },
        { method: 'get', path: '/api/admin/orders' },
        { method: 'get', path: '/api/admin/settings' },
        { method: 'get', path: '/api/admin/dashboard' },
        { method: 'get', path: '/api/health/db' },
      ];

      for (const route of legacyRoutes) {
        const res = await request(cutoverApp)[route.method](route.path);
        expect(res.status, `${route.method.toUpperCase()} ${route.path} harus 404`).toBe(404);
      }
    });

    it('mempertahankan GET /api/health (200) dan seluruh 10 endpoint file biner (+ alias /csv) beserta guard auth/RBAC & no-store', async () => {
      const healthRes = await request(cutoverApp).get('/api/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers['cache-control']).toBe('no-store');
      expect(healthRes.body.data.status).toBe('ok');

      // 1. POST /api/uploads/design -> 401 tanpa login
      const designGuest = await request(cutoverApp).post('/api/uploads/design');
      expect(designGuest.status).toBe(401);
      expect(designGuest.headers['cache-control']).toBe('no-store');

      // 2. POST /api/orders/:uuid/payments/:paymentUuid/proof -> terpasang (400 validasi body/file, bukan 404)
      const orderProofRes = await request(cutoverApp)
        .post(`/api/orders/${ORDER_B_UUID}/payments/${PAYMENT_B_UUID}/proof`)
        .field('paymentMethod', 'BANK_TRANSFER');
      expect(orderProofRes.status).toBe(400);
      expect(orderProofRes.headers['cache-control']).toBe('no-store');

      // 3. POST /api/track/:uuid/payments/:paymentUuid/proof -> terpasang (400 validasi body/file, bukan 404)
      const trackProofRes = await request(cutoverApp)
        .post(`/api/track/${ORDER_B_UUID}/payments/${PAYMENT_B_UUID}/proof`)
        .field('paymentMethod', 'BANK_TRANSFER');
      expect(trackProofRes.status).toBe(400);
      expect(trackProofRes.headers['cache-control']).toBe('no-store');

      // 4. POST /api/admin/uploads/image -> 401 Guest, 403 USER
      const adminImgGuest = await request(cutoverApp).post('/api/admin/uploads/image');
      expect(adminImgGuest.status).toBe(401);
      const adminImgUser = await request(cutoverApp)
        .post('/api/admin/uploads/image')
        .set('Cookie', [userACookie]);
      expect(adminImgUser.status).toBe(403);

      // 5. POST /api/admin/orders/:uuid/qc-photos -> 401 Guest, 403 USER
      const qcGuest = await request(cutoverApp).post(`/api/admin/orders/${ORDER_B_UUID}/qc-photos`);
      expect(qcGuest.status).toBe(401);
      const qcUser = await request(cutoverApp)
        .post(`/api/admin/orders/${ORDER_B_UUID}/qc-photos`)
        .set('Cookie', [userACookie]);
      expect(qcUser.status).toBe(403);

      // 6. GET /api/admin/orders/:uuid/spk -> 401 Guest, 403 USER, 200 PDF + no-store untuk ADMIN
      const spkGuest = await request(cutoverApp).get(`/api/admin/orders/${ORDER_B_UUID}/spk`);
      expect(spkGuest.status).toBe(401);
      const spkUser = await request(cutoverApp)
        .get(`/api/admin/orders/${ORDER_B_UUID}/spk`)
        .set('Cookie', [userACookie]);
      expect(spkUser.status).toBe(403);
      const spkAdmin = await request(cutoverApp)
        .get(`/api/admin/orders/${ORDER_B_UUID}/spk`)
        .set('Cookie', [adminCookie]);
      expect(spkAdmin.status).toBe(200);
      expect(spkAdmin.headers['content-type']).toContain('application/pdf');
      expect(spkAdmin.headers['cache-control']).toBe('no-store');

      // 7. GET /api/admin/reports/export & alias /csv -> 401 Guest, 403 USER, 200 CSV + no-store untuk ADMIN
      const csvGuest = await request(cutoverApp).get('/api/admin/reports/export');
      expect(csvGuest.status).toBe(401);
      const csvUser = await request(cutoverApp)
        .get('/api/admin/reports/export')
        .set('Cookie', [userACookie]);
      expect(csvUser.status).toBe(403);
      const csvAdmin = await request(cutoverApp)
        .get('/api/admin/reports/export?type=orders&allTime=true')
        .set('Cookie', [adminCookie]);
      expect(csvAdmin.status).toBe(200);
      expect(csvAdmin.headers['content-type']).toContain('text/csv');
      expect(csvAdmin.headers['cache-control']).toBe('no-store');

      const csvAliasAdmin = await request(cutoverApp)
        .get('/api/admin/reports/csv?type=orders&allTime=true')
        .set('Cookie', [adminCookie]);
      expect(csvAliasAdmin.status).toBe(200);
      expect(csvAliasAdmin.headers['content-type']).toContain('text/csv');

      // 8. POST /api/admin/orders/:uuid/refund-proof -> 401 Guest, 403 USER, 400 bila ADMIN tanpa file + no-store
      const refundProofGuest = await request(cutoverApp).post(
        `/api/admin/orders/${ORDER_B_UUID}/refund-proof`
      );
      expect(refundProofGuest.status).toBe(401);
      expect(refundProofGuest.headers['cache-control']).toBe('no-store');
      const refundProofUser = await request(cutoverApp)
        .post(`/api/admin/orders/${ORDER_B_UUID}/refund-proof`)
        .set('Cookie', [userACookie]);
      expect(refundProofUser.status).toBe(403);
      expect(refundProofUser.headers['cache-control']).toBe('no-store');
      const refundProofAdminNoFile = await request(cutoverApp)
        .post(`/api/admin/orders/${ORDER_B_UUID}/refund-proof`)
        .set('Cookie', [adminCookie]);
      expect(refundProofAdminNoFile.status).toBe(400);
      expect(refundProofAdminNoFile.headers['cache-control']).toBe('no-store');

      // 9. POST /api/orders/:uuid/delivery-proof -> 401 Guest + no-store, terpasang untuk customer auth
      const deliveryProofGuest = await request(cutoverApp).post(
        `/api/orders/${ORDER_B_UUID}/delivery-proof`
      );
      expect(deliveryProofGuest.status).toBe(401);
      expect(deliveryProofGuest.headers['cache-control']).toBe('no-store');
      const deliveryProofUserNoFile = await request(cutoverApp)
        .post(`/api/orders/${ORDER_B_UUID}/delivery-proof`)
        .set('Cookie', [userACookie]);
      expect(deliveryProofUserNoFile.status).toBe(400);
      expect(deliveryProofUserNoFile.headers['cache-control']).toBe('no-store');

      // 10. POST /api/orders/:uuid/reviews/photo -> 401 Guest + no-store, terpasang untuk customer auth
      const reviewPhotoGuest = await request(cutoverApp).post(
        `/api/orders/${ORDER_B_UUID}/reviews/photo`
      );
      expect(reviewPhotoGuest.status).toBe(401);
      expect(reviewPhotoGuest.headers['cache-control']).toBe('no-store');
      const reviewPhotoUserNoFile = await request(cutoverApp)
        .post(`/api/orders/${ORDER_B_UUID}/reviews/photo`)
        .set('Cookie', [userACookie]);
      expect(reviewPhotoUserNoFile.status).toBe(400);
      expect(reviewPhotoUserNoFile.headers['cache-control']).toBe('no-store');
    });
  });

  describe('2. Perlindungan Keamanan GraphQL & Apollo Server', () => {
    it('menolak query bersarang dengan kedalaman > 8 (DEPTH_LIMIT_EXCEEDED)', async () => {
      const deepQuery = `
        query {
          ... on Query {
            ... on Query {
              ... on Query {
                ... on Query {
                  ... on Query {
                    ... on Query {
                      ... on Query {
                        ... on Query {
                          catalogSizes { id code }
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
      const res = await request(cutoverApp).post('/graphql').send({ query: deepQuery });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].extensions.code).toBe('DEPTH_LIMIT_EXCEEDED');
    });

    it('menonaktifkan introspection (__schema & __type) secara total pada mode NODE_ENV=production', async () => {
      const schemaRes = await request(prodApp)
        .post('/graphql')
        .send({ query: '{ __schema { queryType { name } } }' });
      expect(schemaRes.status).toBe(400);
      expect(schemaRes.body.errors).toBeDefined();

      const typeRes = await request(prodApp)
        .post('/graphql')
        .send({ query: '{ __type(name: "Query") { name } }' });
      expect(typeRes.status).toBe(400);
      expect(typeRes.body.errors).toBeDefined();
      expect(schemaRes.headers['content-security-policy']).toBeTruthy();
      expect(schemaRes.headers['x-content-type-options']).toBe('nosniff');

      const devHeaderRes = await request(cutoverApp)
        .post('/graphql')
        .send({ query: '{ catalogSizes { id } }' });
      expect(devHeaderRes.status).toBe(200);
      expect(devHeaderRes.headers['content-security-policy']).toBeUndefined();
      expect(devHeaderRes.headers['x-content-type-options']).toBe('nosniff');
    });

    it('mencegah bypass rate limiter via spoofing operationName maupun operasi anonim dan memblokir array batching', async () => {
      // Attempt 1: tanpa operationName
      const res1 = await request(cutoverApp).post('/graphql').send({
        query: `mutation { login(input: { email: "a@yng.com", password: "wrongpass" }) { user { email } } }`,
      });
      expect(res1.status).toBe(200);
      expect(res1.body.errors[0].extensions.httpStatus).toBe(401);

      // Attempt 2: operasi anonim dengan operationName palsu ("InnocentQuery")
      // Apollo menolak operationName yang tidak dikenal (400), tetapi AST rate limiter tetap menghitungnya
      const res2 = await request(cutoverApp).post('/graphql').send({
        operationName: 'InnocentQuery',
        query: `mutation { login(input: { email: "b@yng.com", password: "wrongpass" }) { user { email } } }`,
      });
      expect(res2.status).toBe(400);

      // Attempt 3: mutasi bernama InnocentQuery -> tetap kena batas 429 pada loginLimiter
      const res3 = await request(cutoverApp).post('/graphql').send({
        operationName: 'InnocentQuery',
        query: `mutation InnocentQuery { login(input: { email: "c@yng.com", password: "wrongpass" }) { user { email } } }`,
      });
      expect(res3.status).toBe(429);

      // AST Tracker rate limiter juga tidak bisa di-spoof
      const t1 = await request(cutoverApp).post('/graphql').send({
        operationName: 'InnocentQuery',
        query: `query InnocentQuery { trackOrderLookup(input: { code: "YNG-ABC234", whatsappLast4: "0012" }) { orderCode } }`,
      });
      expect(t1.status).toBe(200);
      expect(t1.body.errors[0].extensions.httpStatus).toBe(404);

      const t2 = await request(cutoverApp).post('/graphql').send({
        query: `query { trackOrderLookup(input: { code: "YNG-ABC234", whatsappLast4: "0012" }) { orderCode } }`,
      });
      expect(t2.status).toBe(200);
      expect(t2.body.errors[0].extensions.httpStatus).toBe(404);

      const t3 = await request(cutoverApp).post('/graphql').send({
        operationName: 'CatalogOnly',
        query: `query { trackOrderLookup(input: { code: "YNG-ABC234", whatsappLast4: "0012" }) { orderCode } }`,
      });
      expect(t3.status).toBe(429);

      // Query katalog normal tetap 200 tanpa terblokir limiter auth/tracker
      const catalogOk = await request(cutoverApp)
        .post('/graphql')
        .send({ query: '{ catalogSizes { id code } }' });
      expect(catalogOk.status).toBe(200);
      expect(catalogOk.body.data.catalogSizes).toHaveLength(1);

      // Array batching ditolak 400
      const batchRes = await request(cutoverApp)
        .post('/graphql')
        .send([{ query: '{ catalogSizes { id } }' }]);
      expect(batchRes.status).toBe(400);
    });

    it('menolak permintaan lintas-origin asing (CSRF originCheck -> 403) di /graphql dan endpoint biner, serta hanya mengizinkan Apollo Sandbox saat development', async () => {
      const gqlCsrf = await request(cutoverApp)
        .post('/graphql')
        .set('Origin', 'https://evil.example')
        .send({ query: '{ catalogSizes { id } }' });
      expect(gqlCsrf.status).toBe(403);

      const apiCsrf = await request(cutoverApp)
        .post('/api/uploads/design')
        .set('Origin', 'https://evil.example');
      expect(apiCsrf.status).toBe(403);

      // Mode development mengizinkan origin Apollo Sandbox lokal & embed, tetap menolak evil.example
      const devLocalhost = await request(devApp)
        .post('/graphql')
        .set('Origin', `http://localhost:${env.port}`)
        .send({ query: '{ catalogSizes { id } }' });
      expect(devLocalhost.status).toBe(200);
      expect(devLocalhost.headers['access-control-allow-origin']).toBe(
        `http://localhost:${env.port}`
      );

      const devLoopback = await request(devApp)
        .post('/graphql')
        .set('Origin', `http://127.0.0.1:${env.port}`)
        .send({ query: '{ catalogSizes { id } }' });
      expect(devLoopback.status).toBe(200);
      expect(devLoopback.headers['access-control-allow-origin']).toBe(
        `http://127.0.0.1:${env.port}`
      );

      const devSandbox = await request(devApp)
        .post('/graphql')
        .set('Origin', 'https://sandbox.embed.apollographql.com')
        .send({ query: '{ catalogSizes { id } }' });
      expect(devSandbox.status).toBe(200);
      expect(devSandbox.headers['access-control-allow-origin']).toBe(
        'https://sandbox.embed.apollographql.com'
      );

      const devEvil = await request(devApp)
        .post('/graphql')
        .set('Origin', 'https://evil.example')
        .send({ query: '{ catalogSizes { id } }' });
      expect(devEvil.status).toBe(403);

      // Mode production & test tetap menolak Apollo Sandbox dan origin backend lokal (403)
      const prodSandbox = await request(prodApp)
        .post('/graphql')
        .set('Origin', 'https://sandbox.embed.apollographql.com')
        .send({ query: '{ catalogSizes { id } }' });
      expect(prodSandbox.status).toBe(403);

      const prodLocalBackend = await request(prodApp)
        .post('/graphql')
        .set('Origin', `http://localhost:${env.port}`)
        .send({ query: '{ catalogSizes { id } }' });
      expect(prodLocalBackend.status).toBe(403);

      const prodEvil = await request(prodApp)
        .post('/graphql')
        .set('Origin', 'https://evil.example')
        .send({ query: '{ catalogSizes { id } }' });
      expect(prodEvil.status).toBe(403);

      const testSandbox = await request(cutoverApp)
        .post('/graphql')
        .set('Origin', 'https://sandbox.embed.apollographql.com')
        .send({ query: '{ catalogSizes { id } }' });
      expect(testSandbox.status).toBe(403);
    });

    it('aman terhadap payload SQLi pada variabel katalog/tracker dan memblokir SSRF traversal pada proxy wilayah (400)', async () => {
      const sqliRes = await request(cutoverApp)
        .post('/graphql')
        .send({
          query: `
            query($filter: CatalogModelsFilterInput) {
              catalogModels(filter: $filter) { id slug }
            }
          `,
          variables: { filter: { search: "' OR '1'='1'; DROP TABLE users; --" } },
        });
      expect(sqliRes.status).toBe(200);
      expect(lastCatalogSearch).toBe("' OR '1'='1'; DROP TABLE users; --");
      expect(sqliRes.body.data.catalogModels).toHaveLength(1);

      const ssrfRegencies = await request(cutoverApp)
        .post('/graphql')
        .send({
          query: `query($id: String!) { regionRegencies(provinceId: $id) { id name } }`,
          variables: { id: '11/../../admin' },
        });
      expect(ssrfRegencies.status).toBe(200);
      expect(ssrfRegencies.body.errors[0].extensions.httpStatus).toBe(400);
      expect(regionFetchCalls).toBe(0);

      const ssrfDistricts = await request(cutoverApp)
        .post('/graphql')
        .send({
          query: `query($id: String!) { regionDistricts(regencyId: $id) { id name } }`,
          variables: { id: 'https://169.254.169.254/latest' },
        });
      expect(ssrfDistricts.status).toBe(200);
      expect(ssrfDistricts.body.errors[0].extensions.httpStatus).toBe(400);
      expect(regionFetchCalls).toBe(0);
    });

    it('menolak payload prototype pollution (__proto__ / constructor) pada JSONObject (400)', async () => {
      const rawProtoPayload = JSON.stringify({
        query: `
          mutation($input: UpdateAdminSettingsInput!) {
            updateAdminSettings(input: $input) {
              settings { store_name }
            }
          }
        `,
        variables: {
          input: {
            homepageConfig: {
              ...DEFAULT_HOMEPAGE_CONFIG,
              hero: {
                ...DEFAULT_HOMEPAGE_CONFIG.hero,
                coverModelSlugs: '__PROTO_PLACEHOLDER__',
              },
            },
          },
        },
      }).replace(
        '"__PROTO_PLACEHOLDER__"',
        '{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":true}}}'
      );

      const protoRes = await request(cutoverApp)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .set('Content-Type', 'application/json')
        .send(rawProtoPayload);
      expect(protoRes.status).toBe(400);
      expect(protoRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect((Object.prototype as Record<string, unknown>).isAdmin).toBeUndefined();
      expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('menegakkan RBAC admin, isolasi IDOR myOrder (404), header Cache-Control: no-store, serta menyamarkan error internal SQL', async () => {
      // RBAC: Guest 401 & USER 403
      const guestAdminRes = await request(cutoverApp)
        .post('/graphql')
        .send({ query: '{ adminSettings { settings { store_name } } }' });
      expect(guestAdminRes.status).toBe(200);
      expect(guestAdminRes.body.errors[0].extensions.httpStatus).toBe(401);

      const userAdminRes = await request(cutoverApp)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({ query: '{ adminSettings { settings { store_name } } }' });
      expect(userAdminRes.status).toBe(200);
      expect(userAdminRes.body.errors[0].extensions.httpStatus).toBe(403);

      // IDOR: USER A mengakses order milik USER B -> 404
      const idorRes = await request(cutoverApp)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `query($uuid: String!) { myOrder(uuid: $uuid) { orderCode } }`,
          variables: { uuid: ORDER_B_UUID },
        });
      expect(idorRes.status).toBe(200);
      expect(idorRes.body.errors[0].extensions.httpStatus).toBe(404);
      expect(idorRes.headers['cache-control']).toBe('no-store');

      // Pemilik sah (USER B) berhasil + Cache-Control: no-store
      const ownerRes = await request(cutoverApp)
        .post('/graphql')
        .set('Cookie', [userBCookie])
        .send({
          query: `query($uuid: String!) { myOrder(uuid: $uuid) { orderCode } }`,
          variables: { uuid: ORDER_B_UUID },
        });
      expect(ownerRes.status).toBe(200);
      expect(ownerRes.headers['cache-control']).toBe('no-store');
      expect(ownerRes.body.data.myOrder.orderCode).toBe('YNG-B20001');

      // Error masking pada production: detail SQL & stacktrace disembunyikan
      forceInternalSqlError = true;
      const errRes = await request(prodApp)
        .post('/graphql')
        .send({ query: '{ catalogModels { id } }' });
      expect(errRes.status).toBe(200);
      expect(errRes.body.errors[0].message).toBe('Terjadi kesalahan pada server.');
      expect(errRes.body.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR');
      expect(errRes.body.errors[0].extensions.httpStatus).toBe(500);
      expect(errRes.body.errors[0].extensions.stacktrace).toBeUndefined();
      expect(JSON.stringify(errRes.body)).not.toContain('password_hash');
    });
  });
});
