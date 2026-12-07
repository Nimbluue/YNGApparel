import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  CANCEL_REQUEST_STATUS,
  CANCELLATION_ELIGIBILITY,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  ORDER_SOURCE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  USER_ROLE,
} from '@yng/shared';
import express, { type RequestHandler } from 'express';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler.js';
import type { AdminOrderListRow, AdminOrderRepository } from '../src/models/adminOrderModel.js';
import type { PaymentAccountRow } from '../src/models/masterModel.js';
import type {
  OrderPaymentRow,
  OrderRepository,
  OrderRow,
  OrderStatusHistoryRow,
  TrackerRepository,
} from '../src/models/orderModel.js';

let evaluateCancellationEligibility: typeof import('../src/models/orderModel.js').evaluateCancellationEligibility;
let createOrderModel: typeof import('../src/models/orderModel.js').createOrderModel;
let createAdminOrderModel: typeof import('../src/models/adminOrderModel.js').createAdminOrderModel;
let createOrderService: typeof import('../src/services/orderService.js').createOrderService;
let createTrackerService: typeof import('../src/services/trackerService.js').createTrackerService;
let createAdminOrderService: typeof import('../src/services/adminOrderService.js').createAdminOrderService;
let createOrderRouter: typeof import('../src/routes/orderRoutes.js').createOrderRouter;
let createTrackerRouter: typeof import('../src/routes/trackerRoutes.js').createTrackerRouter;
let createAdminRouter: typeof import('../src/routes/adminRoutes.js').createAdminRouter;
let AppError: typeof import('../src/middleware/errorHandler.js').AppError;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/yng_test';
  process.env.JWT_SECRET = 'test-secret-key-min-32-chars-long-abc';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

  const orderModelMod = await import('../src/models/orderModel.js');
  evaluateCancellationEligibility = orderModelMod.evaluateCancellationEligibility;
  createOrderModel = orderModelMod.createOrderModel;
  createAdminOrderModel = (await import('../src/models/adminOrderModel.js')).createAdminOrderModel;
  createOrderService = (await import('../src/services/orderService.js')).createOrderService;
  createTrackerService = (await import('../src/services/trackerService.js')).createTrackerService;
  createAdminOrderService = (await import('../src/services/adminOrderService.js'))
    .createAdminOrderService;
  createOrderRouter = (await import('../src/routes/orderRoutes.js')).createOrderRouter;
  createTrackerRouter = (await import('../src/routes/trackerRoutes.js')).createTrackerRouter;
  createAdminRouter = (await import('../src/routes/adminRoutes.js')).createAdminRouter;
  AppError = (await import('../src/middleware/errorHandler.js')).AppError;
});

