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
  PRINT_POSITION,
  SHIPPING_METHOD,
  REFUND_STATUS,
  USER_ROLE,
  addWorkdays,
  buildOrderEstimatedLeadTime,
  estimateProductionLeadTime,
} from '@yng/shared';
import type { QueryResultRow } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  OrderDetailRecord,
  OrderItemPrintRow,
  OrderItemRow,
  OrderPaymentRow,
  OrderRow,
  OrderStatusHistoryRow,
} from '../src/models/orderModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { createApp } = await import('../src/app.js');
const { STORAGE_BUCKETS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { createOrderModel } = await import('../src/models/orderModel.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { cancelExpiredUnpaidOrders } = await import('../src/services/schedulerService.js');
const { createTrackerService } = await import('../src/services/trackerService.js');

const USER_A_UUID = '11111111-1111-4111-8111-111111111111';
const USER_B_UUID = '22222222-2222-4222-8222-222222222222';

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

describe('Batch 4 — Revisi Desain Mandiri, Auto-Cancel 24 Jam, Lead Time, & Tracker', () => {
  const unpaidUuid = 'aaaa1111-1111-4111-8111-111111111401';
  const pendingProofUuid = 'bbbb2222-2222-4222-8222-222222222402';
  const revisionNeededUuid = 'cccc3333-3333-4333-8333-333333333403';
  const inProductionUuid = 'dddd4444-4444-4444-8444-444444444404';

  let app: ReturnType<typeof createApp>;
  let orders: OrderRow[];
  let orderItems: OrderItemRow[];
  let orderItemPrints: OrderItemPrintRow[];
  let payments: OrderPaymentRow[];
  let statusHistory: OrderStatusHistoryRow[];
  let movedObjects: Array<{ bucket: string; from: string; to: string }>;
  let removedObjects: Array<{ bucket: string; path: string }>;
  let telegramDesignAlerts: Array<{
    orderCode: string;
    itemLabel: string;
    customerNote: string | null;
  }>;
  let nextSeq = 900;

  function makeOrderRow(overrides: Partial<OrderRow> = {}): OrderRow {
    const now = '2026-12-07T08:00:00.000Z';
    const due = '2026-12-08T08:00:00.000Z';
    return {
      id: 1,
      transaction_uuid: unpaidUuid,
      order_code: 'YNG-B40001',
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
      total_qty: 20,
      total_weight_gram: 5000,
      dp_min_qty_snapshot: 6,
      is_dp_eligible: true,
      payment_scheme: PAYMENT_SCHEME.FULL,
      dp_percent_snapshot: 50,
      subtotal_amount: 2_000_000,
      discount_amount: 0,
      discount_note: null,
      shipping_cost: 25_000,
      grand_total: 2_025_000,
      dp_required_amount: 2_025_000,
      remaining_balance: 2_025_000,
      refunded_amount: 0,
      production_status: PRODUCTION_STATUS.NEW_ORDER,
      design_status: DESIGN_STATUS.PENDING,
      design_review_notes: null,
      admin_notes: null,
      estimated_finish_date: null,
      shipping_courier: 'JNE',
      shipping_service: 'REG',
      shipping_etd: '2-3 hari',
      tracking_receipt_number: null,
      shipped_at: null,
      received_at: null,
      received_by_role: null,
      delivery_proof_storage_path: null,
      delivery_note: null,
      payment_due_at: due,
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

  function buildOrderDetail(order: OrderRow): OrderDetailRecord {
    const items = orderItems.filter((item) => item.order_id === order.id);
    const itemIdSet = new Set(items.map((item) => item.id));
    return {
      order,
      items,
      itemSizes: [],
      itemPrints: orderItemPrints.filter((p) => itemIdSet.has(p.order_item_id)),
      payments: payments.filter((p) => p.order_id === order.id),
      qcPhotos: [],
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

    if (normalized.includes('FROM order_items WHERE order_id = $1 ORDER BY id ASC')) {
      const orderId = Number(params[0]);
      return {
        rows: orderItems
          .filter((item) => item.order_id === orderId)
          .sort((a, b) => a.id - b.id) as T[],
      };
    }

    if (normalized.includes('FROM order_item_prints WHERE order_item_id = $1 ORDER BY id ASC')) {
      const itemId = Number(params[0]);
      return {
        rows: orderItemPrints
          .filter((print) => print.order_item_id === itemId)
          .sort((a, b) => a.id - b.id) as T[],
      };
    }

    if (
      normalized.startsWith(
        'UPDATE order_item_prints SET raw_design_file_path = $1, design_file_name = $2 WHERE id = $3'
      )
    ) {
      const target = orderItemPrints.find((p) => p.id === Number(params[2]))!;
      target.raw_design_file_path = String(params[0]);
      target.design_file_name = (params[1] as string | null) ?? null;
      return { rows: [] as T[] };
    }

    if (normalized.startsWith('UPDATE orders SET design_status = $1 WHERE id = $2')) {
      const target = orders.find((o) => o.id === Number(params[1]))!;
      target.design_status = params[0] as OrderRow['design_status'];
      target.updated_at = new Date().toISOString();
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

    throw new Error(`Unexpected SQL in workflow-polish-batch4 test: ${normalized}`);
  };

  const fakeWithTransaction = async <T>(
    callback: (client: { query: typeof fakeSqlQuery }) => Promise<T>
  ): Promise<T> => callback({ query: fakeSqlQuery });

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
    async findOrderDetailByOrderCode(orderCode: string) {
      const found = orders.find((o) => o.order_code === orderCode);
      return found ? buildOrderDetail(found) : null;
    },
    async getSignedUrlExpirySeconds() {
      return 3600;
    },
  };

  beforeAll(async () => {
    const mockStorage = {
      upload: async (bucket: string, storagePath: string) => ({
        id: storagePath,
        path: storagePath,
        fullPath: `${bucket}/${storagePath}`,
      }),
      download: async () => Buffer.alloc(0),
      move: async (bucket: string, from: string, to: string) => {
        movedObjects.push({ bucket, from, to });
        return { message: 'moved' };
      },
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

    const mockCatalogRepo = {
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

    const orderService = createOrderService({
      orderRepo: orderRepo as never,
      catalogRepo: mockCatalogRepo as never,
      storage: mockStorage,
      getPublicCatalogUrl: (p) =>
        p ? `https://cdn.example.local/${STORAGE_BUCKETS.CATALOG}/${p}` : null,
      telegram: {
        notifyNewOrder: async () => ({ sent: false, skipped: true }),
        notifyPaymentProofUploaded: async () => ({ sent: false, skipped: true }),
        notifyDesignResubmitted: async (info) => {
          telegramDesignAlerts.push({
            orderCode: info.orderCode,
            itemLabel: info.itemLabel,
            customerNote: info.customerNote,
          });
          return { sent: true };
        },
      },
    });

    const trackerService = createTrackerService({
      trackerRepo: orderRepo as never,
      catalogRepo: mockCatalogRepo as never,
      getSignedUrl: mockStorage.getSignedUrl,
    });

    app = createApp({
      enableGeneralLimiter: false,
      findUserByUuid: async (uuid: string) => {
        if (uuid === USER_A_UUID) return userARow;
        if (uuid === USER_B_UUID) return userBRow;
        return null;
      },
      orderService,
      trackerService,
    });

    await app.ensureGraphQLStarted();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  beforeEach(() => {
    movedObjects = [];
    removedObjects = [];
    telegramDesignAlerts = [];

    orders = [
      makeOrderRow({
        id: 1,
        transaction_uuid: unpaidUuid,
        order_code: 'YNG-UNPD41',
        total_qty: 20,
        production_status: PRODUCTION_STATUS.NEW_ORDER,
        design_status: DESIGN_STATUS.PENDING,
      }),
      makeOrderRow({
        id: 2,
        transaction_uuid: pendingProofUuid,
        order_code: 'YNG-PEND42',
        total_qty: 8,
        production_status: PRODUCTION_STATUS.NEW_ORDER,
        design_status: DESIGN_STATUS.PENDING,
      }),
      makeOrderRow({
        id: 3,
        transaction_uuid: revisionNeededUuid,
        order_code: 'YNG-REV043',
        total_qty: 60,
        production_status: PRODUCTION_STATUS.NEW_ORDER,
        design_status: DESIGN_STATUS.NEED_REVISION,
        design_review_notes: 'Resolusi logo terlalu rendah (di bawah 150 DPI).',
      }),
      makeOrderRow({
        id: 4,
        transaction_uuid: inProductionUuid,
        order_code: 'YNG-PROD44',
        total_qty: 10,
        production_status: PRODUCTION_STATUS.PRINT_QUEUE,
        design_status: DESIGN_STATUS.APPROVED,
        remaining_balance: 0,
      }),
    ];

    orderItems = [
      {
        id: 101,
        order_id: 1,
        model_id: 11,
        fabric_id: 1,
        model_name: 'Boxy Tee',
        fabric_name: 'Combed 24s',
        fabric_color_id: 1,
        is_custom_color: false,
        color_name: 'Hitam',
        color_hex: '#111111',
        needs_design_help: false,
        production_notes: null,
        locked_base_price: 100_000,
        locked_fabric_price: 0,
        item_qty: 20,
        line_subtotal: 2_000_000,
      },
      {
        id: 103,
        order_id: 3,
        model_id: 11,
        fabric_id: 1,
        model_name: 'Heavy Hoodie',
        fabric_name: 'Fleece 330gsm',
        fabric_color_id: 1,
        is_custom_color: false,
        color_name: 'Charcoal',
        color_hex: '#222222',
        needs_design_help: false,
        production_notes: null,
        locked_base_price: 180_000,
        locked_fabric_price: 0,
        item_qty: 60,
        line_subtotal: 10_800_000,
      },
    ];

    orderItemPrints = [
      {
        id: 203,
        order_item_id: 103,
        print_size_id: 1,
        print_size_code: 'A3',
        print_position: PRINT_POSITION.FRONT_CHEST,
        raw_design_file_path: `orders/${revisionNeededUuid}/old-design.png`,
        design_file_name: 'old-design.png',
        locked_spot_price: 25_000,
      },
    ];

    payments = [
      {
        id: 301,
        payment_uuid: '99999999-9999-4999-8999-999999999301',
        order_id: 1,
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: null,
        payment_account_id: null,
        amount: 2_025_000,
        proof_image_path: null,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: null,
        verified_at: null,
        created_at: '2026-12-07T08:00:00.000Z',
      },
      {
        id: 302,
        payment_uuid: '99999999-9999-4999-8999-999999999302',
        order_id: 2,
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 800_000,
        proof_image_path: `payments/${pendingProofUuid}/proof.jpg`,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: '2026-12-07T09:00:00.000Z',
        verified_at: null,
        created_at: '2026-12-07T08:00:00.000Z',
      },
      {
        id: 304,
        payment_uuid: '99999999-9999-4999-8999-999999999304',
        order_id: 4,
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: PAYMENT_METHOD.QRIS,
        payment_account_id: 1,
        amount: 1_000_000,
        proof_image_path: `payments/${inProductionUuid}/proof.jpg`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: '2026-12-04T09:00:00.000Z',
        verified_at: '2026-12-04T09:15:00.000Z',
        created_at: '2026-12-04T08:00:00.000Z',
      },
    ];

    statusHistory = [
      {
        id: 404,
        order_id: 4,
        from_status: PRODUCTION_STATUS.NEW_ORDER,
        to_status: PRODUCTION_STATUS.PRINT_QUEUE,
        notes: 'Mulai antrean sablon',
        created_at: '2026-12-04T10:00:00.000Z', // Jumat 4 Des 2026
      },
    ];
  });

  describe('1. Helper Estimasi Lead Time & addWorkdays', () => {
    it('menghitung rentang hari kerja untuk 1–12, 13–50, dan >50 pcs serta melewati Sabtu & Minggu', () => {
      expect(estimateProductionLeadTime(1)).toEqual({ minWorkdays: 5, maxWorkdays: 7 });
      expect(estimateProductionLeadTime(12)).toEqual({ minWorkdays: 5, maxWorkdays: 7 });
      expect(estimateProductionLeadTime(13)).toEqual({ minWorkdays: 7, maxWorkdays: 10 });
      expect(estimateProductionLeadTime(50)).toEqual({ minWorkdays: 7, maxWorkdays: 10 });
      expect(estimateProductionLeadTime(51)).toEqual({ minWorkdays: 10, maxWorkdays: 14 });
      expect(estimateProductionLeadTime(150)).toEqual({ minWorkdays: 10, maxWorkdays: 14 });

      // Jumat 4 Des 2026 + 1 hari kerja -> Senin 7 Des 2026
      const plus1 = addWorkdays('2026-12-04T10:00:00.000Z', 1);
      expect(plus1.toISOString()).toBe('2026-12-07T10:00:00.000Z');

      // Jumat 4 Des 2026 + 5 hari kerja -> Jumat 11 Des 2026 (melewati Sab-Min 5-6 Des)
      const plus5 = addWorkdays('2026-12-04T10:00:00.000Z', 5);
      expect(plus5.toISOString()).toBe('2026-12-11T10:00:00.000Z');

      // Order belum masuk produksi -> completion dates null
      expect(
        buildOrderEstimatedLeadTime({
          totalQty: 10,
          productionStatus: PRODUCTION_STATUS.NEW_ORDER,
          productionStartedAt: null,
        })
      ).toEqual({
        minWorkdays: 5,
        maxWorkdays: 7,
        estimatedCompletionMinAt: null,
        estimatedCompletionMaxAt: null,
      });

      // Order PRINT_QUEUE mulai Jumat 4 Des 2026 (10 pcs: 5-7 hari kerja -> 11 Des - 15 Des 2026)
      expect(
        buildOrderEstimatedLeadTime({
          totalQty: 10,
          productionStatus: PRODUCTION_STATUS.PRINT_QUEUE,
          productionStartedAt: '2026-12-04T10:00:00.000Z',
        })
      ).toEqual({
        minWorkdays: 5,
        maxWorkdays: 7,
        estimatedCompletionMinAt: '2026-12-11T10:00:00.000Z',
        estimatedCompletionMaxAt: '2026-12-15T10:00:00.000Z',
      });
    });
  });

  describe('2. Mutasi GraphQL resubmitOrderItemDesign', () => {
    const validHex = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4';
    const validCartPath = `carts/${USER_A_UUID}/${validHex}.svg`;
    const otherUserValidCartPath = `carts/${USER_B_UUID}/${validHex}.svg`;

    it('menolak Guest (401), bukan pemilik (404), status bukan NEED_REVISION (409), dan path tidak sah (400)', async () => {
      const mutation = `
        mutation($uuid: String!, $input: ResubmitOrderItemDesignInput!) {
          resubmitOrderItemDesign(uuid: $uuid, input: $input) {
            transactionUuid
            designStatus
            canResubmitDesign
          }
        }
      `;

      // Guest -> 401
      const guestRes = await request(app)
        .post('/graphql')
        .send({
          query: mutation,
          variables: {
            uuid: revisionNeededUuid,
            input: { itemIndex: 0, printIndex: 0, filePath: validCartPath },
          },
        });
      expect(guestRes.body.errors[0].extensions.httpStatus).toBe(401);

      // User B (bukan pemilik order, memakai path cart miliknya sendiri) -> 404
      const otherUserRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userBCookie])
        .send({
          query: mutation,
          variables: {
            uuid: revisionNeededUuid,
            input: { itemIndex: 0, printIndex: 0, filePath: otherUserValidCartPath },
          },
        });
      expect(otherUserRes.body.errors[0].extensions.httpStatus).toBe(404);

      // Order masih PENDING (bukan NEED_REVISION) -> 409
      const wrongStateRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: mutation,
          variables: {
            uuid: unpaidUuid,
            input: { itemIndex: 0, printIndex: 0, filePath: validCartPath },
          },
        });
      expect(wrongStateRes.body.errors[0].extensions.httpStatus).toBe(409);

      // Path traversal / milik user lain / URL eksternal -> 400
      for (const badPath of [
        otherUserValidCartPath,
        `carts/${USER_A_UUID}/../secret.png`,
        'https://evil.example/payload.svg',
      ]) {
        const badPathRes = await request(app)
          .post('/graphql')
          .set('Cookie', [userACookie])
          .send({
            query: mutation,
            variables: {
              uuid: revisionNeededUuid,
              input: { itemIndex: 0, printIndex: 0, filePath: badPath },
            },
          });
        expect(badPathRes.body.errors[0].extensions.httpStatus).toBe(400);
      }
    });

    it('memindahkan file desain ke folder order, mereset designStatus ke PENDING, menghapus file lama, dan mengembalikan Cache-Control: no-store', async () => {
      const mutation = `
        mutation($uuid: String!, $input: ResubmitOrderItemDesignInput!) {
          resubmitOrderItemDesign(uuid: $uuid, input: $input) {
            transactionUuid
            designStatus
            canResubmitDesign
            items {
              prints {
                designFileName
                hasDesignFile
              }
            }
            statusHistory {
              notes
            }
          }
        }
      `;

      const res = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: mutation,
          variables: {
            uuid: revisionNeededUuid,
            input: {
              itemIndex: 0,
              printIndex: 0,
              filePath: validCartPath,
              fileName: 'logo-vector-fixed.svg',
              customerNote: 'Sudah diganti ke vector 300 DPI.',
            },
          },
        });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.errors).toBeUndefined();

      const updated = res.body.data.resubmitOrderItemDesign;
      expect(updated.designStatus).toBe(DESIGN_STATUS.PENDING);
      expect(updated.canResubmitDesign).toBe(false);
      expect(updated.items[0].prints[0].designFileName).toBe('logo-vector-fixed.svg');
      expect(updated.items[0].prints[0].hasDesignFile).toBe(true);

      expect(movedObjects).toContainEqual({
        bucket: STORAGE_BUCKETS.DESIGNS,
        from: validCartPath,
        to: `orders/${revisionNeededUuid}/${validHex}.svg`,
      });
      expect(removedObjects).toContainEqual({
        bucket: STORAGE_BUCKETS.DESIGNS,
        path: `orders/${revisionNeededUuid}/old-design.png`,
      });
      expect(
        statusHistory.some(
          (h) =>
            h.order_id === 3 &&
            (h.notes ?? '').includes('logo-vector-fixed.svg') &&
            (h.notes ?? '').includes('Sudah diganti ke vector 300 DPI.')
        )
      ).toBe(true);
      expect(telegramDesignAlerts).toHaveLength(1);
      expect(telegramDesignAlerts[0]?.orderCode).toBe('YNG-REV043');
    });
  });

  describe('3. Scheduler Auto-Cancel Belum Bayar 24 Jam', () => {
    it('hanya membatalkan order lewat payment_due_at yang belum punya bukti bayar, dan melindungi order dengan bukti PENDING atau VERIFIED', async () => {
      const capturedSql: string[] = [];
      let historyNote = '';

      const mockPool = {
        connect: async () => ({
          query: async <T extends QueryResultRow = QueryResultRow>(
            sql: string,
            params: unknown[] = []
          ): Promise<{ rows: T[] }> => {
            const normalized = sql.replace(/\s+/g, ' ').trim();
            capturedSql.push(normalized);
            if (normalized.startsWith('SELECT pg_try_advisory_lock')) {
              return { rows: [{ locked: true }] as unknown as T[] };
            }
            if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
              return { rows: [] as T[] };
            }
            if (normalized.includes('FROM orders o WHERE o.production_status =')) {
              // Pastikan predikat SQL mengecualikan bukti PENDING maupun VERIFIED
              expect(normalized).toContain("p.status = 'VERIFIED'");
              expect(normalized).toContain(
                "p.status = 'PENDING' AND p.proof_image_path IS NOT NULL"
              );
              return { rows: [{ id: 10, order_code: 'YNG-EXP10' }] as unknown as T[] };
            }
            if (normalized.startsWith("UPDATE orders SET production_status = 'CANCELLED'")) {
              expect(params[0]).toEqual([10]);
              return { rows: [] as T[] };
            }
            if (normalized.startsWith('INSERT INTO order_status_history')) {
              historyNote = String(params[1]);
              return { rows: [] as T[] };
            }
            if (normalized.startsWith('SELECT pg_advisory_unlock')) {
              return { rows: [{ unlocked: true }] as unknown as T[] };
            }
            return { rows: [] as T[] };
          },
          release: () => undefined,
        }),
      };

      const summary = await cancelExpiredUnpaidOrders({ pool: mockPool });
      expect(summary.acquired).toBe(true);
      expect(summary.cancelledOrderCodes).toEqual(['YNG-EXP10']);
      expect(historyNote).toContain('Batas waktu pembayaran');
    });
  });

  describe('4. paymentDeadlineAt & estimatedLeadTime pada myOrder & trackOrder', () => {
    it('mengisi paymentDeadlineAt hanya ketika belum ada bukti bayar PENDING/VERIFIED serta menampilkan rentang lead time produksi akurat', async () => {
      // Order belum bayar (20 pcs -> 7-10 hari kerja, deadline aktif)
      const unpaidRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            query($uuid: String!) {
              myOrder(uuid: $uuid) {
                paymentDeadlineAt
                canResubmitDesign
                estimatedLeadTime {
                  minWorkdays
                  maxWorkdays
                  estimatedCompletionMinAt
                  estimatedCompletionMaxAt
                }
              }
            }
          `,
          variables: { uuid: unpaidUuid },
        });
      expect(unpaidRes.status).toBe(200);
      expect(unpaidRes.body.data.myOrder.paymentDeadlineAt).toBe('2026-12-08T08:00:00.000Z');
      expect(unpaidRes.body.data.myOrder.canResubmitDesign).toBe(false);
      expect(unpaidRes.body.data.myOrder.estimatedLeadTime).toEqual({
        minWorkdays: 7,
        maxWorkdays: 10,
        estimatedCompletionMinAt: null,
        estimatedCompletionMaxAt: null,
      });

      // Order sudah upload bukti bayar (status masih PENDING verifikasi) -> paymentDeadlineAt MUST be null!
      const pendingTrackRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query($uuid: String!) {
              trackOrder(uuid: $uuid) {
                paymentDueAt
                paymentDeadlineAt
                estimatedLeadTime {
                  minWorkdays
                  maxWorkdays
                }
              }
            }
          `,
          variables: { uuid: pendingProofUuid },
        });
      expect(pendingTrackRes.status).toBe(200);
      expect(pendingTrackRes.body.data.trackOrder.paymentDueAt).toBe('2026-12-08T08:00:00.000Z');
      expect(pendingTrackRes.body.data.trackOrder.paymentDeadlineAt).toBeNull();
      expect(pendingTrackRes.body.data.trackOrder.estimatedLeadTime).toEqual({
        minWorkdays: 5,
        maxWorkdays: 7,
      });

      // Order sudah masuk PRINT_QUEUE (10 pcs -> 5-7 hari kerja sejak Jumat 4 Des 2026)
      const prodTrackRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query($uuid: String!) {
              trackOrder(uuid: $uuid) {
                paymentDeadlineAt
                estimatedLeadTime {
                  minWorkdays
                  maxWorkdays
                  estimatedCompletionMinAt
                  estimatedCompletionMaxAt
                }
              }
            }
          `,
          variables: { uuid: inProductionUuid },
        });
      expect(prodTrackRes.status).toBe(200);
      expect(prodTrackRes.body.data.trackOrder.paymentDeadlineAt).toBeNull();
      expect(prodTrackRes.body.data.trackOrder.estimatedLeadTime).toEqual({
        minWorkdays: 5,
        maxWorkdays: 7,
        estimatedCompletionMinAt: '2026-12-11T10:00:00.000Z',
        estimatedCompletionMaxAt: '2026-12-15T10:00:00.000Z',
      });
    });
  });
});
