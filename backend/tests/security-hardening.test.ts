import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  PAYMENT_METHOD,
  USER_ROLE,
  buildTrackingUrl,
  sanitizeInternalRedirectPath,
} from '@yng/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountRepository } from '../src/models/accountModel.js';
import type { AdminOrderRepository } from '../src/models/adminOrderModel.js';
import type { CartRepository } from '../src/models/cartModel.js';
import type { CatalogRepository } from '../src/models/catalogModel.js';
import type { MasterRepository } from '../src/models/masterModel.js';
import type { OrderRepository, TrackerRepository } from '../src/models/orderModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { CATALOG_IMAGE_MAX_INPUT_PIXELS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { createRequireAuth, signAuthToken } = await import('../src/middleware/auth.js');
const { AppError, errorHandler, notFoundHandler } =
  await import('../src/middleware/errorHandler.js');
const { originCheck } = await import('../src/middleware/originCheck.js');
const { createAdminOrderModel } = await import('../src/models/adminOrderModel.js');
const { createRegionModel } = await import('../src/models/regionModel.js');
const { createAccountRouter } = await import('../src/routes/accountRoutes.js');
const { createAdminRouter } = await import('../src/routes/adminRoutes.js');
const { createAuthRouter } = await import('../src/routes/authRoutes.js');
const { createCartRouter } = await import('../src/routes/cartRoutes.js');
const { createOrderRouter } = await import('../src/routes/orderRoutes.js');
const { createPublicRouter } = await import('../src/routes/publicRoutes.js');
const { createRegionRouter } = await import('../src/routes/regionRoutes.js');
const { createTrackerRouter } = await import('../src/routes/trackerRoutes.js');
const { createAccountService } = await import('../src/services/accountService.js');
const { createAdminMasterService } = await import('../src/services/adminMasterService.js');
const { createAdminOrderService } = await import('../src/services/adminOrderService.js');
const { createCartService } = await import('../src/services/cartService.js');
const { createCatalogService } = await import('../src/services/catalogService.js');
const { createDesignUploadService, sanitizeDesignFileName } =
  await import('../src/services/designUploadService.js');