async function callRoute(
  router: express.Router,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  urlPath: string,
  options: { body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ status: number; body: Record<string, unknown> }> {
  const app = express();
  app.use(express.json());
  app.use('/', router);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Server address invalid');
    }
    const res = await fetch(`http://127.0.0.1:${address.port}${urlPath}`, {
      method,
      headers: {
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const parsed = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body: parsed };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('Paket B — Pembatalan Pesanan 3 Fase (Pelanggan, Tamu Tracker & Peninjauan Admin)', () => {
  const userAUuid = crypto.randomUUID();
  const userBUuid = crypto.randomUUID();
  const orderUnpaidUuid = crypto.randomUUID();
  const orderPendingProofUuid = crypto.randomUUID();
  const orderVerifiedDpUuid = crypto.randomUUID();
  const orderInProductionUuid = crypto.randomUUID();
  const guestOrderUuid = crypto.randomUUID();

  let orders: OrderRow[] = [];
  let payments: OrderPaymentRow[] = [];
  let statusHistory: OrderStatusHistoryRow[] = [];
  let nextId = 500;

  function makeOrderRow(
    overrides: Partial<OrderRow> & { id: number; transaction_uuid: string; order_code: string }
  ): OrderRow {
    const now = '2026-11-30T08:00:00.000Z';
    return {
      user_id: 1,
      source: ORDER_SOURCE.WEBSITE,
      idempotency_key: null,
      customer_name: 'Raka Pratama',
      customer_whatsapp: '6281234567890',
      fulfillment_type: FULFILLMENT_TYPE.SHIP,
      province_name: 'Kepulauan Riau',
      city_name: 'Batam',
      district_name: 'Batam Kota',
      postal_code: '29444',
      full_address: 'Jl. Engku Putri No. 12',
      total_qty: 12,
      dp_min_qty_snapshot: 12,
      is_dp_eligible: true,
      payment_scheme: PAYMENT_SCHEME.DP,
      dp_percent_snapshot: 70,
      subtotal_amount: 1200000,
      discount_amount: 0,
      discount_note: null,
      shipping_cost: 0,
      grand_total: 1200000,
      dp_required_amount: 840000,
      remaining_balance: 1200000,
      refunded_amount: 0,
      production_status: PRODUCTION_STATUS.NEW_ORDER,
      design_status: DESIGN_STATUS.PENDING,
      design_review_notes: null,
      admin_notes: null,
      estimated_finish_date: null,
      shipping_courier: null,
      shipping_service: null,
      tracking_receipt_number: null,
      shipped_at: null,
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
      refund_status: 'NOT_REQUIRED',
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

  function resetState() {
    const now = '2026-11-30T08:00:00.000Z';
    nextId = 500;
    orders = [
      makeOrderRow({
        id: 1,
        transaction_uuid: orderUnpaidUuid,
        order_code: 'YNG-UNPD22',
        user_id: 1,
      }),
      makeOrderRow({
        id: 2,
        transaction_uuid: orderPendingProofUuid,
        order_code: 'YNG-PEND23',
        user_id: 1,
      }),
      makeOrderRow({
        id: 3,
        transaction_uuid: orderVerifiedDpUuid,
        order_code: 'YNG-VERF24',
        user_id: 1,
        remaining_balance: 360000,
      }),
      makeOrderRow({
        id: 4,
        transaction_uuid: orderInProductionUuid,
        order_code: 'YNG-PROD25',
        user_id: 1,
        production_status: PRODUCTION_STATUS.PRINT_QUEUE,
        design_status: DESIGN_STATUS.APPROVED,
        remaining_balance: 360000,
      }),
      makeOrderRow({
        id: 5,
        transaction_uuid: guestOrderUuid,
        order_code: 'YNG-GUST26',
        user_id: null,
        source: ORDER_SOURCE.WHATSAPP,
        customer_name: 'Sari Dewi',
        customer_whatsapp: '6289988774321',
      }),
    ];

    payments = [
      {
        id: 101,
        payment_uuid: crypto.randomUUID(),
        order_id: 1,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: null,
        payment_account_id: null,
        amount: 840000,
        proof_image_path: null,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: null,
        verified_at: null,
        created_at: now,
      },
      {
        id: 102,
        payment_uuid: crypto.randomUUID(),
        order_id: 2,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: PAYMENT_METHOD.QRIS,
        payment_account_id: 1,
        amount: 840000,
        proof_image_path: `${orderPendingProofUuid}/dp-proof.png`,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: null,
        created_at: now,
      },
      {
        id: 103,
        payment_uuid: crypto.randomUUID(),
        order_id: 3,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 840000,
        proof_image_path: `${orderVerifiedDpUuid}/dp-verified.png`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: now,
        created_at: now,
      },
      {
        id: 104,
        payment_uuid: crypto.randomUUID(),
        order_id: 4,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 840000,
        proof_image_path: `${orderInProductionUuid}/dp-prod.png`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: now,
        created_at: now,
      },
      {
        id: 105,
        payment_uuid: crypto.randomUUID(),
        order_id: 5,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: null,
        payment_account_id: null,
        amount: 840000,
        proof_image_path: null,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: null,
        verified_at: null,
        created_at: now,
      },
    ];

    statusHistory = orders.map((o, idx) => ({
      id: idx + 1,
      order_id: o.id,
      from_status: null,
      to_status: PRODUCTION_STATUS.NEW_ORDER,
      notes: 'Order dibuat',
      created_at: now,
    }));
  }

  beforeEach(() => {
    resetState();
  });

  function toAdminListRow(order: OrderRow): AdminOrderListRow {
    const orderPays = payments.filter((p) => p.order_id === order.id);
    const initPay = orderPays[0] ?? null;
    return {
      id: order.id,
      transaction_uuid: order.transaction_uuid,
      order_code: order.order_code,
      source: order.source,
      customer_name: order.customer_name,
      customer_whatsapp: order.customer_whatsapp,
      fulfillment_type: order.fulfillment_type,
      province_name: order.province_name,
      city_name: order.city_name,
      district_name: order.district_name,
      postal_code: order.postal_code,
      full_address: order.full_address,
      total_qty: order.total_qty,
      payment_scheme: order.payment_scheme,
      dp_percent_snapshot: order.dp_percent_snapshot,
      grand_total: order.grand_total,
      remaining_balance: order.remaining_balance,
      production_status: order.production_status,
      design_status: order.design_status,
      initial_payment_status: initPay?.status ?? null,
      initial_payment_has_proof: Boolean(initPay?.proof_image_path),
      has_pending_proof: orderPays.some(
        (p) => p.status === PAYMENT_STATUS.PENDING && p.proof_image_path !== null
      ),
      verified_paid_amount: orderPays
        .filter((p) => p.status === PAYMENT_STATUS.VERIFIED)
        .reduce((sum, p) => sum + p.amount, 0),
      has_custom_color: false,
      qc_photo_count: 0,
      shipping_courier: order.shipping_courier,
      tracking_receipt_number: order.tracking_receipt_number,
      payment_due_at: order.payment_due_at,
      estimated_finish_date: order.estimated_finish_date,
      cancel_request_status: order.cancel_request_status,
      cancel_request_reason: order.cancel_request_reason,
      cancel_request_refund_info: order.cancel_request_refund_info,
      cancel_requested_at: order.cancel_requested_at,
      cancel_request_resolved_at: order.cancel_request_resolved_at,
      cancel_request_admin_note: order.cancel_request_admin_note,
      created_at: order.created_at,
    };
  }

  function createFakeDbRepos(): {
    orderRepo: OrderRepository & TrackerRepository;
    adminOrderRepo: AdminOrderRepository;
  } {
    const fakeClient = {
      async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
        const normalized = sql.replace(/\s+/g, ' ').trim();

        if (normalized.includes('FROM orders WHERE transaction_uuid = $1 AND user_id = $2')) {
          const txUuid = String(params[0]);
          const uid = Number(params[1]);
          const found = orders.find((o) => o.transaction_uuid === txUuid && o.user_id === uid);
          return { rows: (found ? [found] : []) as T[] };
        }

        if (normalized.includes('FROM orders WHERE transaction_uuid = $1 FOR UPDATE')) {
          const txUuid = String(params[0]);
          const found = orders.find((o) => o.transaction_uuid === txUuid);
          return { rows: (found ? [found] : []) as T[] };
        }

        if (normalized.includes('FROM payments WHERE order_id = $1 ORDER BY id ASC FOR UPDATE')) {
          const orderId = Number(params[0]);
          return { rows: payments.filter((p) => p.order_id === orderId) as T[] };
        }

        if (
          normalized.includes(
            'SELECT COALESCE(SUM(amount), 0)::numeric AS total_verified FROM payments'
          )
        ) {
          const orderId = Number(params[0]);
          const sum = payments
            .filter((p) => p.order_id === orderId && p.status === PAYMENT_STATUS.VERIFIED)
            .reduce((acc, p) => acc + p.amount, 0);
          return { rows: [{ total_verified: sum }] as T[] };
        }

        if (
          normalized.startsWith('UPDATE orders SET production_status = $1, cancelled_reason = $2')
        ) {
          const orderId = Number(params[params.length - 1]);
          const order = orders.find((o) => o.id === orderId)!;
          order.production_status = params[0] as OrderRow['production_status'];
          order.cancelled_reason = String(params[1]);
          order.cancelled_at = new Date().toISOString();
          order.refunded_amount = Number(params[2]);
          if (params.length === 5) {
            order.cancel_request_status = params[3] as OrderRow['cancel_request_status'];
            order.cancel_request_resolved_at = new Date().toISOString();
          } else if (params.length === 4 && normalized.includes('cancel_request_status = $3')) {
            order.cancel_request_status = params[2] as OrderRow['cancel_request_status'];
            order.refunded_amount = 0;
            order.cancel_request_reason = null;
            order.cancel_request_refund_info = null;
            order.cancel_requested_at = null;
            order.cancel_request_resolved_at = null;
            order.cancel_request_admin_note = null;
            order.refund_required = false;
            order.refund_amount = 0;
            order.refund_status = 'NOT_REQUIRED';
            order.refund_bank_name = null;
            order.refund_account_number = null;
            order.refund_account_holder = null;
            order.refund_proof_storage_path = null;
            order.refund_reference = null;
            order.refunded_by = null;
            order.refunded_at = null;
          }
          order.updated_at = new Date().toISOString();
          return { rows: [] as T[] };
        }

        if (
          normalized.startsWith(
            'UPDATE orders SET cancel_request_status = $1, cancel_request_reason = $2'
          )
        ) {
          const orderId = Number(params[3]);
          const order = orders.find((o) => o.id === orderId)!;
          order.cancel_request_status = params[0] as OrderRow['cancel_request_status'];
          order.cancel_request_reason = String(params[1]);
          order.cancel_request_refund_info = (params[2] as string | null) ?? null;
          order.cancel_requested_at = new Date().toISOString();
          order.cancel_request_resolved_at = null;
          order.cancel_request_admin_note = null;
          order.refund_required = Boolean(params[4]);
          order.refund_amount = Number(params[5] ?? 0);
          order.refund_status = (params[6] as OrderRow['refund_status']) ?? 'NOT_REQUIRED';
          order.refund_bank_name = (params[7] as string | null) ?? null;
          order.refund_account_number = (params[8] as string | null) ?? null;
          order.refund_account_holder = (params[9] as string | null) ?? null;
          order.refund_proof_storage_path = null;
          order.refund_reference = null;
          order.refunded_by = null;
          order.refunded_at = null;
          order.updated_at = new Date().toISOString();
          return { rows: [] as T[] };
        }

        if (
          normalized.startsWith(
            'UPDATE orders SET cancel_request_status = $1, cancel_request_admin_note = $2'
          )
        ) {
          const orderId = Number(params[2]);
          const order = orders.find((o) => o.id === orderId)!;
          order.cancel_request_status = params[0] as OrderRow['cancel_request_status'];
          order.cancel_request_admin_note = String(params[1]);
          order.cancel_request_resolved_at = new Date().toISOString();
          order.updated_at = new Date().toISOString();
          return { rows: [] as T[] };
        }

        if (normalized.startsWith('INSERT INTO order_status_history')) {
          statusHistory.push({
            id: nextId++,
            order_id: Number(params[0]),
            from_status: (params[1] as string | null) ?? null,
            to_status: String(params[2]),
            notes: (params[3] as string | null) ?? null,
            created_at: new Date().toISOString(),
          });
          return { rows: [] as T[] };
        }

        throw new Error(`Unhandled SQL in test fakeClient: ${normalized}`);
      },
    };

    const runInTransaction = async <T>(cb: (client: never) => Promise<T>): Promise<T> =>
      cb(fakeClient as never);

    const dbQuery = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (normalized.includes('FROM orders WHERE UPPER(order_code) = $1')) {
        const code = String(params[0]).toUpperCase();
        const found = orders.find((o) => o.order_code.toUpperCase() === code);
        return { rows: (found ? [{ transaction_uuid: found.transaction_uuid }] : []) as T[] };
      }
      if (normalized.includes('FROM orders WHERE transaction_uuid = $1 AND user_id = $2')) {
        const found = orders.find(
          (o) => o.transaction_uuid === String(params[0]) && o.user_id === Number(params[1])
        );
        return { rows: (found ? [found] : []) as T[] };
      }
      if (normalized.includes('FROM orders WHERE transaction_uuid = $1 LIMIT 1')) {
        const found = orders.find((o) => o.transaction_uuid === String(params[0]));
        return { rows: (found ? [found] : []) as T[] };
      }
      if (normalized.includes('FROM order_items WHERE order_id = $1')) return { rows: [] as T[] };
      if (normalized.includes('FROM payments WHERE order_id = $1')) {
        return { rows: payments.filter((p) => p.order_id === Number(params[0])) as T[] };
      }
      if (normalized.includes('FROM order_qc_photos WHERE order_id = $1'))
        return { rows: [] as T[] };
      if (normalized.includes('FROM order_status_history WHERE order_id = $1')) {
        return { rows: statusHistory.filter((h) => h.order_id === Number(params[0])) as T[] };
      }
      if (normalized.includes("WHERE setting_key = 'signed_url_expiry_seconds'")) {
        return { rows: [{ setting_value: '3600' }] as T[] };
      }
      if (normalized.startsWith('SELECT COUNT(*)::int AS total FROM orders o')) {
        let filtered = [...orders];
        if (normalized.includes('o.cancel_request_status = $1')) {
          filtered = filtered.filter((o) => o.cancel_request_status === params[0]);
        }
        return { rows: [{ total: filtered.length }] as T[] };
      }
      if (normalized.includes('AS has_pending_proof') && normalized.includes('FROM orders o')) {
        let filtered = [...orders];
        if (normalized.includes('o.cancel_request_status = $1')) {
          filtered = filtered.filter((o) => o.cancel_request_status === params[0]);
        }
        return { rows: filtered.map(toAdminListRow) as T[] };
      }
      throw new Error(`Unhandled SQL in test dbQuery: ${normalized}`);
    };

    const orderRepo = createOrderModel({
      query: dbQuery as never,
      withTransaction: runInTransaction,
    });

    const adminOrderRepo = createAdminOrderModel({
      query: dbQuery as never,
      withTransaction: runInTransaction,
      findOrderDetailByUuid: (txUuid) => orderRepo.findOrderDetailByUuid(txUuid),
      getSignedUrlExpirySeconds: () => orderRepo.getSignedUrlExpirySeconds(),
    });

    return { orderRepo, adminOrderRepo };
  }

  function buildRouters(activeUserId: number, activeRole: 'USER' | 'ADMIN' = USER_ROLE.USER) {
    const { orderRepo, adminOrderRepo } = createFakeDbRepos();
    const catalogRepo = {
      async loadPricingReferenceData(): Promise<never> {
        throw new Error('Not used');
      },
      async listActivePaymentAccounts(): Promise<PaymentAccountRow[]> {
        return [];
      },
    };
    const storage = {
      upload: async () => ({ id: '1', path: 'x', fullPath: 'x' }),
      download: async () => Buffer.alloc(0),
      move: async () => ({ message: 'ok' }),
      remove: async () => [],
      getSignedUrl: async (_b: string, p: string | null) =>
        p ? `https://signed.example/${p}` : null,
    };

    const orderService = createOrderService({
      orderRepo,
      catalogRepo,
      storage,
      getPublicCatalogUrl: () => null,
    });

    const trackerService = createTrackerService({
      trackerRepo: orderRepo,
      catalogRepo,
      orderService,
      getSignedUrl: storage.getSignedUrl,
      getPublicCatalogUrl: () => null,
    });

    const adminOrderService = createAdminOrderService({
      adminOrderRepo,
      catalogRepo,
      storage,
    });

    const authMiddleware: RequestHandler = (req, _res, next) => {
      req.user = {
        id: activeUserId,
        userUuid: activeUserId === 1 ? userAUuid : userBUuid,
        fullName: activeRole === USER_ROLE.ADMIN ? 'Admin YNG' : 'User Test',
        email: activeRole === USER_ROLE.ADMIN ? 'admin@yng.test' : 'user@yng.test',
        whatsapp: '6281234567890',
        role: activeRole,
        tokenVersion: 1,
      };
      next();
    };

    const noopLimiter: RequestHandler = (_req, _res, next) => next();

    return {
      orderRouter: createOrderRouter({
        orderService,
        requireAuthMiddleware: authMiddleware,
        uploadLimiterMiddleware: noopLimiter,
      }),
      trackerRouter: createTrackerRouter({
        trackerService,
        trackerLimiterMiddleware: noopLimiter,
        uploadLimiterMiddleware: noopLimiter,
      }),
      adminRouter: createAdminRouter({
        requireAuthMiddleware: authMiddleware,
        adminOrderService,
        imageUploadLimiter: noopLimiter,
      }),
    };
  }

  it('migrasi 005_order_cancel_requests.sql idempoten, punya CHECK constraint & partial index PENDING', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'db',
      'migrations',
      '005_order_cancel_requests.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS cancel_request_status');
    expect(sql).toContain(
      "CHECK (cancel_request_status IN ('NONE', 'PENDING', 'APPROVED', 'REJECTED'))"
    );
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_orders_cancel_request_pending');
    expect(sql).toContain("WHERE cancel_request_status = 'PENDING'");
  });

  it('evaluateCancellationEligibility mengevaluasi 3 fase dengan benar (INSTANT vs REQUEST vs LOCKED)', () => {
    expect(
      evaluateCancellationEligibility({
        productionStatus: PRODUCTION_STATUS.NEW_ORDER,
        payments: [{ status: PAYMENT_STATUS.PENDING, proof_image_path: null, amount: 500000 }],
      }).eligibility
    ).toBe(CANCELLATION_ELIGIBILITY.INSTANT);

    expect(
      evaluateCancellationEligibility({
        productionStatus: PRODUCTION_STATUS.NEW_ORDER,
        payments: [{ status: PAYMENT_STATUS.REJECTED, proof_image_path: 'p.png', amount: 500000 }],
      }).eligibility
    ).toBe(CANCELLATION_ELIGIBILITY.INSTANT);

    expect(
      evaluateCancellationEligibility({
        productionStatus: PRODUCTION_STATUS.NEW_ORDER,
        payments: [{ status: PAYMENT_STATUS.PENDING, proof_image_path: 'p.png', amount: 500000 }],
      }).eligibility
    ).toBe(CANCELLATION_ELIGIBILITY.REQUEST);

    expect(
      evaluateCancellationEligibility({
        productionStatus: PRODUCTION_STATUS.NEW_ORDER,
        payments: [{ status: PAYMENT_STATUS.VERIFIED, proof_image_path: 'p.png', amount: 500000 }],
      }).eligibility
    ).toBe(CANCELLATION_ELIGIBILITY.REQUEST);

    expect(
      evaluateCancellationEligibility({
        productionStatus: PRODUCTION_STATUS.PRINT_QUEUE,
        payments: [],
      }).eligibility
    ).toBe(CANCELLATION_ELIGIBILITY.LOCKED);
  });

  it('Fase 1 (User Login): POST /api/orders/:uuid/cancel langsung membatalkan order belum bayar & mencatat audit log', async () => {
    const { orderRouter } = buildRouters(1, USER_ROLE.USER);
    const res = await callRoute(orderRouter, 'POST', `/${orderUnpaidUuid}/cancel`, {
      body: { reason: 'Salah pilih ukuran kaos' },
    });

    expect(res.status).toBe(200);
    const data = res.body.data as {
      action: string;
      order: { productionStatus: string; cancelledReason: string };
    };
    expect(data.action).toBe('INSTANT_CANCELLED');
    expect(data.order.productionStatus).toBe(PRODUCTION_STATUS.CANCELLED);
    expect(data.order.cancelledReason).toBe('Salah pilih ukuran kaos');

    const latestHistory = statusHistory.filter((h) => h.order_id === 1).pop();
    expect(latestHistory?.to_status).toBe(PRODUCTION_STATUS.CANCELLED);
    expect(latestHistory?.notes).toContain(
      'Dibatalkan sendiri oleh pelanggan: Salah pilih ukuran kaos'
    );
  });

  it('Fase 1 (Tamu Tracker): bisa batal instan via Magic Link UUID maupun orderCode + 4 digit WA (dan tolak jika digit salah)', async () => {
    const { trackerRouter } = buildRouters(1, USER_ROLE.USER);

    const wrongWa = await callRoute(trackerRouter, 'POST', '/YNG-GUST26/cancel', {
      body: { reason: 'Berubah pikiran', whatsappLast4: '0000' },
    });
    expect(wrongWa.status).toBe(404);

    const okByCode = await callRoute(trackerRouter, 'POST', '/YNG-GUST26/cancel', {
      body: { reason: 'Ingin ubah jumlah pesanan', whatsappLast4: '4321' },
    });
    expect(okByCode.status).toBe(200);
    const data = okByCode.body.data as { action: string; order: { productionStatus: string } };
    expect(data.action).toBe('INSTANT_CANCELLED');
    expect(data.order.productionStatus).toBe(PRODUCTION_STATUS.CANCELLED);

    // Uji via Magic Link UUID untuk order belum bayar lain
    const okByUuid = await callRoute(trackerRouter, 'POST', `/${orderUnpaidUuid}/cancel`, {
      body: { reason: 'Berubah pikiran sebelum transfer' },
    });
    expect(okByUuid.status).toBe(200);
    expect((okByUuid.body.data as { action: string }).action).toBe('INSTANT_CANCELLED');
  });

  it('Fase 2 (Request): mengajukan pembatalan saat ada bukti PENDING atau DP VERIFIED (wajib refundInfo saat verified > 0, cegah duplikat)', async () => {
    const { orderRouter } = buildRouters(1, USER_ROLE.USER);

    // 1. Bukti masih PENDING -> refundInfo opsional, langsung masuk PENDING
    const pendingRes = await callRoute(orderRouter, 'POST', `/${orderPendingProofUuid}/cancel`, {
      body: { reason: 'Ingin revisi desain & jumlah pcs' },
    });
    expect(pendingRes.status).toBe(200);
    const pendingData = pendingRes.body.data as {
      action: string;
      order: { productionStatus: string; cancelRequest: { status: string; reason: string } };
    };
    expect(pendingData.action).toBe('REQUEST_SUBMITTED');
    expect(pendingData.order.productionStatus).toBe(PRODUCTION_STATUS.NEW_ORDER);
    expect(pendingData.order.cancelRequest.status).toBe(CANCEL_REQUEST_STATUS.PENDING);
    expect(pendingData.order.cancelRequest.reason).toBe('Ingin revisi desain & jumlah pcs');

    // Pengajuan ganda ditolak 409
    const duplicateRes = await callRoute(orderRouter, 'POST', `/${orderPendingProofUuid}/cancel`, {
      body: { reason: 'Ajukan ulang lagi' },
    });
    expect(duplicateRes.status).toBe(409);

    // 2. DP sudah VERIFIED -> wajib isi data rekening refund terstruktur
    const missingRefundRes = await callRoute(
      orderRouter,
      'POST',
      `/${orderVerifiedDpUuid}/cancel`,
      {
        body: { reason: 'Acara batal diselenggarakan' },
      }
    );
    expect(missingRefundRes.status).toBe(400);

    const verifiedRes = await callRoute(orderRouter, 'POST', `/${orderVerifiedDpUuid}/cancel`, {
      body: {
        reason: 'Acara batal diselenggarakan',
        refundBankName: 'BCA',
        refundAccountNumber: '1234567890',
        refundAccountHolder: 'Raka Pratama',
      },
    });
    expect(verifiedRes.status).toBe(200);
    const verifiedData = verifiedRes.body.data as {
      action: string;
      order: {
        cancelRequest: {
          status: string;
          refundRequired: boolean;
          refundStatus: string;
          refundAmount: number;
          refundBankName: string | null;
          refundAccountNumber: string | null;
          refundAccountHolder: string | null;
        };
      };
    };
    expect(verifiedData.action).toBe('REQUEST_SUBMITTED');
    expect(verifiedData.order.cancelRequest.status).toBe(CANCEL_REQUEST_STATUS.PENDING);
    expect(verifiedData.order.cancelRequest.refundRequired).toBe(true);
    expect(verifiedData.order.cancelRequest.refundStatus).toBe('PENDING_TRANSFER');
    expect(verifiedData.order.cancelRequest.refundAmount).toBe(840000);
    expect(verifiedData.order.cancelRequest.refundBankName).toBe('BCA');
    expect(verifiedData.order.cancelRequest.refundAccountNumber).toBe('1234567890');
    expect(verifiedData.order.cancelRequest.refundAccountHolder).toBe('Raka Pratama');
  });

  it('Fase 3 (Locked): mengembalikan 409 Conflict saat order sudah masuk tahap produksi (User Login & Tracker)', async () => {
    const { orderRouter, trackerRouter } = buildRouters(1, USER_ROLE.USER);

    const userRes = await callRoute(orderRouter, 'POST', `/${orderInProductionUuid}/cancel`, {
      body: { reason: 'Ingin batalkan pesanan yang sedang dicetak' },
    });
    expect(userRes.status).toBe(409);

    const trackerRes = await callRoute(trackerRouter, 'POST', `/${orderInProductionUuid}/cancel`, {
      body: { reason: 'Ingin batalkan lewat tracker' },
    });
    expect(trackerRes.status).toBe(409);
  });

  it('Proteksi kepemilikan: User B tidak dapat membatalkan order milik User A (404)', async () => {
    const { orderRouter } = buildRouters(2, USER_ROLE.USER);
    const res = await callRoute(orderRouter, 'POST', `/${orderUnpaidUuid}/cancel`, {
      body: { reason: 'Percobaan akses order user lain' },
    });
    expect(res.status).toBe(404);
  });

  it('Admin menyetujui pengajuan batal via /cancel -> otomatis APPROVED & resolvedAt terisi, serta filter ?cancelRequest=PENDING bekerja', async () => {
    const { orderRouter } = buildRouters(1, USER_ROLE.USER);
    await callRoute(orderRouter, 'POST', `/${orderVerifiedDpUuid}/cancel`, {
      body: {
        reason: 'Event diundur tahun depan',
        refundBankName: 'Mandiri',
        refundAccountNumber: '9988776655',
        refundAccountHolder: 'Raka',
      },
    });
    await callRoute(orderRouter, 'POST', `/${orderPendingProofUuid}/cancel`, {
      body: { reason: 'Pembayaran awal belum diverifikasi dan batal pesan' },
    });

    const { adminRouter } = buildRouters(99, USER_ROLE.ADMIN);

    // Filter daftar admin ?cancelRequest=PENDING
    const listRes = await callRoute(adminRouter, 'GET', '/orders?cancelRequest=PENDING');
    expect(listRes.status).toBe(200);
    const listItems = listRes.body.data as Array<{
      orderCode: string;
      cancelRequestStatus: string;
    }>;
    expect(listItems).toHaveLength(2);
    expect(listItems.some((item) => item.orderCode === 'YNG-VERF24')).toBe(true);
    expect(
      listItems.every((item) => item.cancelRequestStatus === CANCEL_REQUEST_STATUS.PENDING)
    ).toBe(true);

    // Guard baru: order wajib refund PENDING_TRANSFER ditolak 409 jika lewat /cancel generik
    const guardedRes = await callRoute(
      adminRouter,
      'POST',
      `/orders/${orderVerifiedDpUuid}/cancel`,
      {
        body: {
          reason: 'Disetujui sesuai pengajuan pelanggan: Event diundur',
          refundedAmount: 840000,
        },
      }
    );
    expect(guardedRes.status).toBe(409);

    // Admin menyetujui pengajuan batal tanpa refund terverifikasi via endpoint /cancel eksisting
    const cancelRes = await callRoute(
      adminRouter,
      'POST',
      `/orders/${orderPendingProofUuid}/cancel`,
      {
        body: {
          reason: 'Disetujui sesuai pengajuan pelanggan tanpa pembayaran terverifikasi',
          refundedAmount: 0,
        },
      }
    );
    expect(cancelRes.status).toBe(200);
    const detail = cancelRes.body.data as {
      productionStatus: string;
      refundedAmount: number;
      cancelRequest: { status: string; resolvedAt: string | null };
    };
    expect(detail.productionStatus).toBe(PRODUCTION_STATUS.CANCELLED);
    expect(detail.refundedAmount).toBe(0);
    expect(detail.cancelRequest.status).toBe(CANCEL_REQUEST_STATUS.APPROVED);
    expect(detail.cancelRequest.resolvedAt).not.toBeNull();
  });

  it('Admin menolak pengajuan batal via /cancel-request/reject -> status REJECTED, adminNote tersimpan & audit log tercatat', async () => {
    const { orderRouter } = buildRouters(1, USER_ROLE.USER);
    await callRoute(orderRouter, 'POST', `/${orderPendingProofUuid}/cancel`, {
      body: { reason: 'Mau ganti ukuran sablon' },
    });

    const { adminRouter } = buildRouters(99, USER_ROLE.ADMIN);

    const shortNoteRes = await callRoute(
      adminRouter,
      'POST',
      `/orders/${orderPendingProofUuid}/cancel-request/reject`,
      { body: { adminNote: 'No' } }
    );
    expect(shortNoteRes.status).toBe(400);

    const rejectRes = await callRoute(
      adminRouter,
      'POST',
      `/orders/${orderPendingProofUuid}/cancel-request/reject`,
      { body: { adminNote: 'Kain sudah dipotong dan masuk antrean sablon hari ini' } }
    );
    expect(rejectRes.status).toBe(200);
    const detail = rejectRes.body.data as {
      productionStatus: string;
      cancelRequest: { status: string; adminNote: string | null; resolvedAt: string | null };
    };
    expect(detail.productionStatus).toBe(PRODUCTION_STATUS.NEW_ORDER);
    expect(detail.cancelRequest.status).toBe(CANCEL_REQUEST_STATUS.REJECTED);
    expect(detail.cancelRequest.adminNote).toBe(
      'Kain sudah dipotong dan masuk antrean sablon hari ini'
    );
    expect(detail.cancelRequest.resolvedAt).not.toBeNull();

    // Menolak lagi saat tidak PENDING -> 409
    const secondReject = await callRoute(
      adminRouter,
      'POST',
      `/orders/${orderPendingProofUuid}/cancel-request/reject`,
      { body: { adminNote: 'Menolak ulang' } }
    );
    expect(secondReject.status).toBe(409);
  });

  it('AppError tetap tersedia untuk repository nyata', () => {
    expect(new AppError('test', 400).status).toBe(400);
  });
});
