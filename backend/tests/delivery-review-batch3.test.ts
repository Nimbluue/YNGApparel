import crypto from 'node:crypto';
import {
  CANCEL_REQUEST_STATUS,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  ORDER_SOURCE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  RECEIVED_BY_ROLE,
  REFUND_STATUS,
  SHIPPING_METHOD,
  USER_ROLE,
} from '@yng/shared';
import type { QueryResultRow } from 'pg';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  OrderDetailRecord,
  OrderItemRow,
  OrderPaymentRow,
  OrderRow,
  OrderStatusHistoryRow,
} from '../src/models/orderModel.js';
import type {
  AdminProductReviewRow,
  OrderModelReviewRow,
  PublicProductReviewRow,
  ReviewRepository,
} from '../src/models/reviewModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { createApp } = await import('../src/app.js');
const { STORAGE_BUCKETS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { AppError } = await import('../src/middleware/errorHandler.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { createAdminOrderModel } = await import('../src/models/adminOrderModel.js');
const { computeAutoCompleteAt, createOrderModel } = await import('../src/models/orderModel.js');
const { createAdminOrderService } = await import('../src/services/adminOrderService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createReviewService, sanitizeReviewComment } =
  await import('../src/services/reviewService.js');
const { createTrackerService } = await import('../src/services/trackerService.js');
const { runAutoCompleteShippedOrders } = await import('../src/jobs/autoCompleteShippedOrders.js');
const { maskReviewerName } = await import('../src/utils/masking.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000099';
const USER_A_UUID = '11111111-1111-4111-8111-111111111111';
const USER_B_UUID = '22222222-2222-4222-8222-222222222222';

const adminUserRow: AuthDbUserRow = {
  id: 99,
  user_uuid: ADMIN_UUID,
  full_name: 'Admin YNG',
  email: 'admin@yngapparel.com',
  whatsapp: '6281200000099',
  role: USER_ROLE.ADMIN,
  is_active: true,
  token_version: 1,
};

const userARow: AuthDbUserRow = {
  id: 1,
  user_uuid: USER_A_UUID,
  full_name: 'Fahd Kurniawan',
  email: 'fahd@example.com',
  whatsapp: '6281234567890',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const userBRow: AuthDbUserRow = {
  id: 2,
  user_uuid: USER_B_UUID,
  full_name: 'Siti Rahmawati',
  email: 'siti@example.com',
  whatsapp: '6289876543210',
  role: USER_ROLE.USER,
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

interface InMemoryReviewRecord {
  id: number;
  uuid: string;
  order_id: number;
  order_code: string;
  order_transaction_uuid: string;
  garment_model_id: number;
  model_slug: string;
  model_name: string;
  user_id: number;
  customer_name: string;
  rating: number;
  comment: string;
  photo_storage_path: string | null;
  photo_url: string | null;
  is_hidden: boolean;
  hidden_reason: string | null;
  moderated_by: number | null;
  moderated_at: string | null;
  created_at: string;
  updated_at: string;
}

describe('Batch 3 — Konfirmasi Pesanan Diterima, Auto-Complete 7 Hari, & Verified Reviews', () => {
  const shippingOrderUuid = 'aaaa1111-1111-4111-8111-111111111101';
  const adminShippingOrderUuid = 'bbbb2222-2222-4222-8222-222222222202';
  const inProductionOrderUuid = 'cccc3333-3333-4333-8333-333333333303';
  const completedOrderUuid = 'dddd4444-4444-4444-8444-444444444404';

  const MODEL_ID_BOXY = 11;
  const MODEL_SLUG_BOXY = 'boxy-tee';
  const MODEL_NAME_BOXY = 'Heavyweight Boxy Tee';
  const MODEL_ID_OTHER = 22;

  let app: ReturnType<typeof createApp>;
  let validPngBuffer: Buffer;
  let orders: OrderRow[];
  let orderItems: OrderItemRow[];
  let payments: OrderPaymentRow[];
  let statusHistory: OrderStatusHistoryRow[];
  let reviews: InMemoryReviewRecord[];
  let uploadedObjects: Array<{ bucket: string; path: string }>;
  let removedObjects: Array<{ bucket: string; path: string }>;
  let nextSeq = 700;

  function makeOrderRow(overrides: Partial<OrderRow> = {}): OrderRow {
    const now = '2026-12-01T08:00:00.000Z';
    return {
      id: 1,
      transaction_uuid: shippingOrderUuid,
      order_code: 'YNG-SHIP01',
      user_id: userARow.id,
      source: ORDER_SOURCE.WEBSITE,
      idempotency_key: null,
      customer_name: userARow.full_name,
      customer_whatsapp: userARow.whatsapp ?? '6281234567890',
      fulfillment_type: FULFILLMENT_TYPE.SHIP,
      shipping_method: SHIPPING_METHOD.COURIER,
      province_name: 'Kepulauan Riau',
      city_name: 'Kota Batam',
      district_name: 'Batam Kota',
      postal_code: '29461',
      full_address: 'Jl. Engku Putri No. 12',
      total_qty: 6,
      total_weight_gram: 1500,
      dp_min_qty_snapshot: 6,
      is_dp_eligible: true,
      payment_scheme: PAYMENT_SCHEME.FULL,
      dp_percent_snapshot: 50,
      subtotal_amount: 900_000,
      discount_amount: 0,
      discount_note: null,
      shipping_cost: 25_000,
      grand_total: 925_000,
      dp_required_amount: 925_000,
      remaining_balance: 0,
      refunded_amount: 0,
      production_status: PRODUCTION_STATUS.SHIPPING,
      design_status: DESIGN_STATUS.APPROVED,
      design_review_notes: null,
      admin_notes: null,
      estimated_finish_date: null,
      shipping_courier: 'JNE',
      shipping_service: 'REG',
      shipping_etd: '2-3 hari',
      tracking_receipt_number: 'JNE-99887766',
      shipped_at: now,
      received_at: null,
      received_by_role: null,
      delivery_proof_storage_path: null,
      delivery_note: null,
      payment_due_at: now,
      cancelled_reason: null,
      cancelled_at: null,
      completed_at: null,
      cancel_request_status: CANCEL_REQUEST_STATUS.NONE,
      cancel_request_reason: null,
      cancel_request_refund_info: null,
      cancel_requested_at: null,
      cancel_request_resolved_at: null,
      cancel_request_admin_note: null,
      refund_required: false,
      refund_amount: 0,
      refund_status: REFUND_STATUS.NOT_REQUIRED,
      refund_bank_name: null,
      refund_account_number: null,
      refund_account_holder: null,
      refund_proof_storage_path: null,
      refund_reference: null,
      refunded_by: null,
      refunded_at: null,
      created_at: now,
      updated_at: now,
      ...overrides,
    };
  }

  function makeOrderItem(orderId: number, modelId = MODEL_ID_BOXY): OrderItemRow {
    return {
      id: nextSeq++,
      order_id: orderId,
      model_id: modelId,
      fabric_id: 1,
      model_name: MODEL_NAME_BOXY,
      fabric_name: 'Cotton Combed 24s',
      fabric_color_id: 1,
      is_custom_color: false,
      color_name: 'Jet Black',
      color_hex: '#111111',
      needs_design_help: false,
      production_notes: null,
      locked_base_price: 150_000,
      locked_fabric_price: 0,
      item_qty: 6,
      line_subtotal: 900_000,
    };
  }

  function makeVerifiedPayment(orderId: number, amount = 925_000): OrderPaymentRow {
    const now = '2026-12-01T09:00:00.000Z';
    return {
      id: nextSeq++,
      payment_uuid: `pay-${orderId}-${nextSeq}`,
      order_id: orderId,
      payment_stage: PAYMENT_STAGE.FULL,
      payment_method: PAYMENT_METHOD.BANK_TRANSFER,
      payment_account_id: 1,
      amount,
      proof_image_path: `proofs/${orderId}/pay.jpg`,
      status: PAYMENT_STATUS.VERIFIED,
      rejection_reason: null,
      proof_uploaded_at: now,
      verified_at: now,
      created_at: now,
    };
  }

  function buildOrderDetail(order: OrderRow): OrderDetailRecord {
    return {
      order,
      items: orderItems.filter((item) => item.order_id === order.id),
      itemSizes: [],
      itemPrints: [],
      payments: payments.filter((p) => p.order_id === order.id),
      qcPhotos: [
        { id: 1, order_id: order.id, photo_path: 'qc/sample.jpg', created_at: order.created_at },
      ],
      statusHistory: statusHistory.filter((h) => h.order_id === order.id),
    };
  }

  const fakeSqlQuery = async <T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<{ rows: T[] }> => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM orders WHERE transaction_uuid = $1 AND user_id = $2')) {
      const txUuid = String(params[0]);
      const uid = Number(params[1]);
      const found = orders.find((o) => o.transaction_uuid === txUuid && o.user_id === uid);
      return { rows: (found ? [found] : []) as T[] };
    }

    if (normalized.includes('FROM orders WHERE transaction_uuid = $1')) {
      const txUuid = String(params[0]);
      const found = orders.find((o) => o.transaction_uuid === txUuid);
      return { rows: (found ? [found] : []) as T[] };
    }

    if (normalized.includes('FROM orders WHERE order_code = $1')) {
      const code = String(params[0]);
      const found = orders.find((o) => o.order_code === code);
      return { rows: (found ? [found] : []) as T[] };
    }

    if (normalized.includes('FROM order_items WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      return { rows: orderItems.filter((i) => i.order_id === orderId) as T[] };
    }

    if (normalized.includes('FROM payments WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      return { rows: payments.filter((p) => p.order_id === orderId) as T[] };
    }

    if (normalized.includes('FROM order_qc_photos WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      if (normalized.startsWith('SELECT COUNT')) {
        return { rows: [{ cnt: 1 }] as T[] };
      }
      return {
        rows: [
          {
            id: 1,
            order_id: orderId,
            photo_path: 'qc/sample.jpg',
            created_at: '2026-12-01T10:00:00.000Z',
          },
        ] as T[],
      };
    }

    if (normalized.includes('FROM order_status_history WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      return { rows: statusHistory.filter((h) => h.order_id === orderId) as T[] };
    }

    if (normalized.includes('FROM product_reviews pr')) {
      const orderId = Number(params[0]);
      const rows = reviews
        .filter((r) => r.order_id === orderId)
        .map((r) => ({
          uuid: r.uuid,
          garment_model_id: r.garment_model_id,
          model_slug: r.model_slug,
          model_name: r.model_name,
          rating: r.rating,
          comment: r.comment,
          photo_storage_path: r.photo_storage_path,
          photo_url: r.photo_url,
          is_hidden: r.is_hidden,
          created_at: r.created_at,
        }));
      return { rows: rows as T[] };
    }

    if (normalized.includes('FROM garment_models WHERE id = ANY($1::bigint[])')) {
      return {
        rows: [
          {
            id: MODEL_ID_BOXY,
            slug: MODEL_SLUG_BOXY,
            image_path: 'models/boxy-tee.jpg',
          },
        ] as T[],
      };
    }

    if (normalized.includes('FROM app_settings')) {
      return { rows: [{ setting_value: '3600' }] as T[] };
    }

    if (normalized.startsWith('UPDATE orders SET delivery_proof_storage_path = $1 WHERE id = $2')) {
      const order = orders.find((o) => o.id === Number(params[1]))!;
      order.delivery_proof_storage_path = String(params[0]);
      order.updated_at = new Date().toISOString();
      return { rows: [order] as T[] };
    }

    if (
      normalized.startsWith(
        'UPDATE orders SET production_status = $1, completed_at = COALESCE(completed_at, NOW()), received_at = NOW(), received_by_role = $2'
      )
    ) {
      const order = orders.find((o) => o.id === Number(params[3]))!;
      const nowIso = new Date().toISOString();
      order.production_status = params[0] as OrderRow['production_status'];
      order.completed_at = order.completed_at ?? nowIso;
      order.received_at = nowIso;
      order.received_by_role = params[1] as OrderRow['received_by_role'];
      if (params[2] !== null && params[2] !== undefined) {
        order.delivery_note = String(params[2]);
      }
      order.updated_at = nowIso;
      return { rows: [] as T[] };
    }

    if (
      normalized.startsWith(
        'UPDATE orders SET production_status = $1, completed_at = COALESCE(completed_at, NOW()), received_at = COALESCE(received_at, NOW()), received_by_role = COALESCE(received_by_role, $2)'
      )
    ) {
      const order = orders.find((o) => o.id === Number(params[2]))!;
      const nowIso = new Date().toISOString();
      order.production_status = params[0] as OrderRow['production_status'];
      order.completed_at = order.completed_at ?? nowIso;
      order.received_at = order.received_at ?? nowIso;
      order.received_by_role =
        order.received_by_role ?? (params[1] as OrderRow['received_by_role']);
      order.updated_at = nowIso;
      return { rows: [] as T[] };
    }

    if (normalized.startsWith('INSERT INTO order_status_history')) {
      statusHistory.push({
        id: nextSeq++,
        order_id: Number(params[0]),
        from_status: (params[1] as string | null) ?? null,
        to_status: String(params[2]),
        notes: (params[3] as string | null) ?? null,
        created_at: new Date().toISOString(),
      });
      return { rows: [] as T[] };
    }

    throw new Error(`Unexpected SQL in delivery-review-batch3 test: ${normalized}`);
  };

  const fakeWithTransaction = async <T>(
    callback: (client: { query: typeof fakeSqlQuery }) => Promise<T>
  ): Promise<T> => callback({ query: fakeSqlQuery });

  const mockPricingCatalogRepo = {
    async loadPricingReferenceData() {
      return {
        modelsById: new Map(),
        fabricsById: new Map(),
        sizesById: new Map(),
        printSizesById: new Map(),
        dpPercent: 50,
        dpMinQty: 6,
      };
    },
    async listActivePaymentAccounts() {
      return [];
    },
  };

  const orderRepo = {
    ...createOrderModel({
      query: fakeSqlQuery as never,
      withTransaction: fakeWithTransaction as never,
    }),
    async findOrderDetailByUuid(transactionUuid: string, userId?: number) {
      const found = orders.find(
        (o) =>
          o.transaction_uuid === transactionUuid && (userId === undefined || o.user_id === userId)
      );
      return found ? buildOrderDetail(found) : null;
    },
  };

  const adminOrderRepo = createAdminOrderModel({
    query: fakeSqlQuery as never,
    withTransaction: fakeWithTransaction as never,
    findOrderDetailByUuid: async (transactionUuid: string) => {
      const found = orders.find((o) => o.transaction_uuid === transactionUuid);
      return found ? buildOrderDetail(found) : null;
    },
    getSignedUrlExpirySeconds: async () => 3600,
  });

  const mockReviewRepo: ReviewRepository = {
    async findOrderOwnershipForReview(transactionUuid, userId) {
      const order = orders.find(
        (o) => o.transaction_uuid === transactionUuid && o.user_id === userId
      );
      if (!order) return null;
      return {
        id: order.id,
        transaction_uuid: order.transaction_uuid,
        production_status: order.production_status,
      };
    },

    async createReviewAtomic({
      orderUuid,
      userId,
      garmentModelId,
      rating,
      comment,
      photoStoragePath,
      photoUrl,
    }): Promise<OrderModelReviewRow> {
      const order = orders.find((o) => o.transaction_uuid === orderUuid && o.user_id === userId);
      if (!order) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      if (order.production_status !== PRODUCTION_STATUS.COMPLETED) {
        throw new AppError(
          'Ulasan produk hanya dapat dikirim setelah pesanan selesai diterima.',
          400
        );
      }
      const inOrder = orderItems.some(
        (item) => item.order_id === order.id && item.model_id === garmentModelId
      );
      if (!inOrder) {
        throw new AppError('Model pakaian ini tidak terdapat pada pesanan Anda.', 400);
      }
      const exists = reviews.some(
        (r) => r.order_id === order.id && r.garment_model_id === garmentModelId
      );
      if (exists) {
        throw new AppError(
          'Anda sudah memberikan ulasan untuk model pakaian ini pada pesanan tersebut.',
          409
        );
      }

      const now = new Date().toISOString();
      const created: InMemoryReviewRecord = {
        id: nextSeq++,
        uuid: crypto.randomUUID(),
        order_id: order.id,
        order_code: order.order_code,
        order_transaction_uuid: order.transaction_uuid,
        garment_model_id: garmentModelId,
        model_slug: MODEL_SLUG_BOXY,
        model_name: MODEL_NAME_BOXY,
        user_id: userId,
        customer_name: order.customer_name,
        rating,
        comment,
        photo_storage_path: photoStoragePath,
        photo_url: photoUrl,
        is_hidden: false,
        hidden_reason: null,
        moderated_by: null,
        moderated_at: null,
        created_at: now,
        updated_at: now,
      };
      reviews.push(created);
      return created;
    },

    async listPublicReviewsByModelSlug(modelSlug, pagination) {
      if (modelSlug !== MODEL_SLUG_BOXY) {
        return null;
      }
      const visible = reviews.filter((r) => r.model_slug === modelSlug && !r.is_hidden);
      const count = visible.length;
      const avg =
        count === 0
          ? 0
          : Math.round((visible.reduce((acc, item) => acc + item.rating, 0) / count) * 100) / 100;
      const ratingCounts = [5, 4, 3, 2, 1].map((star) => ({
        rating: star,
        count: visible.filter((item) => item.rating === star).length,
      }));
      const offset = (pagination.page - 1) * pagination.limit;
      const pagedRows: PublicProductReviewRow[] = visible
        .slice()
        .reverse()
        .slice(offset, offset + pagination.limit)
        .map((r) => ({
          uuid: r.uuid,
          customer_name: r.customer_name,
          rating: r.rating,
          comment: r.comment,
          photo_storage_path: r.photo_storage_path,
          photo_url: r.photo_url,
          created_at: r.created_at,
        }));
      return {
        averageRating: avg,
        reviewCount: count,
        ratingCounts,
        rows: pagedRows,
        total: count,
      };
    },

    async listAdminReviews(filter) {
      let matched = reviews.slice();
      if (typeof filter.isHidden === 'boolean') {
        matched = matched.filter((r) => r.is_hidden === filter.isHidden);
      }
      if (typeof filter.rating === 'number') {
        matched = matched.filter((r) => r.rating === filter.rating);
      }
      if (filter.search?.trim()) {
        const needle = filter.search.trim().toLowerCase();
        matched = matched.filter(
          (r) =>
            r.order_code.toLowerCase().includes(needle) ||
            r.model_name.toLowerCase().includes(needle) ||
            r.customer_name.toLowerCase().includes(needle) ||
            r.comment.toLowerCase().includes(needle)
        );
      }
      const offset = (filter.page - 1) * filter.limit;
      const rows: AdminProductReviewRow[] = matched
        .slice(offset, offset + filter.limit)
        .map((r) => ({
          uuid: r.uuid,
          order_code: r.order_code,
          order_transaction_uuid: r.order_transaction_uuid,
          garment_model_id: r.garment_model_id,
          model_name: r.model_name,
          model_slug: r.model_slug,
          customer_name: r.customer_name,
          rating: r.rating,
          comment: r.comment,
          photo_storage_path: r.photo_storage_path,
          photo_url: r.photo_url,
          is_hidden: r.is_hidden,
          hidden_reason: r.hidden_reason,
          moderated_at: r.moderated_at,
          created_at: r.created_at,
        }));
      return { rows, total: matched.length };
    },

    async moderateReviewAtomic({ reviewUuid, isHidden, hiddenReason, adminUserId }) {
      const found = reviews.find((r) => r.uuid === reviewUuid);
      if (!found) return null;
      found.is_hidden = isHidden;
      found.hidden_reason = isHidden ? (hiddenReason?.trim() ?? null) : null;
      found.moderated_by = adminUserId;
      found.moderated_at = new Date().toISOString();
      found.updated_at = found.moderated_at;
      return {
        uuid: found.uuid,
        order_code: found.order_code,
        order_transaction_uuid: found.order_transaction_uuid,
        garment_model_id: found.garment_model_id,
        model_name: found.model_name,
        model_slug: found.model_slug,
        customer_name: found.customer_name,
        rating: found.rating,
        comment: found.comment,
        photo_storage_path: found.photo_storage_path,
        photo_url: found.photo_url,
        is_hidden: found.is_hidden,
        hidden_reason: found.hidden_reason,
        moderated_at: found.moderated_at,
        created_at: found.created_at,
      };
    },
  };

  beforeAll(async () => {
    validPngBuffer = await sharp({
      create: {
        width: 120,
        height: 120,
        channels: 3,
        background: { r: 22, g: 22, b: 22 },
      },
    })
      .png()
      .toBuffer();

    const mockStorage = {
      upload: async (bucket: string, storagePath: string) => {
        uploadedObjects.push({ bucket, path: storagePath });
        return { id: storagePath, path: storagePath, fullPath: `${bucket}/${storagePath}` };
      },
      download: async () => Buffer.alloc(0),
      move: async () => ({ message: 'moved' }),
      remove: async (bucket: string, paths: string | readonly string[]) => {
        const list = typeof paths === 'string' ? [paths] : paths;
        for (const p of list) {
          removedObjects.push({ bucket, path: p });
        }
        return [];
      },
      getSignedUrl: async (bucket: string, storagePath: string | null) =>
        storagePath ? `https://signed.example.local/${bucket}/${storagePath}?sig=mock` : null,
    };

    const orderService = createOrderService({
      orderRepo: orderRepo as never,
      catalogRepo: mockPricingCatalogRepo as never,
      storage: mockStorage,
      getPublicCatalogUrl: (filePath) =>
        filePath ? `https://cdn.example.local/${STORAGE_BUCKETS.CATALOG}/${filePath}` : null,
    });

    const adminOrderService = createAdminOrderService({
      adminOrderRepo: adminOrderRepo as never,
      catalogRepo: mockPricingCatalogRepo as never,
      storage: mockStorage,
    });

    const reviewService = createReviewService({
      reviewRepo: mockReviewRepo,
      storage: mockStorage,
      getPublicCatalogUrl: (filePath) =>
        filePath ? `https://cdn.example.local/${STORAGE_BUCKETS.CATALOG}/${filePath}` : null,
    });

    const trackerService = createTrackerService({
      trackerRepo: orderRepo as never,
      catalogRepo: mockPricingCatalogRepo as never,
      getSignedUrl: mockStorage.getSignedUrl,
    });

    app = createApp({
      enableGeneralLimiter: false,
      findUserByUuid: async (uuid: string) => {
        if (uuid === ADMIN_UUID) return adminUserRow;
        if (uuid === USER_A_UUID) return userARow;
        if (uuid === USER_B_UUID) return userBRow;
        return null;
      },
      orderService,
      adminOrderService,
      reviewService,
      trackerService,
    });

    await app.ensureGraphQLStarted();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  beforeEach(() => {
    uploadedObjects = [];
    removedObjects = [];
    reviews = [];

    orders = [
      makeOrderRow({
        id: 1,
        transaction_uuid: shippingOrderUuid,
        order_code: 'YNG-SHIP01',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.SHIPPING,
        remaining_balance: 0,
      }),
      makeOrderRow({
        id: 2,
        transaction_uuid: adminShippingOrderUuid,
        order_code: 'YNG-ADM002',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.SHIPPING,
        remaining_balance: 0,
      }),
      makeOrderRow({
        id: 3,
        transaction_uuid: inProductionOrderUuid,
        order_code: 'YNG-PROD03',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.PRINT_QUEUE,
        shipped_at: null,
        remaining_balance: 0,
      }),
      makeOrderRow({
        id: 4,
        transaction_uuid: completedOrderUuid,
        order_code: 'YNG-COMP04',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.COMPLETED,
        received_at: '2026-12-03T10:00:00.000Z',
        received_by_role: RECEIVED_BY_ROLE.USER,
        completed_at: '2026-12-03T10:00:00.000Z',
        remaining_balance: 0,
      }),
    ];

    orderItems = [makeOrderItem(1), makeOrderItem(2), makeOrderItem(3), makeOrderItem(4)];

    payments = [
      makeVerifiedPayment(1),
      makeVerifiedPayment(2),
      makeVerifiedPayment(3),
      makeVerifiedPayment(4),
    ];

    statusHistory = [];
  });

  describe('Unit Helper: Masking, Sanitasi Komentar, & Auto-Complete Deadline', () => {
    it('menyamarkan nama pengulas dengan sopan, membersihkan tag HTML, dan menghitung batas auto-complete 7 hari', () => {
      expect(maskReviewerName('Fahd Kurniawan')).toBe('Fahd K.');
      expect(maskReviewerName('Siti')).toBe('Si***');
      expect(maskReviewerName('   ')).toBe('Pelanggan');

      expect(
        sanitizeReviewComment('  <b>Kain</b> <script>alert(1)</script> nyaman dipakai!  ')
      ).toBe('Kain alert(1) nyaman dipakai!');
      expect(sanitizeReviewComment(null)).toBe('');

      const autoAt = computeAutoCompleteAt(PRODUCTION_STATUS.SHIPPING, '2026-12-01T08:00:00.000Z');
      expect(autoAt).toBe('2026-12-08T08:00:00.000Z');
      expect(
        computeAutoCompleteAt(PRODUCTION_STATUS.COMPLETED, '2026-12-01T08:00:00.000Z')
      ).toBeNull();
    });
  });

  describe('Skenario 1 — Konfirmasi Pesanan Diterima User + Foto Opsional', () => {
    it('menegakkan auth/isolasi 401 & 404 pada upload delivery proof, mengizinkan pemilik saat SHIPPING -> COMPLETED, dan menyembunyikan bukti privat di Tracker publik', async () => {
      // Guest -> 401
      const guestUpload = await request(app)
        .post(`/api/orders/${shippingOrderUuid}/delivery-proof`)
        .attach('file', validPngBuffer, { filename: 'proof.png', contentType: 'image/png' });
      expect(guestUpload.status).toBe(401);

      // User B (bukan pemilik) -> 404 IDOR
      const otherUserUpload = await request(app)
        .post(`/api/orders/${shippingOrderUuid}/delivery-proof`)
        .set('Cookie', [userBCookie])
        .attach('file', validPngBuffer, { filename: 'proof.png', contentType: 'image/png' });
      expect(otherUserUpload.status).toBe(404);

      // Status bukan SHIPPING -> 409/400
      const wrongStatusUpload = await request(app)
        .post(`/api/orders/${inProductionOrderUuid}/delivery-proof`)
        .set('Cookie', [userACookie])
        .attach('file', validPngBuffer, { filename: 'proof.png', contentType: 'image/png' });
      expect(wrongStatusUpload.status).toBe(409);

      // Pemilik unggah saat SHIPPING -> 200 ke bucket privat qc-photos prefix delivery-proofs/
      const okUpload = await request(app)
        .post(`/api/orders/${shippingOrderUuid}/delivery-proof`)
        .set('Cookie', [userACookie])
        .attach('file', validPngBuffer, { filename: 'proof.png', contentType: 'image/png' });
      expect(okUpload.status).toBe(200);
      expect(okUpload.headers['cache-control']).toBe('no-store');
      expect(okUpload.body.data.transactionUuid).toBe(shippingOrderUuid);
      expect(okUpload.body.data.deliveryProofUrl).toContain(STORAGE_BUCKETS.QC_PHOTOS);
      expect(
        uploadedObjects.some(
          (obj) =>
            obj.bucket === STORAGE_BUCKETS.QC_PHOTOS &&
            obj.path.startsWith(`delivery-proofs/${shippingOrderUuid}/`)
        )
      ).toBe(true);

      // User B mencoba confirmOrderReceived -> 404
      const otherConfirm = await request(app)
        .post('/graphql')
        .set('Cookie', [userBCookie])
        .send({
          query: `
            mutation($uuid: String!) {
              confirmOrderReceived(uuid: $uuid) {
                transactionUuid
              }
            }
          `,
          variables: { uuid: shippingOrderUuid },
        });
      expect(otherConfirm.status).toBe(200);
      expect(otherConfirm.body.errors[0].extensions.httpStatus).toBe(404);

      // Pemilik konfirmasi pesanan diterima -> SHIPPING -> COMPLETED (USER)
      const okConfirm = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($uuid: String!, $input: ConfirmOrderReceivedInput) {
              confirmOrderReceived(uuid: $uuid, input: $input) {
                transactionUuid
                productionStatus
                receivedByRole
                receivedAt
                deliveryProofUrl
                deliveryNote
                canConfirmReceived
                autoCompleteAt
              }
            }
          `,
          variables: {
            uuid: shippingOrderUuid,
            input: { deliveryNote: 'Paket sampai lengkap dan jahitan rapi' },
          },
        });
      expect(okConfirm.status).toBe(200);
      expect(okConfirm.body.errors).toBeUndefined();
      const confirmed = okConfirm.body.data.confirmOrderReceived;
      expect(confirmed.productionStatus).toBe(PRODUCTION_STATUS.COMPLETED);
      expect(confirmed.receivedByRole).toBe(RECEIVED_BY_ROLE.USER);
      expect(confirmed.receivedAt).toBeTruthy();
      expect(confirmed.deliveryProofUrl).toContain(STORAGE_BUCKETS.QC_PHOTOS);
      expect(confirmed.deliveryNote).toBe('Paket sampai lengkap dan jahitan rapi');
      expect(confirmed.canConfirmReceived).toBe(false);
      expect(confirmed.autoCompleteAt).toBeNull();

      // Konfirmasi ulang saat COMPLETED ditolak
      const secondConfirm = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `mutation($uuid: String!) { confirmOrderReceived(uuid: $uuid) { transactionUuid } }`,
          variables: { uuid: shippingOrderUuid },
        });
      expect(secondConfirm.body.errors[0].extensions.httpStatus).toBe(409);

      // Public trackOrder TIDAK mengekspos deliveryProofUrl maupun field bukti privat user
      const trackerRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query($uuid: String!) {
              trackOrder(uuid: $uuid) {
                orderCode
                productionStatus
              }
            }
          `,
          variables: { uuid: shippingOrderUuid },
        });
      expect(trackerRes.status).toBe(200);
      expect(trackerRes.body.data.trackOrder.productionStatus).toBe(PRODUCTION_STATUS.COMPLETED);

      // Meng-query deliveryProofUrl pada TrackerOrder ditolak validasi GraphQL (400)
      const forbiddenTrackerField = await request(app)
        .post('/graphql')
        .send({
          query: `query($uuid: String!) { trackOrder(uuid: $uuid) { deliveryProofUrl } }`,
          variables: { uuid: shippingOrderUuid },
        });
      expect(forbiddenTrackerField.status).toBe(400);
    });
  });

  describe('Skenario 2 — Override Selesai Darurat (Admin)', () => {
    it('menolak transisi SHIPPING -> COMPLETED tanpa catatan audit minimal 10 karakter (400) dan mencatat receivedByRole ADMIN saat valid', async () => {
      const tooShortRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $input: AdminTransitionStatusInput!) {
              updateAdminOrderStatus(uuid: $uuid, input: $input) {
                productionStatus
              }
            }
          `,
          variables: {
            uuid: adminShippingOrderUuid,
            input: { toStatus: PRODUCTION_STATUS.COMPLETED, notes: 'pendek' },
          },
        });
      expect(tooShortRes.status).toBe(200);
      expect(tooShortRes.body.errors[0].extensions.httpStatus).toBe(400);

      const okOverrideRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $input: AdminTransitionStatusInput!) {
              updateAdminOrderStatus(uuid: $uuid, input: $input) {
                productionStatus
                receivedByRole
                receivedAt
              }
            }
          `,
          variables: {
            uuid: adminShippingOrderUuid,
            input: {
              toStatus: PRODUCTION_STATUS.COMPLETED,
              notes: 'Konfirmasi via WhatsApp pelanggan tanggal 7 Des',
            },
          },
        });
      expect(okOverrideRes.status).toBe(200);
      expect(okOverrideRes.body.errors).toBeUndefined();
      expect(okOverrideRes.body.data.updateAdminOrderStatus.productionStatus).toBe(
        PRODUCTION_STATUS.COMPLETED
      );
      expect(okOverrideRes.body.data.updateAdminOrderStatus.receivedByRole).toBe(
        RECEIVED_BY_ROLE.ADMIN
      );
      expect(okOverrideRes.body.data.updateAdminOrderStatus.receivedAt).toBeTruthy();
    });
  });

  describe('Skenario 3 — Auto-Complete Job 7 Hari', () => {
    it('menyelesaikan pesanan SHIPPING > 7 hari yang lunas (received_by_role = SYSTEM) dan membiarkan pesanan baru / belum lunas tetap SHIPPING', async () => {
      const capturedUpdates: Array<{ ids: number[]; notes: string }> = [];
      const mockPool = {
        connect: async () => ({
          query: async <T extends QueryResultRow = QueryResultRow>(
            sql: string,
            params: unknown[] = []
          ): Promise<{ rows: T[] }> => {
            const normalized = sql.replace(/\s+/g, ' ').trim();
            if (normalized.startsWith('SELECT pg_try_advisory_lock')) {
              return { rows: [{ locked: true }] as unknown as T[] };
            }
            if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
              return { rows: [] as T[] };
            }
            if (normalized.includes('FROM orders o WHERE o.production_status =')) {
              expect(params[0]).toBe(7);
              // Simulasikan hanya order #10 yang lolos syarat (>7 hari & remaining_balance = 0);
              // order #11 (<7 hari) dan #12 (belum lunas) tidak dikembalikan oleh filter SQL.
              return { rows: [{ id: 10, order_code: 'YNG-AUTO10' }] as unknown as T[] };
            }
            if (normalized.startsWith('UPDATE orders SET production_status =')) {
              expect(normalized).toContain(
                "received_by_role = COALESCE(received_by_role, 'SYSTEM')"
              );
              capturedUpdates.push({ ids: params[0] as number[], notes: 'update' });
              return { rows: [] as T[] };
            }
            if (normalized.startsWith('INSERT INTO order_status_history')) {
              capturedUpdates.push({
                ids: params[0] as number[],
                notes: String(params[1]),
              });
              return { rows: [] as T[] };
            }
            if (normalized.startsWith('SELECT pg_advisory_unlock')) {
              return { rows: [{ released: true }] as unknown as T[] };
            }
            return { rows: [] as T[] };
          },
          release: () => undefined,
        }),
      };

      const summary = await runAutoCompleteShippedOrders(7, mockPool);
      expect(summary.acquired).toBe(true);
      expect(summary.completedOrderCodes).toEqual(['YNG-AUTO10']);
      expect(capturedUpdates.some((item) => item.notes.includes('7 hari'))).toBe(true);
    });
  });

  describe('Skenario 4 & 5 — Verified Purchase Review, Anti-Duplikasi, Foto Publik, & Moderasi Admin', () => {
    it('menegakkan aturan verified purchase, anti-duplikasi 409, upload foto ulasan, masking nama publik, dan moderasi Admin', async () => {
      // Upload foto ulasan ditolak jika belum COMPLETED (409 Conflict)
      const uploadNotCompleted = await request(app)
        .post(`/api/orders/${inProductionOrderUuid}/reviews/photo`)
        .set('Cookie', [userACookie])
        .attach('file', validPngBuffer, { filename: 'rev.png', contentType: 'image/png' });
      expect(uploadNotCompleted.status).toBe(409);

      // Upload foto ulasan oleh non-pemilik -> 404
      const uploadOtherUser = await request(app)
        .post(`/api/orders/${completedOrderUuid}/reviews/photo`)
        .set('Cookie', [userBCookie])
        .attach('file', validPngBuffer, { filename: 'rev.png', contentType: 'image/png' });
      expect(uploadOtherUser.status).toBe(404);

      // Upload foto ulasan sah saat COMPLETED -> masuk bucket catalog prefix reviews/<uuid>/
      const uploadOk = await request(app)
        .post(`/api/orders/${completedOrderUuid}/reviews/photo`)
        .set('Cookie', [userACookie])
        .attach('file', validPngBuffer, { filename: 'rev.png', contentType: 'image/png' });
      expect(uploadOk.status).toBe(200);
      expect(uploadOk.body.data.storagePath).toMatch(new RegExp(`^reviews/${completedOrderUuid}/`));
      expect(uploadedObjects).toContainEqual({
        bucket: STORAGE_BUCKETS.CATALOG,
        path: uploadOk.body.data.storagePath,
      });

      // Ulasan ditolak jika order belum COMPLETED
      const reviewNotCompleted = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($input: CreateOrderReviewInput!) {
              createOrderReview(input: $input) { uuid }
            }
          `,
          variables: {
            input: {
              orderUuid: shippingOrderUuid,
              garmentModelId: MODEL_ID_BOXY,
              rating: 5,
              comment: 'Belum selesai kirim',
            },
          },
        });
      expect(reviewNotCompleted.body.errors[0].extensions.httpStatus).toBe(400);

      // Ulasan ditolak jika model tidak ada di order_items
      const reviewWrongModel = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($input: CreateOrderReviewInput!) {
              createOrderReview(input: $input) { uuid }
            }
          `,
          variables: {
            input: {
              orderUuid: completedOrderUuid,
              garmentModelId: MODEL_ID_OTHER,
              rating: 5,
              comment: 'Salah model',
            },
          },
        });
      expect(reviewWrongModel.body.errors[0].extensions.httpStatus).toBe(400);

      // Kirim ulasan sah (HTML disanitasi + foto ulasan terpasang)
      const createOk = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($input: CreateOrderReviewInput!) {
              createOrderReview(input: $input) {
                uuid
                garmentModelId
                rating
                comment
                photoUrl
                isHidden
              }
            }
          `,
          variables: {
            input: {
              orderUuid: completedOrderUuid,
              garmentModelId: MODEL_ID_BOXY,
              rating: 5,
              comment: '<b>Sablon tajam</b> & bahan tebal',
              photoStoragePath: uploadOk.body.data.storagePath,
            },
          },
        });
      expect(createOk.status).toBe(200);
      expect(createOk.body.errors).toBeUndefined();
      const reviewUuid = createOk.body.data.createOrderReview.uuid as string;
      expect(createOk.body.data.createOrderReview.rating).toBe(5);
      expect(createOk.body.data.createOrderReview.comment).toBe('Sablon tajam & bahan tebal');
      expect(createOk.body.data.createOrderReview.photoUrl).toContain(STORAGE_BUCKETS.CATALOG);

      // Anti-duplikasi: ulasan kedua pada (order, model) yang sama ditolak 409
      const duplicateReview = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($input: CreateOrderReviewInput!) {
              createOrderReview(input: $input) { uuid }
            }
          `,
          variables: {
            input: {
              orderUuid: completedOrderUuid,
              garmentModelId: MODEL_ID_BOXY,
              rating: 4,
              comment: 'Duplikat',
            },
          },
        });
      expect(duplicateReview.body.errors[0].extensions.httpStatus).toBe(409);

      // Query publik modelReviews menyamarkan nama menjadi "Fahd K." & tidak membocorkan email/WA
      const publicBeforeHide = await request(app)
        .post('/graphql')
        .send({
          query: `
            query($slug: String!) {
              modelReviews(modelSlug: $slug, page: 1, limit: 10) {
                averageRating
                reviewCount
                ratingCounts { rating count }
                items {
                  uuid
                  reviewerDisplayName
                  rating
                  comment
                  photoUrl
                  verifiedPurchase
                }
              }
            }
          `,
          variables: { slug: MODEL_SLUG_BOXY },
        });
      expect(publicBeforeHide.status).toBe(200);
      expect(publicBeforeHide.body.data.modelReviews.averageRating).toBe(5);
      expect(publicBeforeHide.body.data.modelReviews.reviewCount).toBe(1);
      expect(publicBeforeHide.body.data.modelReviews.items[0].reviewerDisplayName).toBe('Fahd K.');
      expect(publicBeforeHide.body.data.modelReviews.items[0].verifiedPurchase).toBe(true);

      // USER non-admin tidak boleh mengakses adminReviews / moderateAdminReview (403)
      const userAdminQuery = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({ query: '{ adminReviews { items { uuid } } }' });
      expect(userAdminQuery.body.errors[0].extensions.httpStatus).toBe(403);

      // ADMIN menyembunyikan ulasan dengan alasan
      const hideRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($reviewUuid: String!, $input: ModerateAdminReviewInput!) {
              moderateAdminReview(reviewUuid: $reviewUuid, input: $input) {
                uuid
                isHidden
                hiddenReason
              }
            }
          `,
          variables: {
            reviewUuid,
            input: { isHidden: true, reason: 'Foto tidak sesuai konteks' },
          },
        });
      expect(hideRes.status).toBe(200);
      expect(hideRes.body.data.moderateAdminReview.isHidden).toBe(true);
      expect(hideRes.body.data.moderateAdminReview.hiddenReason).toBe('Foto tidak sesuai konteks');

      // Setelah disembunyikan: agregat rating & reviewCount publik turun menjadi 0
      const publicAfterHide = await request(app)
        .post('/graphql')
        .send({
          query: `
            query($slug: String!) {
              modelReviews(modelSlug: $slug) {
                averageRating
                reviewCount
                items { uuid }
              }
            }
          `,
          variables: { slug: MODEL_SLUG_BOXY },
        });
      expect(publicAfterHide.body.data.modelReviews.averageRating).toBe(0);
      expect(publicAfterHide.body.data.modelReviews.reviewCount).toBe(0);
      expect(publicAfterHide.body.data.modelReviews.items).toHaveLength(0);

      // ADMIN menampilkan kembali ulasan
      const unhideRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($reviewUuid: String!, $input: ModerateAdminReviewInput!) {
              moderateAdminReview(reviewUuid: $reviewUuid, input: $input) {
                uuid
                isHidden
                hiddenReason
              }
            }
          `,
          variables: {
            reviewUuid,
            input: { isHidden: false, reason: null },
          },
        });
      expect(unhideRes.body.data.moderateAdminReview.isHidden).toBe(false);
      expect(unhideRes.body.data.moderateAdminReview.hiddenReason).toBeNull();
    });
  });
});