const { processCatalogImage } = await import('../src/services/imageService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createRegionService } = await import('../src/services/regionService.js');
const { assertSafeStoragePath } = await import('../src/services/storageService.js');
const { createTrackerService } = await import('../src/services/trackerService.js');
const { buildCsvDocument, sanitizeCsvCell } = await import('../src/utils/csv.js');

describe('Security Hardening & Regression Test Suite', () => {
  const ADMIN_UUID = '11111111-1111-4111-8111-111111111111';
  const USER_UUID = '22222222-2222-4222-8222-222222222222';
  const ORDER_UUID = '33333333-3333-4333-8333-333333333333';
  const PAYMENT_UUID = '44444444-4444-4444-8444-444444444444';

  const authUsers = new Map<string, AuthDbUserRow>([
    [
      ADMIN_UUID,
      {
        id: 1,
        user_uuid: ADMIN_UUID,
        role: USER_ROLE.ADMIN,
        full_name: 'Admin Security',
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
        full_name: 'Customer Security',
        email: 'customer@example.com',
        whatsapp: '6281234567890',
        is_active: true,
        token_version: 0,
      },
    ],
  ]);

  let server: http.Server;
  let baseUrl = '';
  let adminCookie = '';
  let userCookie = '';
  let executedAdminOrderQueries: Array<{ sql: string; params: unknown[] }> = [];
  let regionFetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeAll(async () => {
    const notImpl = async () => {
      throw new AppError('Not implemented in security mock.', 500);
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
      listPublicSettings: async () => [],
      listActivePaymentAccounts: async () => [],
      loadPricingReferenceData: async () => ({
        modelsById: new Map(),
        fabricsById: new Map(),
        compatibleModelFabrics: new Set(),
        fabricColorsById: new Map(),
        sizesById: new Map(),
        printSizesById: new Map(),
        dpMinQty: 12,
        dpPercent: 70,
      }),
    };

    const masterRepo: MasterRepository = {
      listCategories: async () => [],
      findCategoryById: async () => null,
      createCategory: notImpl,
      updateCategory: async () => null,
      deactivateCategory: async () => null,
      hardDeleteCategory: async () => null,
      replaceCategoryCollections: async () => null,
      reorderCategories: async () => [],
      listCollections: async () => [],
      findCollectionById: async () => null,
      createCollection: notImpl,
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
      createModel: notImpl,
      updateModel: async () => null,
      deactivateModel: async () => null,
      hardDeleteModel: async () => null,
      replaceModelFabrics: async () => null,
      listModelColorVariants: async () => [],
      findModelColorVariantById: async () => null,
      createModelColorVariant: notImpl,
      updateModelColorVariant: async () => null,
      deleteModelColorVariant: async () => null,
      reorderModelColorVariants: async () => [],
      listFabrics: async () => ({ fabrics: [], colorsByFabric: new Map() }),
      findFabricById: async () => null,
      createFabric: notImpl,
      updateFabric: async () => null,
      deactivateFabric: async () => null,
      hardDeleteFabric: async () => null,
      listFabricColors: async () => [],
      findFabricColorById: async () => null,
      createFabricColor: notImpl,
      updateFabricColor: async () => null,
      deactivateFabricColor: async () => null,
      hardDeleteFabricColor: async () => null,
      listSizes: async () => [],
      findSizeById: async () => null,
      createSize: notImpl,
      updateSize: async () => null,
      deactivateSize: async () => null,
      hardDeleteSize: async () => null,
      listPrintSizes: async () => [],
      findPrintSizeById: async () => null,
      createPrintSize: notImpl,
      updatePrintSize: async () => null,
      deactivatePrintSize: async () => null,
      hardDeletePrintSize: async () => null,
      listPaymentAccounts: async () => [],
      findPaymentAccountById: async () => null,
      createPaymentAccount: notImpl,
      updatePaymentAccount: async () => null,
      deactivatePaymentAccount: async () => null,
      listSettings: async () => [],
      updateSettingsAtomically: async () => [],
    };

    const adminOrderModelReal = createAdminOrderModel({
      query: (async (sql: string, params: unknown[] = []) => {
        executedAdminOrderQueries.push({ sql, params });
        if (sql.includes('COUNT(*)::int AS total')) {
          return { rows: [{ total: 0 }] };
        }
        return { rows: [] };
      }) as typeof import('../src/config/database.js').query,
      findOrderDetailByUuid: async () => null,
      getSignedUrlExpirySeconds: async () => 3600,
    });

    const orderRepo: OrderRepository & TrackerRepository = {
      createWebsiteOrderAtomic: notImpl,
      listOrdersByUser: async () => ({ rows: [], total: 0 }),
      findOrderDetailByUuid: async () => null,
      findOrderDetailByOrderCode: async () => null,
      findOrderPaymentsByTransactionUuid: async () => null,
      uploadPaymentProofAtomic: async (input) => {
        await input.processAndUploadProof(ORDER_UUID, PAYMENT_UUID);
        return null;
      },
      customerCancelOrderAtomic: async () => null,
      getSignedUrlExpirySeconds: async () => 3600,
    };

    const accountRepo: AccountRepository = {
      findUserWithPasswordById: async () => null,
      updateUserProfile: async () => null,
      countActiveOrdersByUser: async () => 0,
      deactivateCustomerAccount: async () => false,
      listAddressesByUser: async () => [],
      createAddressAtomic: notImpl,
      updateAddressAtomic: async () => null,
      deleteAddressAtomic: async () => false,
    };

    const cartRepo: CartRepository = {
      listByUser: async () => [],
      findByUuidAndUser: async () => null,
      createAtomic: notImpl,
      updateAtomic: async () => null,
      deleteAtomic: async () => null,
    };

    regionFetchMock = vi.fn<typeof fetch>();
    const regionRepo = createRegionModel({
      baseUrl: 'https://regions.example.test/api',
      timeoutMs: 100,
      fetchImpl: regionFetchMock,
    });

    const catalogService = createCatalogService({
      catalogRepo,
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
    });

    const designUploadService = createDesignUploadService({
      getMaxDesignFileMb: async () => 20,
      uploadToStorage: async (_bucket, filePath) => ({
        id: 'mock-design-id',
        path: filePath,
        fullPath: `designs/${filePath}`,
      }),
    });

    const masterService = createAdminMasterService({
      masterRepo,
      catalogStorage: {
        upload: async (_b, p) => ({ id: 'mock-cat-id', path: p, fullPath: `catalog/${p}` }),
        remove: async () => [],
      },
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
    });

    const adminOrderService = createAdminOrderService({
      adminOrderRepo: adminOrderModelReal as unknown as AdminOrderRepository,
      catalogRepo,
      storage: {
        upload: async (_b, p) => ({ id: 'id', path: p, fullPath: p }),
        download: async () => Buffer.alloc(0),
        remove: async () => [],
        getSignedUrl: async () => null,
      },
    });

    const orderService = createOrderService({
      orderRepo,
      catalogRepo,
      storage: {
        upload: async (_b, p) => ({ id: 'id', path: p, fullPath: p }),
        download: async () => Buffer.alloc(0),
        move: async () => ({ message: 'ok' }),
        remove: async () => [],
        getSignedUrl: async () => null,
      },
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
      telegram: {
        notifyNewOrder: async () => ({ sent: false, reason: 'disabled' }),
        notifyPaymentProofUploaded: async () => ({ sent: false, reason: 'disabled' }),
      },
    });

    const trackerService = createTrackerService({
      trackerRepo: orderRepo,
      catalogRepo,
      orderService,
      getSignedUrl: async () => null,
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/${p}` : null),
    });

    const accountService = createAccountService({ accountRepo });
    const cartService = createCartService({
      cartRepo,
      catalogRepo,
      removeStorageFiles: async () => [],
    });
    const regionService = createRegionService(regionRepo);

    const reqAuth = createRequireAuth(async (uuid) => authUsers.get(uuid) ?? null);
    const passThroughLimiter: express.RequestHandler = (_req, _res, next) => next();

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api', originCheck);
    app.use('/api/auth', createAuthRouter({ requireAuthMiddleware: reqAuth }));
    app.use(
      '/api/me',
      createAccountRouter({
        requireAuthMiddleware: reqAuth,
        accountService,
        orderService,
      })
    );
    app.use('/api/cart', createCartRouter({ requireAuthMiddleware: reqAuth, cartService }));
    app.use(
      '/api/orders',
      createOrderRouter({
        requireAuthMiddleware: reqAuth,
        uploadLimiterMiddleware: passThroughLimiter,
        trackerLimiterMiddleware: passThroughLimiter,
        orderMutationLimiterMiddleware: passThroughLimiter,
        orderService,
      })
    );
    app.use(
      '/api/track',
      createTrackerRouter({
        trackerService,
        trackerLimiterMiddleware: passThroughLimiter,
        uploadLimiterMiddleware: passThroughLimiter,
      })
    );
    app.use('/api/regions', createRegionRouter({ regionService }));
    app.use(
      '/api',
      createPublicRouter({
        catalogService,
        designUploadService,
        requireAuthMiddleware: reqAuth,
        uploadLimiterMiddleware: passThroughLimiter,
      })
    );
    app.use(
      '/api/admin',
      createAdminRouter({
        requireAuthMiddleware: reqAuth,
        masterService,
        adminOrderService,
        imageUploadLimiter: passThroughLimiter,
      })
    );
    app.use(notFoundHandler);
    app.use(errorHandler);

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    adminCookie = `${env.cookieName}=${signAuthToken({
      userUuid: ADMIN_UUID,
      role: USER_ROLE.ADMIN,
      tokenVersion: 0,
    })}`;
    userCookie = `${env.cookieName}=${signAuthToken({
      userUuid: USER_UUID,
      role: USER_ROLE.USER,
      tokenVersion: 0,
    })}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    executedAdminOrderQueries = [];
    regionFetchMock.mockReset();
  });

  it('1. SQLi Payloads tidak menginterpolasi SQL dan ditolak 400/404 dengan aman tanpa error 500', async () => {
    const sqliPayloads = ["' OR '1'='1", "'; DROP TABLE users; --", '1 UNION SELECT * FROM users'];

    for (const payload of sqliPayloads) {
      // Katalog slug lookup
      const modelRes = await fetch(`${baseUrl}/api/catalog/models/${encodeURIComponent(payload)}`);
      expect(modelRes.status).toBe(404);

      // Tracker lookup (wajib ditolak 400 oleh Zod regex)
      const trackRes = await fetch(`${baseUrl}/api/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: payload, whatsappLast4: '7890' }),
      });
      expect(trackRes.status).toBe(400);

      // Filter pencarian admin order -> wajib parameterized ($1), tidak pernah di-interpolasi ke SQL text
      const adminSearchRes = await fetch(
        `${baseUrl}/api/admin/orders?search=${encodeURIComponent(payload)}`,
        { headers: { Cookie: adminCookie } }
      );
      expect(adminSearchRes.status).toBe(200);
    }

    expect(executedAdminOrderQueries.length).toBeGreaterThan(0);
    for (const q of executedAdminOrderQueries) {
      expect(q.sql).not.toContain('DROP TABLE');
      expect(q.sql).not.toContain('UNION SELECT');
      expect(q.sql).not.toContain("'1'='1");
      if (q.sql.includes('ILIKE')) {
        expect(q.sql).toContain('$1');
      }
    }
  });

  it('2. Malware & Spoofed File Upload (PHP/HTML/MZ-EXE dengan ekstensi .png/.jpg/.pdf) ditolak 400 + Pixel Flood guard', async () => {
    const spoofedSamples = [
      {
        name: 'shell.png',
        mime: 'image/png',
        buf: Buffer.from('<?php system($_GET["cmd"]); ?>', 'utf8'),
      },
      {
        name: 'payload.jpg',
        mime: 'image/jpeg',
        buf: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
      },
      {
        name: 'trojan.pdf',
        mime: 'application/pdf',
        buf: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]), // MZ PE header
      },
    ];

    for (const sample of spoofedSamples) {
      // Endpoint upload desain customer
      const designForm = new FormData();
      designForm.append(
        'file',
        new Blob([Uint8Array.from(sample.buf)], { type: sample.mime }),
        sample.name
      );
      const designRes = await fetch(`${baseUrl}/api/uploads/design`, {
        method: 'POST',
        headers: { Cookie: userCookie },
        body: designForm,
      });
      expect(designRes.status).toBe(400);

      // Endpoint upload gambar katalog admin
      const catalogForm = new FormData();
      catalogForm.append('folder', 'models');
      catalogForm.append(
        'image',
        new Blob([Uint8Array.from(sample.buf)], { type: sample.mime }),
        sample.name
      );
      const catalogRes = await fetch(`${baseUrl}/api/admin/uploads/image`, {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: catalogForm,
      });
      expect(catalogRes.status).toBe(400);

      // Endpoint upload bukti pembayaran
      const proofForm = new FormData();
      proofForm.append('paymentMethod', PAYMENT_METHOD.BANK_TRANSFER);
      proofForm.append(
        'file',
        new Blob([Uint8Array.from(sample.buf)], { type: sample.mime }),
        sample.name
      );
      const proofRes = await fetch(
        `${baseUrl}/api/orders/${ORDER_UUID}/payments/${PAYMENT_UUID}/proof`,
        {
          method: 'POST',
          headers: { Cookie: userCookie },
          body: proofForm,
        }
      );
      expect(proofRes.status).toBe(400);
    }

    // Pixel Flood / Decompression Bomb Guard (> CATALOG_IMAGE_MAX_INPUT_PIXELS)
    const oversizeWidth = Math.ceil(Math.sqrt(CATALOG_IMAGE_MAX_INPUT_PIXELS)) + 100;
    const hugePng = await sharp({
      create: {
        width: oversizeWidth,
        height: oversizeWidth,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();

    await expect(processCatalogImage(hugePng, 'models')).rejects.toMatchObject({
      status: 400,
    });
  });

  it('3. Malicious SVG XSS / XXE / SSRF ditolak 400, sedangkan SVG bersih diterima 201', async () => {
    const maliciousSvgs = [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><circle cx="50" cy="50" r="40"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></body></foreignObject></svg>',
      '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/ssrf.png" width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"><animate attributeName="href" to="javascript:alert(1)"/></rect></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.example/leak.css);</style><rect width="10" height="10"/></svg>',
    ];

    for (const svgText of maliciousSvgs) {
      const form = new FormData();
      form.append('file', new Blob([svgText], { type: 'image/svg+xml' }), 'attack.svg');
      const res = await fetch(`${baseUrl}/api/uploads/design`, {
        method: 'POST',
        headers: { Cookie: userCookie },
        body: form,
      });
      expect(res.status).toBe(400);
    }

    const cleanSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>';
    const cleanForm = new FormData();
    cleanForm.append('file', new Blob([cleanSvg], { type: 'image/svg+xml' }), 'clean.svg');
    const okRes = await fetch(`${baseUrl}/api/uploads/design`, {
      method: 'POST',
      headers: { Cookie: userCookie },
      body: cleanForm,
    });
    expect(okRes.status).toBe(201);
  });

  it('4. Path Traversal & SSRF ditolak 400 tanpa memanggil upstream atau storage', async () => {
    // Path traversal pada imagePath master model
    const traversalModelRes = await fetch(`${baseUrl}/api/admin/models`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: 'test-traversal',
        name: 'Test Traversal',
        basePrice: 50000,
        imagePath: '../../etc/passwd',
      }),
    });
    expect(traversalModelRes.status).toBe(400);

    // Storage path traversal guard langsung
    expect(() => assertSafeStoragePath('../../etc/passwd')).toThrowError(AppError);
    expect(() => assertSafeStoragePath('models\\evil.png')).toThrowError(AppError);
    expect(() => assertSafeStoragePath('models/evil\0.png')).toThrowError(AppError);
    expect(() => assertSafeStoragePath('/etc/passwd')).toThrowError(AppError);
    expect(assertSafeStoragePath('models/0123456789abcdef0123456789abcdef.png')).toBe(
      'models/0123456789abcdef0123456789abcdef.png'
    );

    // Sanitasi filename Windows/Unix traversal
    expect(sanitizeDesignFileName('..\\..\\evil.png', 'png')).toBe('evil.png');
    expect(sanitizeDesignFileName('../../../../etc/passwd', 'pdf')).toBe('passwd');

    // SSRF / Path Traversal via endpoint regions
    const ssrfUrlRes = await fetch(`${baseUrl}/api/regions/regencies/11%2F..%2F..%2Fadmin`);
    expect(ssrfUrlRes.status).toBe(400);

    const dotRes = await fetch(`${baseUrl}/api/regions/regencies/%2e%2e`);
    expect([400, 404]).toContain(dotRes.status);

    const dotPrefixRes = await fetch(`${baseUrl}/api/regions/regencies/..admin`);
    expect(dotPrefixRes.status).toBe(400);

    const winTraversalRes = await fetch(
      `${baseUrl}/api/regions/regencies/${encodeURIComponent('11..\\..\\admin')}`
    );
    expect(winTraversalRes.status).toBe(400);

    // Defense-in-depth di regionModel langsung + redirect: 'error'
    const directRepo = createRegionModel({
      baseUrl: 'https://regions.example.test/api',
      fetchImpl: regionFetchMock,
    });
    await expect(directRepo.fetchRegencies('11/../../admin')).rejects.toMatchObject({
      status: 400,
    });
    await expect(directRepo.fetchDistricts('2171?ssrf=1')).rejects.toMatchObject({
      status: 400,
    });
    expect(regionFetchMock).not.toHaveBeenCalled();

    regionFetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify([{ id: '2171', name: 'KOTA BATAM' }]), { status: 200 })
    );
    await directRepo.fetchRegencies('21');
    expect(regionFetchMock).toHaveBeenCalledWith(
      'https://regions.example.test/api/regencies/21.json',
      expect.objectContaining({ redirect: 'error' })
    );
  });

  it('5. Auth Bypass, Privilege Escalation (Guest 401 / USER 403), CSRF Origin, & Cache-Control: no-store', async () => {
    const protectedAdminEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'PUT', path: '/api/admin/settings', body: { dp_percent: 50 } },
      { method: 'DELETE', path: '/api/admin/models/1/permanent' },
      {
        method: 'POST',
        path: `/api/admin/orders/${ORDER_UUID}/cancel-request/reject`,
        body: { adminNote: 'Ditolak' },
      },
      {
        method: 'PUT',
        path: `/api/admin/categories/${ORDER_UUID}/collections`,
        body: { collectionIds: [] },
      },
      { method: 'POST', path: '/api/admin/orders/manual', body: {} },
    ];

    for (const ep of protectedAdminEndpoints) {
      const guestRes = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      expect(guestRes.status, `Guest harus 401 di ${ep.method} ${ep.path}`).toBe(401);

      const userRes = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body
          ? { Cookie: userCookie, 'Content-Type': 'application/json' }
          : { Cookie: userCookie },
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      expect(userRes.status, `USER harus 403 di ${ep.method} ${ep.path}`).toBe(403);
    }

    // CSRF originCheck memblokir Origin asing
    const csrfRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        Cookie: adminCookie,
        Origin: 'https://evil-attacker.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ dp_percent: 50 }),
    });
    expect(csrfRes.status).toBe(403);

    // Cache-Control: no-store pada endpoint sensitif
    const sensitiveGets = [
      '/api/auth/me',
      '/api/me/addresses',
      '/api/me/orders',
      '/api/cart/items',
    ];
    for (const path of sensitiveGets) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Cookie: userCookie },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('6. Open Redirect, CSV Formula Injection, & Courier Tracking URL Safety', () => {
    // Open Redirect
    expect(sanitizeInternalRedirectPath('//evil.com')).toBeNull();
    expect(sanitizeInternalRedirectPath('/\\evil.com')).toBeNull();
    expect(sanitizeInternalRedirectPath('/\t/evil.com')).toBeNull();
    expect(sanitizeInternalRedirectPath('https://evil.com/phish')).toBeNull();
    expect(sanitizeInternalRedirectPath('javascript:alert(1)')).toBeNull();
    expect(sanitizeInternalRedirectPath('/login')).toBeNull();
    expect(sanitizeInternalRedirectPath('/register?next=1')).toBeNull();
    expect(sanitizeInternalRedirectPath('/custom-lab?model=basic-tee#step-2')).toBe(
      '/custom-lab?model=basic-tee#step-2'
    );

    // CSV Formula Injection
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe(`"'=CMD|' /C calc'!A0"`);
    expect(sanitizeCsvCell('+1+1')).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell('-2+3')).toBe(`"'-2+3"`);
    expect(sanitizeCsvCell('@SUM(1+1)')).toBe(`"'@SUM(1+1)"`);
    expect(sanitizeCsvCell('\t=1+1')).toBe(`"'\t=1+1"`);

    const csv = buildCsvDocument(['Customer'], [["=CMD|' /C calc'!A0"]]);
    expect(csv).toContain(`"'=CMD|' /C calc'!A0"`);

    // Courier Tracking URL Safety
    expect(buildTrackingUrl('EVIL_COURIER', 'RESI12345')).toBeNull();
    expect(buildTrackingUrl('JNE', 'javascript:alert(1)')).toBeNull();
    expect(buildTrackingUrl('JNE', 'JNE12345678')).toBe('https://www.jne.co.id/tracking-package');
  });
});
