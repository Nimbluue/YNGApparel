import crypto from 'node:crypto';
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
  REFUND_STATUS,
  SHIPPING_METHOD,
  USER_ROLE,
} from '@yng/shared';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PricingReferenceData } from '../src/models/catalogModel.js';
import type { PaymentAccountRow } from '../src/models/masterModel.js';
import type {
  OrderDetailRecord,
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
const { createAdminOrderModel } = await import('../src/models/adminOrderModel.js');
const { buildCancellationInfo, createOrderModel, resolveCustomerCancelRefundPlan } =
  await import('../src/models/orderModel.js');
const { createAdminOrderService } = await import('../src/services/adminOrderService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createTrackerService } = await import('../src/services/trackerService.js');
const { maskAccountNumber } = await import('../src/utils/masking.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000001';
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
  full_name: 'Budi Santoso',
  email: 'budi@example.com',
  whatsapp: '6281234567890',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const userBRow: AuthDbUserRow = {
  id: 2,
  user_uuid: USER_B_UUID,
  full_name: 'User Lain',
  email: 'lain@example.com',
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

describe('Batch 2 — Pembatalan Ketat Pra-Produksi, Alur Refund Terdokumentasi, & State-Driven UI', () => {
  const unpaidUuid = 'aaaa1111-1111-4111-8111-111111111111';
  const paidPreProdUuid = 'bbbb2222-2222-4222-8222-222222222222';
  const printQueueUuid = 'cccc3333-3333-4333-8333-333333333333';
  const qcUuid = 'dddd4444-4444-4444-8444-444444444444';
  const shippingUuid = 'eeee5555-5555-4555-8555-555555555555';

  let app: ReturnType<typeof createApp>;
  let validPngBuffer: Buffer;
  let orders: OrderRow[];
  let payments: OrderPaymentRow[];
  let statusHistory: OrderStatusHistoryRow[];
  let uploadedObjects: Array<{ bucket: string; path: string }>;
  let nextSeq = 500;

  function makeOrderRow(overrides: Partial<OrderRow> = {}): OrderRow {
    const now = '2026-12-07T08:00:00.000Z';
    return {
      id: 1,
      transaction_uuid: unpaidUuid,
      order_code: 'YNG-UNPD01',
      user_id: 1,
      source: ORDER_SOURCE.WEBSITE,
      idempotency_key: null,
      customer_name: 'Budi Santoso',
      customer_whatsapp: '6281234567890',
      fulfillment_type: FULFILLMENT_TYPE.SHIP,
      shipping_method: SHIPPING_METHOD.COURIER,
      province_name: 'Kepulauan Riau',
      city_name: 'Kota Batam',
      district_name: 'Batam Kota',
      postal_code: '29461',
      full_address: 'Jl. Engku Putri No. 12',
      total_qty: 12,
      total_weight_gram: 3150,
      dp_min_qty_snapshot: 6,
      is_dp_eligible: true,
      payment_scheme: PAYMENT_SCHEME.DP,
      dp_percent_snapshot: 50,
      subtotal_amount: 1_500_000,
      discount_amount: 0,
      discount_note: null,
      shipping_cost: 0,
      grand_total: 1_500_000,
      dp_required_amount: 750_000,
      remaining_balance: 1_500_000,
      refunded_amount: 0,
      production_status: PRODUCTION_STATUS.NEW_ORDER,
      design_status: DESIGN_STATUS.PENDING,
      design_review_notes: null,
      admin_notes: null,
      estimated_finish_date: null,
      shipping_courier: null,
      shipping_service: null,
      shipping_etd: null,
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

  function resetState() {
    const now = '2026-12-07T08:00:00.000Z';
    nextSeq = 500;
    uploadedObjects = [];

    orders = [
      makeOrderRow({
        id: 1,
        transaction_uuid: unpaidUuid,
        order_code: 'YNG-UNPD01',
      }),
      makeOrderRow({
        id: 2,
        transaction_uuid: paidPreProdUuid,
        order_code: 'YNG-PAID02',
        remaining_balance: 750_000,
      }),
      makeOrderRow({
        id: 3,
        transaction_uuid: printQueueUuid,
        order_code: 'YNG-PRNT03',
        production_status: PRODUCTION_STATUS.PRINT_QUEUE,
        design_status: DESIGN_STATUS.APPROVED,
        remaining_balance: 750_000,
      }),
      makeOrderRow({
        id: 4,
        transaction_uuid: qcUuid,
        order_code: 'YNG-PRQC04',
        production_status: PRODUCTION_STATUS.PRESSING_QC,
        design_status: DESIGN_STATUS.APPROVED,
        remaining_balance: 0,
      }),
      makeOrderRow({
        id: 5,
        transaction_uuid: shippingUuid,
        order_code: 'YNG-SHIP05',
        production_status: PRODUCTION_STATUS.SHIPPING,
        design_status: DESIGN_STATUS.APPROVED,
        remaining_balance: 0,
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
        amount: 750_000,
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
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 750_000,
        proof_image_path: `${paidPreProdUuid}/dp-proof.png`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: now,
        created_at: now,
      },
      {
        id: 103,
        payment_uuid: crypto.randomUUID(),
        order_id: 3,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 750_000,
        proof_image_path: `${printQueueUuid}/dp-proof.png`,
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
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 1_500_000,
        proof_image_path: `${qcUuid}/full-proof.png`,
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
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 1_500_000,
        proof_image_path: `${shippingUuid}/full-proof.png`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: now,
        created_at: now,
      },
    ];

    statusHistory = orders.map((o, idx) => ({
      id: idx + 1,
      order_id: o.id,
      from_status: null,
      to_status: o.production_status,
      notes: 'Seed status',
      created_at: now,
    }));
  }

  function buildOrderDetail(order: OrderRow): OrderDetailRecord {
    return {
      order,
      items: [],
      itemSizes: [],
      itemPrints: [],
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

    if (normalized.includes('FROM orders WHERE transaction_uuid = $1')) {
      const txUuid = String(params[0]);
      const found = orders.find((o) => o.transaction_uuid === txUuid);
      return { rows: (found ? [found] : []) as T[] };
    }

    if (normalized.includes('FROM orders WHERE order_code = $1')) {
      const orderCode = String(params[0]);
      const found = orders.find((o) => o.order_code === orderCode);
      return { rows: (found ? [found] : []) as T[] };
    }

    if (normalized.includes('FROM order_items WHERE order_id = $1')) {
      return { rows: [] as T[] };
    }

    if (normalized.includes('FROM payments WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      return { rows: payments.filter((p) => p.order_id === orderId) as T[] };
    }

    if (normalized.includes('FROM order_qc_photos WHERE order_id = $1')) {
      return { rows: [] as T[] };
    }

    if (normalized.includes('FROM order_status_history WHERE order_id = $1')) {
      const orderId = Number(params[0]);
      return { rows: statusHistory.filter((h) => h.order_id === orderId) as T[] };
    }

    if (normalized.includes('FROM app_settings')) {
      return { rows: [{ setting_value: '3600' }] as T[] };
    }

    if (normalized.startsWith('UPDATE orders SET production_status = $1, cancelled_reason =')) {
      // Branch 1: Instant cancel ($1..$4), Branch 2: Complete refund ($1..$8)
      const orderId = Number(params[params.length - 1]);
      const order = orders.find((o) => o.id === orderId)!;
      if (params.length === 4) {
        order.production_status = params[0] as OrderRow['production_status'];
        order.cancelled_reason = String(params[1]);
        order.cancelled_at = new Date().toISOString();
        order.refunded_amount = 0;
        order.cancel_request_status = params[2] as OrderRow['cancel_request_status'];
        order.cancel_request_reason = null;
        order.cancel_request_refund_info = null;
        order.cancel_requested_at = null;
        order.cancel_request_resolved_at = null;
        order.cancel_request_admin_note = null;
        order.refund_required = false;
        order.refund_amount = 0;
        order.refund_status = REFUND_STATUS.NOT_REQUIRED;
        order.refund_bank_name = null;
        order.refund_account_number = null;
        order.refund_account_holder = null;
        order.refund_proof_storage_path = null;
        order.refund_reference = null;
        order.refunded_by = null;
        order.refunded_at = null;
      } else {
        order.production_status = params[0] as OrderRow['production_status'];
        order.cancelled_reason =
          order.cancel_request_reason ?? 'Dibatalkan atas pengajuan pelanggan';
        order.cancelled_at = new Date().toISOString();
        order.refunded_amount = Number(params[1]);
        order.refund_amount = Number(params[1]);
        order.refund_status = params[2] as OrderRow['refund_status'];
        order.refund_reference = (params[3] as string | null) ?? null;
        order.refunded_by = Number(params[4]);
        order.refunded_at = new Date().toISOString();
        order.cancel_request_status = params[5] as OrderRow['cancel_request_status'];
        order.cancel_request_resolved_at = order.refunded_at;
        if (params[6] !== null && params[6] !== undefined) {
          order.cancel_request_admin_note = String(params[6]);
        }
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
      order.refund_status = (params[6] as OrderRow['refund_status']) ?? REFUND_STATUS.NOT_REQUIRED;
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

    if (normalized.startsWith('UPDATE orders SET refund_proof_storage_path = $1 WHERE id = $2')) {
      const order = orders.find((o) => o.id === Number(params[1]))!;
      order.refund_proof_storage_path = String(params[0]);
      order.updated_at = new Date().toISOString();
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

    throw new Error(`Unhandled SQL in refund-batch2 test: ${normalized}`);
  };

  beforeAll(async () => {
    resetState();
    validPngBuffer = await sharp({
      create: {
        width: 12,
        height: 12,
        channels: 3,
        background: { r: 24, g: 24, b: 27 },
      },
    })
      .png()
      .toBuffer();

    const orderRepo = createOrderModel({
      query: fakeSqlQuery as never,
      withTransaction: async (cb) => cb({ query: fakeSqlQuery } as never),
    });

    const adminOrderRepo = createAdminOrderModel({
      query: fakeSqlQuery as never,
      withTransaction: async (cb) => cb({ query: fakeSqlQuery } as never),
      findOrderDetailByUuid: async (txUuid) => {
        const order = orders.find((o) => o.transaction_uuid === txUuid);
        return order ? buildOrderDetail(order) : null;
      },
      getSignedUrlExpirySeconds: async () => 3600,
    });

    const mockCatalogRepo = {
      async loadPricingReferenceData(): Promise<PricingReferenceData> {
        throw new Error('unused');
      },
      async listActivePaymentAccounts(): Promise<PaymentAccountRow[]> {
        return [];
      },
    };

    const storageStub = {
      upload: async (bucket: string, objectPath: string) => {
        uploadedObjects.push({ bucket, path: objectPath });
        return { id: 'obj-1', path: objectPath, fullPath: `${bucket}/${objectPath}` };
      },
      download: async () => Buffer.from(''),
      move: async () => ({ message: 'moved' }),
      remove: async () => [],
      getSignedUrl: async (bucket: string, objectPath: string | null) =>
        objectPath ? `https://signed.example.test/${bucket}/${objectPath}` : null,
    };

    const orderService = createOrderService({
      orderRepo,
      catalogRepo: mockCatalogRepo,
      storage: storageStub,
      getPublicCatalogUrl: () => null,
      telegram: {
        notifyNewOrder: async () => ({ sent: false, skipped: true }),
        notifyPaymentProofUploaded: async () => ({ sent: false, skipped: true }),
      },
    });

    const trackerService = createTrackerService({
      trackerRepo: orderRepo,
      orderService,
      catalogRepo: { listActivePaymentAccounts: mockCatalogRepo.listActivePaymentAccounts },
      getSignedUrl: storageStub.getSignedUrl,
      getPublicCatalogUrl: () => null,
    });

    const adminOrderService = createAdminOrderService({
      adminOrderRepo,
      catalogRepo: { loadPricingReferenceData: mockCatalogRepo.loadPricingReferenceData },
      storage: storageStub,
      telegram: { notifyNewOrder: async () => ({ sent: false, skipped: true }) },
    });

    app = createApp({
      findUserByUuid: async (uuid) => {
        if (uuid === ADMIN_UUID) return adminUserRow;
        if (uuid === USER_A_UUID) return userARow;
        if (uuid === USER_B_UUID) return userBRow;
        return null;
      },
      orderService,
      trackerService,
      adminOrderService,
      enableGeneralLimiter: false,
      orderMutationLimiter: (_req, _res, next) => next(),
      trackerLimiter: (_req, _res, next) => next(),
      trackerLimiterMiddleware: (_req, _res, next) => next(),
      uploadLimiterMiddleware: (_req, _res, next) => next(),
    });
    await app.ensureGraphQLStarted();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  beforeEach(() => {
    resetState();
  });

  it('unit helper: maskAccountNumber, buildCancellationInfo, dan resolveCustomerCancelRefundPlan bekerja akurat', () => {
    expect(maskAccountNumber('1234568821')).toBe('•••• 8821');
    expect(maskAccountNumber('1234-56-8821')).toBe('•••• 8821');
    expect(maskAccountNumber('123')).toBe('••••');
    expect(maskAccountNumber(null)).toBeNull();

    expect(
      buildCancellationInfo({
        eligibility: CANCELLATION_ELIGIBILITY.INSTANT,
        verifiedPaidAmount: 0,
      })
    ).toEqual({
      mode: CANCELLATION_ELIGIBILITY.INSTANT,
      canCancel: true,
      requiresRefundDetails: false,
      estimatedRefundAmount: 0,
    });

    expect(
      buildCancellationInfo({
        eligibility: CANCELLATION_ELIGIBILITY.REQUEST,
        verifiedPaidAmount: 750_000,
      })
    ).toEqual({
      mode: CANCELLATION_ELIGIBILITY.REQUEST,
      canCancel: true,
      requiresRefundDetails: true,
      estimatedRefundAmount: 750_000,
    });

    expect(
      buildCancellationInfo({
        eligibility: CANCELLATION_ELIGIBILITY.LOCKED,
        verifiedPaidAmount: 750_000,
      })
    ).toEqual({
      mode: CANCELLATION_ELIGIBILITY.LOCKED,
      canCancel: false,
      requiresRefundDetails: false,
      estimatedRefundAmount: 0,
    });

    expect(() =>
      resolveCustomerCancelRefundPlan({
        verifiedPaidAmount: 750_000,
        refundDetails: { bankName: 'BCA', accountNumber: '', accountHolder: 'Budi' },
      })
    ).toThrow(/Data rekening refund/);

    expect(
      resolveCustomerCancelRefundPlan({
        verifiedPaidAmount: 0,
        refundDetails: { bankName: 'BCA', accountNumber: '123456', accountHolder: 'Budi' },
      })
    ).toEqual({
      refundRequired: false,
      refundAmount: 0,
      refundStatus: REFUND_STATUS.NOT_REQUIRED,
      refundBankName: null,
      refundAccountNumber: null,
      refundAccountHolder: null,
    });
  });

  it('1. Order belum bayar (paidAmount = 0, NEW_ORDER) -> cancelOrder batal instan tanpa butuh rekening', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: `
          mutation CancelInstant($uuid: String!, $input: CancelOrderInput!) {
            cancelOrder(uuid: $uuid, input: $input) {
              action
              order {
                productionStatus
                cancellationInfo {
                  mode
                  canCancel
                  requiresRefundDetails
                  estimatedRefundAmount
                }
                cancelRequest {
                  status
                  refundRequired
                  refundAmount
                  refundStatus
                }
              }
            }
          }
        `,
        variables: {
          uuid: unpaidUuid,
          input: {
            reason: 'Berubah pikiran sebelum transfer',
          },
        },
      });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.cancelOrder.action).toBe('INSTANT_CANCELLED');
    expect(res.body.data.cancelOrder.order.productionStatus).toBe(PRODUCTION_STATUS.CANCELLED);
    expect(res.body.data.cancelOrder.order.cancelRequest).toMatchObject({
      status: CANCEL_REQUEST_STATUS.NONE,
      refundRequired: false,
      refundAmount: 0,
      refundStatus: REFUND_STATUS.NOT_REQUIRED,
    });
  });

  it('2. Order sudah bayar pra-produksi -> tolak 400 tanpa rekening / format invalid; sukses dengan refundAmount server-authoritative', async () => {
    const mutation = `
      mutation CancelPaid($uuid: String!, $input: CancelOrderInput!) {
        cancelOrder(uuid: $uuid, input: $input) {
          action
          order {
            productionStatus
            cancelRequest {
              status
              refundRequired
              refundAmount
              refundStatus
              refundBankName
              refundAccountNumber
              refundAccountHolder
              hasRefundProof
            }
          }
        }
      }
    `;

    // Tanpa data rekening -> 400
    const missingRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: mutation,
        variables: {
          uuid: paidPreProdUuid,
          input: { reason: 'Acara keluarga dibatalkan' },
        },
      });
    expect(missingRes.status).toBe(200);
    expect(missingRes.body.errors[0].extensions.httpStatus).toBe(400);

    // Nomor rekening mengandung huruf -> 400 dari Zod
    const alphaRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: mutation,
        variables: {
          uuid: paidPreProdUuid,
          input: {
            reason: 'Acara keluarga dibatalkan',
            refundBankName: 'BCA',
            refundAccountNumber: 'BCA1234ABC',
            refundAccountHolder: 'Budi Santoso',
          },
        },
      });
    expect(alphaRes.status).toBe(200);
    expect(alphaRes.body.errors[0].extensions.httpStatus).toBe(400);

    // Data rekening lengkap -> sukses, nominal refund dihitung server (Rp 750.000)
    const okRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: mutation,
        variables: {
          uuid: paidPreProdUuid,
          input: {
            reason: 'Acara keluarga dibatalkan',
            refundBankName: 'BCA',
            refundAccountNumber: '1234-5688-21',
            refundAccountHolder: 'Budi Santoso',
          },
        },
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.errors).toBeUndefined();
    expect(okRes.body.data.cancelOrder.action).toBe('REQUEST_SUBMITTED');
    expect(okRes.body.data.cancelOrder.order.productionStatus).toBe(PRODUCTION_STATUS.NEW_ORDER);
    expect(okRes.body.data.cancelOrder.order.cancelRequest).toMatchObject({
      status: CANCEL_REQUEST_STATUS.PENDING,
      refundRequired: true,
      refundAmount: 750_000,
      refundStatus: REFUND_STATUS.PENDING_TRANSFER,
      refundBankName: 'BCA',
      refundAccountNumber: '1234-5688-21',
      refundAccountHolder: 'Budi Santoso',
      hasRefundProof: false,
    });
  });

  it('3. Order sudah masuk tahap produksi (PRINT_QUEUE / PRESSING_QC / SHIPPING) -> canCancel = false & mutasi ditolak 409', async () => {
    for (const lockedUuid of [printQueueUuid, qcUuid, shippingUuid]) {
      const detailRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            query CheckLocked($uuid: String!) {
              myOrder(uuid: $uuid) {
                productionStatus
                cancellationEligibility
                cancellationInfo {
                  mode
                  canCancel
                  requiresRefundDetails
                  estimatedRefundAmount
                }
              }
            }
          `,
          variables: { uuid: lockedUuid },
        });

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.errors).toBeUndefined();
      expect(detailRes.body.data.myOrder.cancellationEligibility).toBe(
        CANCELLATION_ELIGIBILITY.LOCKED
      );
      expect(detailRes.body.data.myOrder.cancellationInfo).toEqual({
        mode: CANCELLATION_ELIGIBILITY.LOCKED,
        canCancel: false,
        requiresRefundDetails: false,
        estimatedRefundAmount: 0,
      });

      const cancelRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation AttemptLockedCancel($uuid: String!, $input: CancelOrderInput!) {
              cancelOrder(uuid: $uuid, input: $input) {
                action
              }
            }
          `,
          variables: {
            uuid: lockedUuid,
            input: {
              reason: 'Mencoba membatalkan saat sudah produksi',
              refundBankName: 'BCA',
              refundAccountNumber: '1234568821',
              refundAccountHolder: 'Budi Santoso',
            },
          },
        });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.errors[0].extensions.httpStatus).toBe(409);
    }
  });

  it('4 & 5. Endpoint biner refund-proof, completeAdminOrderRefund, dan privasi masking pada trackOrder vs myOrder/adminOrder', async () => {
    // User ajukan pembatalan + refund pada order paidPreProdUuid
    const submitRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: `
          mutation SubmitCancel($uuid: String!, $input: CancelOrderInput!) {
            cancelOrder(uuid: $uuid, input: $input) {
              action
            }
          }
        `,
        variables: {
          uuid: paidPreProdUuid,
          input: {
            reason: 'Agenda komunitas ditunda',
            refundBankName: 'Bank Mandiri',
            refundAccountNumber: '1370099118821',
            refundAccountHolder: 'Budi Santoso',
          },
        },
      });
    expect(submitRes.body.errors).toBeUndefined();
    expect(submitRes.body.data.cancelOrder.action).toBe('REQUEST_SUBMITTED');

    // Guest & USER ditolak endpoint biner refund-proof (401 & 403)
    const guestUpload = await request(app)
      .post(`/api/admin/orders/${paidPreProdUuid}/refund-proof`)
      .attach('file', validPngBuffer, 'refund.png');
    expect(guestUpload.status).toBe(401);
    expect(guestUpload.headers['cache-control']).toBe('no-store');

    const userUpload = await request(app)
      .post(`/api/admin/orders/${paidPreProdUuid}/refund-proof`)
      .set('Cookie', [userACookie])
      .attach('file', validPngBuffer, 'refund.png');
    expect(userUpload.status).toBe(403);
    expect(userUpload.headers['cache-control']).toBe('no-store');

    // USER ditolak completeAdminOrderRefund (403)
    const userComplete = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: `
          mutation CompleteRefundUser($uuid: String!) {
            completeAdminOrderRefund(uuid: $uuid) {
              orderCode
            }
          }
        `,
        variables: { uuid: paidPreProdUuid },
      });
    expect(userComplete.body.errors[0].extensions.httpStatus).toBe(403);

    // ADMIN memanggil completeAdminOrderRefund sebelum upload bukti -> 400
    const completeBeforeProof = await request(app)
      .post('/graphql')
      .set('Cookie', [adminCookie])
      .send({
        query: `
          mutation CompleteBeforeProof($uuid: String!, $input: CompleteOrderRefundInput) {
            completeAdminOrderRefund(uuid: $uuid, input: $input) {
              orderCode
            }
          }
        `,
        variables: {
          uuid: paidPreProdUuid,
          input: { refundReference: 'TRF-PREMATUR' },
        },
      });
    expect(completeBeforeProof.status).toBe(200);
    expect(completeBeforeProof.body.errors[0].extensions.httpStatus).toBe(400);

    // File non-gambar yang disamarkan menjadi .png -> ditolak 400
    const spoofedUpload = await request(app)
      .post(`/api/admin/orders/${paidPreProdUuid}/refund-proof`)
      .set('Cookie', [adminCookie])
      .attach('file', Buffer.from('<?php echo "evil"; ?>'), 'refund.png');
    expect(spoofedUpload.status).toBe(400);

    // ADMIN upload foto bukti transfer PNG sah -> 200 & tersimpan di bucket privat payment-proofs prefix refunds/<uuid>/
    const adminUpload = await request(app)
      .post(`/api/admin/orders/${paidPreProdUuid}/refund-proof`)
      .set('Cookie', [adminCookie])
      .attach('file', validPngBuffer, 'refund-bca.png');
    expect(adminUpload.status).toBe(200);
    expect(adminUpload.headers['cache-control']).toBe('no-store');
    expect(adminUpload.body.data.cancelRequest.hasRefundProof).toBe(true);
    expect(adminUpload.body.data.cancelRequest.refundProofUrl).toContain(
      `/${STORAGE_BUCKETS.PAYMENT_PROOFS}/refunds/${paidPreProdUuid}/`
    );
    expect(uploadedObjects).toHaveLength(1);
    expect(uploadedObjects[0]!.bucket).toBe(STORAGE_BUCKETS.PAYMENT_PROOFS);
    expect(uploadedObjects[0]!.path.startsWith(`refunds/${paidPreProdUuid}/`)).toBe(true);

    // ADMIN menyelesaikan refund via GraphQL
    const completeOk = await request(app)
      .post('/graphql')
      .set('Cookie', [adminCookie])
      .send({
        query: `
          mutation CompleteRefundAdmin($uuid: String!, $input: CompleteOrderRefundInput) {
            completeAdminOrderRefund(uuid: $uuid, input: $input) {
              productionStatus
              refundedAmount
              cancelRequest {
                status
                refundRequired
                refundAmount
                refundStatus
                refundBankName
                refundAccountNumber
                refundAccountHolder
                hasRefundProof
                refundProofUrl
                refundReference
                refundedAt
                adminNote
              }
            }
          }
        `,
        variables: {
          uuid: paidPreProdUuid,
          input: {
            refundReference: 'TRF-MDR-20261207-01',
            adminNote: 'Dana dikembalikan penuh via transfer Mandiri',
          },
        },
      });
    expect(completeOk.status).toBe(200);
    expect(completeOk.headers['cache-control']).toBe('no-store');
    expect(completeOk.body.errors).toBeUndefined();
    const completedOrder = completeOk.body.data.completeAdminOrderRefund;
    expect(completedOrder.productionStatus).toBe(PRODUCTION_STATUS.CANCELLED);
    expect(completedOrder.refundedAmount).toBe(750_000);
    expect(completedOrder.cancelRequest).toMatchObject({
      status: CANCEL_REQUEST_STATUS.APPROVED,
      refundRequired: true,
      refundAmount: 750_000,
      refundStatus: REFUND_STATUS.REFUNDED,
      refundBankName: 'Bank Mandiri',
      refundAccountNumber: '1370099118821',
      refundAccountHolder: 'Budi Santoso',
      hasRefundProof: true,
      refundReference: 'TRF-MDR-20261207-01',
      adminNote: 'Dana dikembalikan penuh via transfer Mandiri',
    });
    expect(completedOrder.cancelRequest.refundProofUrl).toContain(
      `/${STORAGE_BUCKETS.PAYMENT_PROOFS}/refunds/${paidPreProdUuid}/`
    );
    expect(completedOrder.cancelRequest.refundedAt).not.toBeNull();

    // Cek privasi pada trackOrder publik -> rekening tersamarkan (•••• 8821) + Cache-Control: no-store
    const trackRes = await request(app)
      .post('/graphql')
      .send({
        query: `
          query PublicTrackRefund($uuid: String!) {
            trackOrder(uuid: $uuid) {
              productionStatus
              cancelRequest {
                status
                refundRequired
                refundAmount
                refundStatus
                refundInfo
                refundBankName
                refundAccountNumber
                refundAccountHolder
                hasRefundProof
                refundProofUrl
                refundReference
                refundedAt
              }
            }
          }
        `,
        variables: { uuid: paidPreProdUuid },
      });
    expect(trackRes.status).toBe(200);
    expect(trackRes.headers['cache-control']).toBe('no-store');
    expect(trackRes.body.errors).toBeUndefined();
    const trackedCancel = trackRes.body.data.trackOrder.cancelRequest;
    expect(trackedCancel.refundInfo).toBeNull();
    expect(trackedCancel.refundBankName).toBe('Bank Mandiri');
    expect(trackedCancel.refundAccountNumber).toBe('•••• 8821');
    expect(trackedCancel.refundAccountHolder).not.toBe('Budi Santoso');
    expect(trackedCancel.refundProofUrl).toContain(
      `/${STORAGE_BUCKETS.PAYMENT_PROOFS}/refunds/${paidPreProdUuid}/`
    );

    // Pemilik terautentikasi (myOrder) menerima rekening lengkap + isolasi User B ditolak 404
    const ownerRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userACookie])
      .send({
        query: `
          query OwnerOrder($uuid: String!) {
            myOrder(uuid: $uuid) {
              cancelRequest {
                refundBankName
                refundAccountNumber
                refundAccountHolder
                refundProofUrl
              }
            }
          }
        `,
        variables: { uuid: paidPreProdUuid },
      });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.headers['cache-control']).toBe('no-store');
    expect(ownerRes.body.data.myOrder.cancelRequest.refundAccountNumber).toBe('1370099118821');
    expect(ownerRes.body.data.myOrder.cancelRequest.refundAccountHolder).toBe('Budi Santoso');

    const otherUserRes = await request(app)
      .post('/graphql')
      .set('Cookie', [userBCookie])
      .send({
        query: `query OtherOrder($uuid: String!) { myOrder(uuid: $uuid) { orderCode } }`,
        variables: { uuid: paidPreProdUuid },
      });
    expect(otherUserRes.body.errors[0].extensions.httpStatus).toBe(404);

    // Admin terautentikasi (adminOrder) menerima rekening lengkap + Cache-Control: no-store
    const adminViewRes = await request(app)
      .post('/graphql')
      .set('Cookie', [adminCookie])
      .send({
        query: `
          query AdminOrderRefundView($uuid: String!) {
            adminOrder(uuid: $uuid) {
              cancelRequest {
                refundBankName
                refundAccountNumber
                refundAccountHolder
                refundProofUrl
              }
            }
          }
        `,
        variables: { uuid: paidPreProdUuid },
      });
    expect(adminViewRes.status).toBe(200);
    expect(adminViewRes.headers['cache-control']).toBe('no-store');
    expect(adminViewRes.body.data.adminOrder.cancelRequest.refundAccountNumber).toBe(
      '1370099118821'
    );
    expect(adminViewRes.body.data.adminOrder.cancelRequest.refundAccountHolder).toBe(
      'Budi Santoso'
    );
  });
});
