import crypto from 'node:crypto';
import {
  DEFAULT_SHIPPING_CONFIG,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  MODEL_COLOR_MODE,
  ORDER_SOURCE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  SHIPPING_METHOD,
  SHIPPING_RATE_SOURCE,
  USER_ROLE,
  type AppSettingsMapDto,
  type CreateOrderRequestDto,
  type GarmentModelDto,
  type OrderDetailDto,
  type ShippingCalculationResultDto,
  type ShippingConfigDto,
} from '@yng/shared';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import type { CartItemRow } from '../src/models/cartModel.js';
import type { PricingLookupIds, PricingReferenceData } from '../src/models/catalogModel.js';
import type {
  AppSettingRow,
  FabricColorRow,
  FabricRow,
  GarmentModelRow,
  MasterRepository,
  PaymentAccountRow,
  PrintSizeRow,
  SizeRow,
} from '../src/models/masterModel.js';
import type {
  OrderDetailRecord,
  OrderItemRow,
  OrderPaymentRow,
  OrderRepository,
  OrderRow,
  OrderStatusHistoryRow,
} from '../src/models/orderModel.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { createGraphQLTestApp } = await import('../src/graphql/index.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { createAdminMasterService } = await import('../src/services/adminMasterService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { calculateQuoteFromReferenceData, resolveInitialPaymentRequirement } =
  await import('../src/services/pricingService.js');
const { calculateOrderWeightGram, createShippingService } =
  await import('../src/services/shippingService.js');
const { generateOrderCode } = await import('../src/utils/orderCode.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000001';
const USER_A_UUID = '11111111-1111-4111-8111-111111111111';
const USER_B_UUID = '22222222-2222-4222-8222-222222222222';

const adminUserRow: AuthDbUserRow = {
  id: 1,
  user_uuid: ADMIN_UUID,
  full_name: 'Owner YNG',
  email: 'admin@yngapparel.com',
  whatsapp: '6281200000001',
  role: USER_ROLE.SUPERADMIN,
  is_active: true,
  token_version: 1,
};

const userARow: AuthDbUserRow = {
  id: 101,
  user_uuid: USER_A_UUID,
  full_name: 'Pelanggan A',
  email: 'a@example.com',
  whatsapp: '6281234567890',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const userBRow: AuthDbUserRow = {
  id: 202,
  user_uuid: USER_B_UUID,
  full_name: 'Pelanggan B',
  email: 'b@example.com',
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

describe('Batch 1 — Ongkir Otomatis Sekali Bayar (Weight, Hybrid Shipping, 1x Checkout & Settings)', () => {
  let app: Express;
  const now = '2026-12-06T10:00:00.000Z';

  let shippingConfigState: ShippingConfigDto;
  let modelsMap: Map<number, GarmentModelRow>;
  let cartRows: CartItemRow[];
  let savedAddresses: Array<{
    address_uuid: string;
    user_id: number;
    recipient_name: string;
    recipient_whatsapp: string;
    province_name: string;
    city_name: string;
    district_name: string;
    postal_code: string;
    full_address: string;
  }>;
  let orders: OrderRow[];
  let orderItems: OrderItemRow[];
  let payments: OrderPaymentRow[];
  let statusHistory: OrderStatusHistoryRow[];
  let settingRows: AppSettingRow[];
  let nextSeq = 1;

  const fabrics = new Map<number, FabricRow>([
    [
      10,
      {
        id: 10,
        code: 'CC30S',
        name: 'Cotton Combed 30s',
        description: null,
        gsm_weight: 150,
        thickness_level: 2,
        comfort_level: 5,
        additional_price: 5000,
        image_path: null,
        macro_image_path: null,
        sort_order: 1,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
  ]);
  const fabricColors = new Map<number, FabricColorRow>([
    [
      100,
      {
        id: 100,
        fabric_id: 10,
        color_name: 'Hitam',
        color_hex: '#111111',
        sort_order: 1,
        is_active: true,
      },
    ],
  ]);
  const sizes = new Map<number, SizeRow>([
    [1, { id: 1, code: 'L', sort_order: 1, extra_charge: 0, is_active: true }],
  ]);
  const printSizes = new Map<number, PrintSizeRow>();
  const paymentAccounts: PaymentAccountRow[] = [
    {
      id: 1,
      method: PAYMENT_METHOD.BANK_TRANSFER,
      provider_name: 'BCA',
      account_number: '1234567890',
      account_holder: 'YNG Apparel',
      qr_image_path: null,
      instructions: 'Transfer sesuai tagihan',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const shippingSvc = createShippingService({
    shippingRepo: {
      async getShippingConfig() {
        return shippingConfigState;
      },
      async getCartItemsWeightsForUser(userId, cartItemUuids) {
        const filterSet = cartItemUuids && cartItemUuids.length > 0 ? new Set(cartItemUuids) : null;
        return cartRows
          .filter(
            (row) => row.user_id === userId && (!filterSet || filterSet.has(row.cart_item_uuid))
          )
          .map((row) => {
            const m = modelsMap.get(row.model_id);
            const totalQty = (row.config.sizes ?? []).reduce((sum, s) => sum + s.qty, 0);
            return {
              cartItemUuid: row.cart_item_uuid,
              modelId: row.model_id,
              modelName: m?.name ?? 'Model',
              weightGram: m?.weight_gram ?? 250,
              totalQuantity: totalQty,
            };
          });
      },
      async findUserAddressByUuid(userId, addressUuid) {
        const addr = savedAddresses.find(
          (a) => a.address_uuid === addressUuid && a.user_id === userId
        );
        if (!addr) return null;
        return {
          addressUuid: addr.address_uuid,
          provinceName: addr.province_name,
          cityName: addr.city_name,
          districtName: addr.district_name,
        };
      },
    },
  });

  function resetState() {
    nextSeq = 1;
    shippingConfigState = {
      ...DEFAULT_SHIPPING_CONFIG,
      zoneRates: DEFAULT_SHIPPING_CONFIG.zoneRates.map((z) => ({ ...z })),
    };
    modelsMap = new Map<number, GarmentModelRow>([
      [
        1,
        {
          id: 1,
          slug: 'kaos-boxy',
          name: 'Kaos Boxy Heavy',
          description: null,
          base_price: 75000,
          weight_gram: 250,
          image_path: null,
          mockup_template: null,
          category_id: null,
          collection_id: null,
          color_mode: MODEL_COLOR_MODE.FABRIC_PRESET,
          default_color_name: null,
          default_color_hex: null,
          allow_custom_color: false,
          sort_order: 1,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ],
      [
        2,
        {
          id: 2,
          slug: 'hoodie-fleece',
          name: 'Hoodie Fleece',
          description: null,
          base_price: 160000,
          weight_gram: 600,
          image_path: null,
          mockup_template: null,
          category_id: null,
          collection_id: null,
          color_mode: MODEL_COLOR_MODE.FABRIC_PRESET,
          default_color_name: null,
          default_color_hex: null,
          allow_custom_color: false,
          sort_order: 2,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ],
    ]);
    cartRows = [];
    savedAddresses = [];
    orders = [];
    orderItems = [];
    payments = [];
    statusHistory = [];
    settingRows = [
      {
        setting_key: 'store_name',
        setting_value: 'YNG Apparel',
        description: null,
        updated_at: now,
      },
      {
        setting_key: 'admin_whatsapp',
        setting_value: '6281200000001',
        description: null,
        updated_at: now,
      },
      { setting_key: 'dp_percent', setting_value: '50', description: null, updated_at: now },
      { setting_key: 'dp_min_qty', setting_value: '10', description: null, updated_at: now },
      {
        setting_key: 'shipping_config',
        setting_value: '{}',
        shipping_config: shippingConfigState,
        description: null,
        updated_at: now,
      },
    ];
  }

  function addCartItem(userId: number, modelId: number, qty: number): CartItemRow {
    const row: CartItemRow = {
      id: nextSeq++,
      cart_item_uuid: crypto.randomUUID(),
      user_id: userId,
      model_id: modelId,
      fabric_id: 10,
      config: {
        isCustomColor: false,
        fabricColorId: 100,
        colorName: null,
        colorHex: null,
        sizes: [{ sizeId: 1, qty }],
        prints: [],
        productionNotes: null,
      },
      config_version: 1,
      created_at: now,
      updated_at: now,
    };
    cartRows.push(row);
    return row;
  }

  function addAddress(userId: number, provinceName: string) {
    const rec = {
      address_uuid: crypto.randomUUID(),
      user_id: userId,
      recipient_name: 'Rafi',
      recipient_whatsapp: '6281122334455',
      province_name: provinceName,
      city_name: 'Jakarta Selatan',
      district_name: 'Kebayoran Baru',
      postal_code: '12110',
      full_address: 'Jl. Kemang Raya No. 8',
    };
    savedAddresses.push(rec);
    return rec;
  }

  beforeAll(async () => {
    resetState();

    const catalogRepo = {
      async loadPricingReferenceData(_lookup: PricingLookupIds): Promise<PricingReferenceData> {
        return {
          modelsById: modelsMap,
          fabricsById: fabrics,
          compatibleModelFabrics: new Set(['1:10', '2:10']),
          fabricColorsById: fabricColors,
          sizesById: sizes,
          printSizesById: printSizes,
          dpMinQty: 10,
          dpPercent: 50,
        };
      },
      async listActivePaymentAccounts(): Promise<PaymentAccountRow[]> {
        return paymentAccounts;
      },
    };

    const orderRepo: OrderRepository = {
      async createWebsiteOrderAtomic({
        userId,
        idempotencyKey,
        payload,
        authoritativeShipping,
        catalogRepo: repo,
      }) {
        const uniqueUuids = [...new Set(payload.cartItemUuids)];
        const selected = cartRows.filter(
          (c) => c.user_id === userId && uniqueUuids.includes(c.cart_item_uuid)
        );
        if (selected.length !== uniqueUuids.length) {
          throw new AppError('Item keranjang tidak ditemukan.', 404);
        }

        const refData = await repo.loadPricingReferenceData({
          modelIds: selected.map((c) => c.model_id),
          fabricIds: selected.map((c) => c.fabric_id),
          fabricColorIds: [],
          sizeIds: [1],
          printSizeIds: [],
        });

        const quote = calculateQuoteFromReferenceData(
          {
            items: selected.map((row) => ({
              modelId: row.model_id,
              fabricId: row.fabric_id,
              isCustomColor: row.config.isCustomColor,
              fabricColorId: row.config.fabricColorId,
              colorName: row.config.colorName,
              colorHex: row.config.colorHex,
              sizes: row.config.sizes,
              prints: [],
            })),
          },
          refData
        );

        const resolved = authoritativeShipping!;
        const paymentReq = resolveInitialPaymentRequirement(quote, payload.paymentScheme);
        const shippingFee = resolved.shippingFee;
        const grandTotal = quote.subtotalAmount + shippingFee;
        const dpRequiredAmount =
          paymentReq.paymentScheme === PAYMENT_SCHEME.FULL
            ? grandTotal
            : paymentReq.dpRequiredAmount;

        const orderId = nextSeq++;
        const transactionUuid = crypto.randomUUID();
        const addr =
          resolved.fulfillmentType === FULFILLMENT_TYPE.SHIP && payload.addressUuid
            ? savedAddresses.find(
                (a) => a.address_uuid === payload.addressUuid && a.user_id === userId
              )
            : null;

        orders.push({
          id: orderId,
          transaction_uuid: transactionUuid,
          order_code: generateOrderCode(),
          user_id: userId,
          source: ORDER_SOURCE.WEBSITE,
          idempotency_key: idempotencyKey,
          customer_name: addr?.recipient_name ?? payload.address?.recipientName ?? 'Customer',
          customer_whatsapp: '6281234567890',
          fulfillment_type: resolved.fulfillmentType,
          shipping_method: resolved.shippingMethod,
          province_name: addr?.province_name ?? payload.address?.provinceName ?? null,
          city_name: addr?.city_name ?? payload.address?.cityName ?? null,
          district_name: addr?.district_name ?? payload.address?.districtName ?? null,
          postal_code: addr?.postal_code ?? payload.address?.postalCode ?? null,
          full_address: addr?.full_address ?? payload.address?.fullAddress ?? null,
          total_qty: quote.totalQty,
          total_weight_gram: resolved.totalWeightGram,
          dp_min_qty_snapshot: quote.dpMinQty,
          is_dp_eligible: quote.dpEligible,
          payment_scheme: paymentReq.paymentScheme,
          dp_percent_snapshot: paymentReq.dpPercentSnapshot,
          subtotal_amount: quote.subtotalAmount,
          discount_amount: 0,
          discount_note: null,
          shipping_cost: shippingFee,
          grand_total: grandTotal,
          dp_required_amount: dpRequiredAmount,
          remaining_balance: grandTotal,
          refunded_amount: 0,
          production_status: PRODUCTION_STATUS.NEW_ORDER,
          design_status: DESIGN_STATUS.PENDING,
          design_review_notes: null,
          admin_notes: null,
          estimated_finish_date: null,
          shipping_courier: resolved.courierCode,
          shipping_service: resolved.shippingService,
          shipping_etd: resolved.shippingEtd,
          tracking_receipt_number: null,
          shipped_at: null,
          payment_due_at: now,
          cancelled_reason: null,
          cancelled_at: null,
          completed_at: null,
          cancel_request_status: 'NONE',
          cancel_request_reason: null,
          cancel_request_refund_info: null,
          cancel_requested_at: null,
          cancel_request_resolved_at: null,
          cancel_request_admin_note: null,
          created_at: now,
          updated_at: now,
        });

        for (const breakdown of quote.items) {
          orderItems.push({
            id: nextSeq++,
            order_id: orderId,
            model_id: breakdown.modelId,
            fabric_id: breakdown.fabricId,
            model_name: breakdown.modelName,
            fabric_name: breakdown.fabricName,
            fabric_color_id: breakdown.fabricColorId,
            is_custom_color: breakdown.isCustomColor,
            color_name: breakdown.colorName,
            color_hex: breakdown.colorHex,
            needs_design_help: false,
            production_notes: null,
            locked_base_price: breakdown.basePrice,
            locked_fabric_price: breakdown.fabricAdditionalPrice,
            item_qty: breakdown.itemQty,
            line_subtotal: breakdown.lineSubtotal,
          });
        }

        const initialStage =
          paymentReq.paymentScheme === PAYMENT_SCHEME.DP ? PAYMENT_STAGE.DP : PAYMENT_STAGE.FULL;
        payments.push({
          id: nextSeq++,
          payment_uuid: crypto.randomUUID(),
          order_id: orderId,
          payment_stage: initialStage,
          payment_method: null,
          payment_account_id: null,
          amount: dpRequiredAmount,
          proof_image_path: null,
          status: PAYMENT_STATUS.PENDING,
          rejection_reason: null,
          proof_uploaded_at: null,
          verified_at: null,
          created_at: now,
        });
        if (paymentReq.paymentScheme === PAYMENT_SCHEME.DP) {
          payments.push({
            id: nextSeq++,
            payment_uuid: crypto.randomUUID(),
            order_id: orderId,
            payment_stage: PAYMENT_STAGE.SETTLEMENT,
            payment_method: null,
            payment_account_id: null,
            amount: grandTotal - dpRequiredAmount,
            proof_image_path: null,
            status: PAYMENT_STATUS.PENDING,
            rejection_reason: null,
            proof_uploaded_at: null,
            verified_at: null,
            created_at: now,
          });
        }

        cartRows = cartRows.filter(
          (c) => !(c.user_id === userId && uniqueUuids.includes(c.cart_item_uuid))
        );
        return { transactionUuid, deduplicated: false };
      },

      async listOrdersByUser() {
        return { rows: [], total: 0 };
      },

      async findOrderDetailByUuid(transactionUuid, userId): Promise<OrderDetailRecord | null> {
        const order = orders.find(
          (o) =>
            o.transaction_uuid === transactionUuid && (userId === undefined || o.user_id === userId)
        );
        if (!order) return null;
        return {
          order,
          items: orderItems.filter((i) => i.order_id === order.id),
          itemSizes: [],
          itemPrints: [],
          payments: payments.filter((p) => p.order_id === order.id),
          qcPhotos: [],
          statusHistory: statusHistory.filter((h) => h.order_id === order.id),
        };
      },

      async findOrderPaymentsByTransactionUuid() {
        return null;
      },
      async uploadPaymentProofAtomic() {
        return null;
      },
      async customerCancelOrderAtomic() {
        return null;
      },
    };

    const masterRepoMock = {
      async listSettings() {
        return settingRows;
      },
      async updateSettingsAtomically(
        buildUpdates: (
          current: AppSettingRow[]
        ) => Array<{ key: string; value: string; shippingConfig?: ShippingConfigDto }>
      ) {
        const updates = buildUpdates(settingRows);
        for (const u of updates) {
          if (u.key === 'shipping_config' && u.shippingConfig) {
            shippingConfigState = u.shippingConfig;
            const existing = settingRows.find((r) => r.setting_key === 'shipping_config');
            if (existing) {
              existing.shipping_config = u.shippingConfig;
              existing.updated_at = now;
            }
          }
        }
        return settingRows;
      },
    } as unknown as MasterRepository;

    const adminMasterService = createAdminMasterService({
      masterRepo: masterRepoMock,
      catalogStorage: {
        upload: async () => ({ id: '1', path: 'ok', fullPath: 'ok' }),
        remove: async () => [],
      },
      getPublicCatalogUrl: () => null,
    });

    const orderService = createOrderService({
      orderRepo,
      catalogRepo,
      shippingService: shippingSvc,
      storage: {
        upload: async () => ({ id: '1', path: 'ok', fullPath: 'ok' }),
        download: async () => Buffer.from(''),
        move: async () => ({ message: 'ok' }),
        remove: async () => [],
        getSignedUrl: async () => null,
      },
      getPublicCatalogUrl: () => null,
      telegram: {
        notifyNewOrder: async () => ({ sent: false, skipped: true }),
        notifyPaymentProofUploaded: async () => ({ sent: false, skipped: true }),
      },
    });

    const built = await createGraphQLTestApp({
      shippingService: shippingSvc,
      orderService,
      adminMasterService,
      findUserByUuid: async (uuid) => {
        if (uuid === ADMIN_UUID) return adminUserRow;
        if (uuid === USER_A_UUID) return userARow;
        if (uuid === USER_B_UUID) return userBRow;
        return null;
      },
    });
    app = built.app;
  });

  beforeEach(() => {
    resetState();
  });

  afterAll(async () => {
    // No external sockets to tear down when using supertest against Express instance
  });

  it('1. menghitung berat total + pembulatan kg ke atas, fallback tabel zona, timeout API eksternal, dan PICKUP Rp 0', async () => {
    // 4 pcs kaos * 250g = 1000g + 150g kemasan = 1150g -> dibulatkan 2 kg
    const weight = calculateOrderWeightGram([{ weightGram: 250, quantity: 4 }], 150);
    expect(weight.itemsWeightGram).toBe(1000);
    expect(weight.totalWeightGram).toBe(1150);
    expect(weight.chargeableWeightKg).toBe(2);

    // Hybrid engine timeout / error API eksternal tetap fallback aman ke ZONE_TABLE
    const timeoutShipping = createShippingService({
      shippingRepo: {
        async getShippingConfig() {
          return { ...shippingConfigState, originCityId: '48' };
        },
        async getCartItemsWeightsForUser() {
          return [];
        },
        async findUserAddressByUuid() {
          return null;
        },
      },
      apiKey: 'dummy-api-key',
      apiTimeoutMs: 50,
      fetchImpl: async () => {
        throw new Error('AbortError: timeout');
      },
    });

    const jktResult = await timeoutShipping.getShippingOptions({
      itemsWeightGram: 1000,
      provinceId: '31',
      districtId: '3174010',
    });

    const pickupOpt = jktResult.options.find((o) => o.method === SHIPPING_METHOD.PICKUP);
    expect(pickupOpt).toBeDefined();
    expect(pickupOpt?.cost).toBe(0);
    expect(pickupOpt?.courierCode).toBe('PICKUP');
    expect(pickupOpt?.serviceCode).toBe('SELF_PICKUP');

    // DKI Jakarta zone regRatePerKg = 22.000 * 2 kg = 44.000 untuk JNE REG
    const jneReg = jktResult.options.find(
      (o) => o.courierCode === 'JNE' && o.serviceCode === 'REG'
    );
    expect(jneReg?.cost).toBe(44_000);
    expect(jneReg?.source).toBe(SHIPPING_RATE_SOURCE.ZONE_TABLE);

    // Provinsi yang belum terdaftar memakai defaultRatePerKg (32.000 * 2 kg = 64.000)
    const unlistedResult = await timeoutShipping.getShippingOptions({
      itemsWeightGram: 1000,
      provinceId: '99',
      provinceName: 'Provinsi Baru',
    });
    const unlistedJne = unlistedResult.options.find(
      (o) => o.courierCode === 'JNE' && o.serviceCode === 'REG'
    );
    expect(unlistedJne?.cost).toBe(64_000);
  });

  it('2. query GraphQL shippingRates menolak Guest (401), isolasi addressUuid (404), dan mengembalikan opsi tarif + Cache-Control: no-store', async () => {
    const query = `
      query ShippingRates($input: ShippingRatesInput!) {
        shippingRates(input: $input) {
          itemsWeightGram
          packagingWeightGram
          totalWeightGram
          chargeableWeightKg
          originLabel
          options {
            method
            courierCode
            serviceCode
            cost
            etd
            source
          }
        }
      }
    `;

    // Guest ditolak 401
    const guestRes = await request(app)
      .post('/graphql')
      .send({ query, variables: { input: {} } });
    expect(guestRes.status).toBe(200);
    expect(guestRes.body.errors[0].extensions).toMatchObject({
      code: 'UNAUTHENTICATED',
      httpStatus: 401,
    });

    const cartA = addCartItem(userARow.id, 1, 4); // 4 * 250g = 1000g -> +150g = 1150g -> 2kg
    const addrA = addAddress(userARow.id, 'DKI Jakarta');
    const addrB = addAddress(userBRow.id, 'Jawa Barat');

    // User A memakai addressUuid milik User B -> 404
    const idorRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query,
        variables: {
          input: { cartItemUuids: [cartA.cart_item_uuid], addressUuid: addrB.address_uuid },
        },
      });
    expect(idorRes.status).toBe(200);
    expect(idorRes.body.errors[0].extensions).toMatchObject({
      code: 'NOT_FOUND',
      httpStatus: 404,
    });

    // Sukses User A
    const okRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query,
        variables: {
          input: { cartItemUuids: [cartA.cart_item_uuid], addressUuid: addrA.address_uuid },
        },
      });
    expect(okRes.status).toBe(200);
    expect(okRes.headers['cache-control']).toBe('no-store');
    const result = okRes.body.data.shippingRates as ShippingCalculationResultDto;
    expect(result.totalWeightGram).toBe(1150);
    expect(result.chargeableWeightKg).toBe(2);
    expect(result.options.some((o) => o.method === SHIPPING_METHOD.PICKUP && o.cost === 0)).toBe(
      true
    );
    const jneReg = result.options.find((o) => o.courierCode === 'JNE' && o.serviceCode === 'REG');
    expect(jneReg?.cost).toBe(44_000);
  });

  it('3. createOrder server-authoritative menyertakan ongkir ke grandTotal (FULL 1x bayar & DP terkunci ke pelunasan) serta menolak layanan tidak valid', async () => {
    const mutation = `
      mutation CreateOrder($input: CreateOrderInput!) {
        createOrder(input: $input) {
          transactionUuid
          shippingMethod
          courierCode
          shippingService
          shippingEtd
          totalWeightGram
          subtotalAmount
          shippingFee
          grandTotal
          dpRequiredAmount
          remainingBalance
          payments {
            paymentStage
            amount
          }
        }
      }
    `;

    const cartFull = addCartItem(userARow.id, 1, 4); // 4 * (75k+5k) = 320.000; berat 1150g -> 2kg
    const addrA = addAddress(userARow.id, 'DKI Jakarta'); // JNE REG = 2 * 22k = 44.000

    // Layanan tidak valid -> 400
    const badServiceRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query: mutation,
        variables: {
          input: {
            cartItemUuids: [cartFull.cart_item_uuid],
            shippingMethod: SHIPPING_METHOD.COURIER,
            courierCode: 'JNE',
            serviceCode: 'KARGO_FIKTIF',
            addressUuid: addrA.address_uuid,
            paymentScheme: PAYMENT_SCHEME.FULL,
          },
        },
      });
    expect(badServiceRes.status).toBe(200);
    expect(badServiceRes.body.errors[0].extensions.httpStatus).toBe(400);

    // COURIER tanpa alamat -> 400
    const missingAddrRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query: mutation,
        variables: {
          input: {
            cartItemUuids: [cartFull.cart_item_uuid],
            shippingMethod: SHIPPING_METHOD.COURIER,
            courierCode: 'JNE',
            serviceCode: 'REG',
            paymentScheme: PAYMENT_SCHEME.FULL,
          },
        },
      });
    expect(missingAddrRes.status).toBe(200);
    expect(missingAddrRes.body.errors[0].extensions.httpStatus).toBe(400);

    // Skema FULL 1x bayar: subtotal 320.000 + ongkir 44.000 = 364.000 dalam 1 payment FULL
    const fullRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query: mutation,
        variables: {
          input: {
            cartItemUuids: [cartFull.cart_item_uuid],
            shippingMethod: SHIPPING_METHOD.COURIER,
            courierCode: 'JNE',
            serviceCode: 'REG',
            addressUuid: addrA.address_uuid,
            paymentScheme: PAYMENT_SCHEME.FULL,
          },
        },
      });
    expect(fullRes.status).toBe(200);
    const fullOrder = fullRes.body.data.createOrder as OrderDetailDto;
    expect(fullOrder.shippingMethod).toBe(SHIPPING_METHOD.COURIER);
    expect(fullOrder.courierCode).toBe('JNE');
    expect(fullOrder.shippingService).toBe('REG');
    expect(fullOrder.shippingEtd).toBe('2-3 hari');
    expect(fullOrder.totalWeightGram).toBe(1150);
    expect(fullOrder.subtotalAmount).toBe(320_000);
    expect(fullOrder.shippingFee).toBe(44_000);
    expect(fullOrder.grandTotal).toBe(364_000);
    expect(fullOrder.dpRequiredAmount).toBe(364_000);
    expect(fullOrder.payments).toHaveLength(1);
    expect(fullOrder.payments[0]).toMatchObject({
      paymentStage: PAYMENT_STAGE.FULL,
      amount: 364_000,
    });

    // Skema DP (10 pcs Hoodie = 10 * 165k = 1.650.000; 10 * 600g + 150g = 6.150g -> 7 kg; JNE REG Jakarta 7 * 22k = 154.000)
    const cartDp = addCartItem(userARow.id, 2, 10);
    const dpRes = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query: mutation,
        variables: {
          input: {
            cartItemUuids: [cartDp.cart_item_uuid],
            shippingMethod: SHIPPING_METHOD.COURIER,
            courierCode: 'JNE',
            serviceCode: 'REG',
            addressUuid: addrA.address_uuid,
            paymentScheme: PAYMENT_SCHEME.DP,
          },
        },
      });
    expect(dpRes.status).toBe(200);
    const dpOrder = dpRes.body.data.createOrder as OrderDetailDto;
    expect(dpOrder.totalWeightGram).toBe(6150);
    expect(dpOrder.subtotalAmount).toBe(1_650_000);
    expect(dpOrder.shippingFee).toBe(154_000);
    expect(dpOrder.grandTotal).toBe(1_804_000);
    // DP 50% produk = 825.000; Pelunasan terkunci = 1.804.000 - 825.000 = 979.000 (sudah termasuk ongkir!)
    expect(dpOrder.dpRequiredAmount).toBe(825_000);
    expect(dpOrder.payments).toEqual([
      { paymentStage: PAYMENT_STAGE.DP, amount: 825_000 },
      { paymentStage: PAYMENT_STAGE.SETTLEMENT, amount: 979_000 },
    ]);
  });

  it('4. createOrder dengan shippingMethod PICKUP berhasil tanpa alamat dan mengunci ongkir Rp 0', async () => {
    const cartPickup = addCartItem(userARow.id, 1, 2);
    const mutation = `
      mutation CreatePickupOrder($input: CreateOrderInput!) {
        createOrder(input: $input) {
          fulfillmentType
          shippingMethod
          courierCode
          shippingService
          shippingEtd
          totalWeightGram
          shippingFee
          grandTotal
        }
      }
    `;

    const res = await request(app)
      .post('/graphql')
      .set('Cookie', userACookie)
      .send({
        query: mutation,
        variables: {
          input: {
            cartItemUuids: [cartPickup.cart_item_uuid],
            shippingMethod: SHIPPING_METHOD.PICKUP,
            paymentScheme: PAYMENT_SCHEME.FULL,
          } satisfies CreateOrderRequestDto,
        },
      });

    expect(res.status).toBe(200);
    const order = res.body.data.createOrder as OrderDetailDto;
    expect(order.fulfillmentType).toBe(FULFILLMENT_TYPE.PICKUP);
    expect(order.shippingMethod).toBe(SHIPPING_METHOD.PICKUP);
    expect(order.courierCode).toBe('PICKUP');
    expect(order.shippingService).toBe('SELF_PICKUP');
    expect(order.shippingEtd).toBe('Siap diambil setelah QC selesai');
    expect(order.totalWeightGram).toBe(650);
    expect(order.shippingFee).toBe(0);
    expect(order.grandTotal).toBe(160_000);
  });

  it('5. updateAdminSettings memvalidasi dan menyimpan shippingConfig secara ketat lewat Zod', async () => {
    const mutation = `
      mutation UpdateShippingSettings($input: UpdateAdminSettingsInput!) {
        updateAdminSettings(input: $input) {
          shippingConfig {
            originLabel
            originCityId
            packagingWeightGram
            enablePickup
            pickupAddress
            pickupHours
            defaultRatePerKg
            zoneRates {
              provinceId
              provinceName
              regRatePerKg
              expressRatePerKg
              etdReg
              etdExpress
            }
          }
        }
      }
    `;

    // Express lebih murah dari reguler -> ditolak 400
    const badRes = await request(app)
      .post('/graphql')
      .set('Cookie', adminCookie)
      .send({
        query: mutation,
        variables: {
          input: {
            shippingConfig: {
              ...DEFAULT_SHIPPING_CONFIG,
              zoneRates: [
                {
                  provinceId: '31',
                  provinceName: 'DKI Jakarta',
                  regRatePerKg: 30_000,
                  expressRatePerKg: 20_000,
                  etdReg: '2-3 hari',
                  etdExpress: '1 hari',
                },
              ],
            },
          },
        },
      });
    expect(badRes.status).toBe(200);
    expect(badRes.body.errors[0].extensions.httpStatus).toBe(400);

    // Valid update -> 200 & tersimpan
    const nextConfig: ShippingConfigDto = {
      originLabel: 'Workshop Batam Center',
      originCityId: '48',
      packagingWeightGram: 200,
      enablePickup: true,
      pickupAddress: 'Ruko Mega Legenda, Batam',
      pickupHours: 'Senin - Sabtu 09.00 - 17.00',
      defaultRatePerKg: 35_000,
      zoneRates: [
        {
          provinceId: '31',
          provinceName: 'DKI Jakarta',
          regRatePerKg: 25_000,
          expressRatePerKg: 40_000,
          etdReg: '2-3 hari',
          etdExpress: '1 hari',
        },
      ],
    };

    const okRes = await request(app)
      .post('/graphql')
      .set('Cookie', adminCookie)
      .send({
        query: mutation,
        variables: {
          input: {
            shippingConfig: nextConfig,
          },
        },
      });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.updateAdminSettings.shippingConfig).toEqual(nextConfig);
    expect(shippingConfigState).toEqual(nextConfig);
  });
});

// Keep unused type references satisfied under noUnusedLocals if needed
export type _Batch1Coverage = {
  settingsMap?: AppSettingsMapDto;
  garmentModel?: GarmentModelDto;
};
