import { randomUUID } from 'node:crypto';
import {
  CANCEL_REQUEST_STATUS,
  CANCELLATION_ELIGIBILITY,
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
  USER_ROLE,
  type CancelRequestStatus,
  type CartItemConfigDto,
  type CreateUserAddressDto,
  type CustomerCancelAction,
  type OrderDetailDto,
  type OrderPaymentsResponseDto,
  type OrderSummaryDto,
  type PaymentMethod,
  type ProductionStatus,
  type TrackerOrderDto,
  type UpdateProfileRequestDto,
  type UpdateUserAddressDto,
  type UserAddressDto,
  type UserRole,
  type WishlistItemDto,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AccountRepository, UserAddressRow } from '../src/models/accountModel.js';
import type { CartItemRow, CartRepository } from '../src/models/cartModel.js';
import type {
  CatalogRepository,
  PricingLookupIds,
  PricingReferenceData,
} from '../src/models/catalogModel.js';
import type {
  FabricColorRow,
  FabricRow,
  GarmentModelRow,
  PaymentAccountRow,
  PrintSizeRow,
  SizeRow,
} from '../src/models/masterModel.js';
import type {
  OrderDetailRecord,
  OrderItemPrintRow,
  OrderItemRow,
  OrderItemSizeRow,
  OrderPaymentRow,
  OrderQcPhotoRow,
  OrderRepository,
  OrderRow,
  OrderStatusHistoryRow,
  OrderSummaryRow,
  TrackerRepository,
} from '../src/models/orderModel.js';
import type { RegionRepository } from '../src/models/regionModel.js';
import type {
  ActiveWishlistTargetRow,
  WishlistFabricRow,
  WishlistModelRow,
  WishlistRepository,
} from '../src/models/wishlistModel.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { BCRYPT_SALT_ROUNDS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { createGraphQLTestApp } = await import('../src/graphql/index.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { AppError } = await import('../src/middleware/errorHandler.js');
const { createAccountService } = await import('../src/services/accountService.js');
const { createCartService } = await import('../src/services/cartService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createRegionService } = await import('../src/services/regionService.js');
const { createTrackerService } = await import('../src/services/trackerService.js');
const { createWishlistService } = await import('../src/services/wishlistService.js');

interface StoredUser extends AuthDbUserWithPasswordRow {
  role: UserRole;
}

function getSetCookies(res: request.Response): string[] {
  const header = res.headers['set-cookie'];
  if (!header) return [];
  return Array.isArray(header) ? header : [String(header)];
}

describe('GraphQL & Apollo Server — Gelombang 2 (Alur Pelanggan & Live Tracker)', () => {
  const ADMIN_UUID = '11111111-1111-4111-8111-111111111111';
  const USER_A_UUID = '22222222-2222-4222-8222-222222222222';
  const USER_B_UUID = '33333333-3333-4333-8333-333333333333';

  let app: Express;
  let stopApp: () => Promise<void>;
  let usersById: Map<number, StoredUser>;
  let addressesByUuid: Map<string, UserAddressRow>;
  let wishlistModelIdsByUser: Map<number, number[]>;
  let cartRowsByUuid: Map<string, CartItemRow>;
  let ordersByUuid: Map<string, OrderDetailRecord>;
  let modelsStore: GarmentModelRow[];
  let passwordHash: string;
  let adminCookie: string;
  let userACookie: string;
  let userBCookie: string;
  let trackerHitCount = 0;

  function buildOrderSummaryRow(record: OrderDetailRecord): OrderSummaryRow {
    const o = record.order;
    const initialPayment = record.payments[0] ?? null;
    const verifiedPaid = record.payments
      .filter((p) => p.status === PAYMENT_STATUS.VERIFIED)
      .reduce((sum, p) => sum + p.amount, 0);
    const hasPendingProof = record.payments.some(
      (p) => p.status === PAYMENT_STATUS.PENDING && Boolean(p.proof_image_path)
    );
    const primaryItem = record.items[0];
    const matchedModel = primaryItem
      ? modelsStore.find((m) => m.id === primaryItem.model_id)
      : undefined;

    return {
      transaction_uuid: o.transaction_uuid,
      order_code: o.order_code,
      fulfillment_type: o.fulfillment_type,
      total_qty: o.total_qty,
      primary_item_name: primaryItem?.model_name ?? null,
      primary_item_image_path: matchedModel?.image_path ?? null,
      item_count: record.items.length,
      payment_scheme: o.payment_scheme,
      dp_percent_snapshot: o.dp_percent_snapshot,
      grand_total: o.grand_total,
      dp_required_amount: o.dp_required_amount,
      remaining_balance: o.remaining_balance,
      production_status: o.production_status,
      design_status: o.design_status,
      initial_payment_status: initialPayment?.status ?? null,
      initial_payment_has_proof: Boolean(initialPayment?.proof_image_path),
      has_pending_proof: hasPendingProof,
      verified_paid_amount: verifiedPaid,
      cancel_request_status: o.cancel_request_status,
      cancel_request_reason: o.cancel_request_reason,
      cancel_request_refund_info: o.cancel_request_refund_info,
      cancel_requested_at: o.cancel_requested_at,
      cancel_request_resolved_at: o.cancel_request_resolved_at,
      cancel_request_admin_note: o.cancel_request_admin_note,
      payment_due_at: o.payment_due_at,
      created_at: o.created_at,
    };
  }

  beforeAll(async () => {
    passwordHash = await bcrypt.hash('Rahasia123!', BCRYPT_SALT_ROUNDS);
    usersById = new Map();
    addressesByUuid = new Map();
    wishlistModelIdsByUser = new Map();
    cartRowsByUuid = new Map();
    ordersByUuid = new Map();

    const now = '2026-12-01T10:00:00.000Z';

    modelsStore = [
      {
        id: 1,
        slug: 'kaos-heavyweight',
        name: 'Kaos Heavyweight',
        description: 'Kaos boxy 24s',
        base_price: 75000,
        image_path: 'models/kaos-heavyweight.jpg',
        mockup_template: 'tee-short',
        category_id: null,
        collection_id: null,
        color_mode: MODEL_COLOR_MODE.FABRIC_PRESET,
        default_color_name: null,
        default_color_hex: null,
        allow_custom_color: true,
        sort_order: 1,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        slug: 'hoodie-boxy',
        name: 'Hoodie Boxy',
        description: 'Hoodie fleece 280',
        base_price: 165000,
        image_path: 'models/hoodie-boxy.jpg',
        mockup_template: 'hoodie',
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
    ];

    const fabrics: FabricRow[] = [
      {
        id: 1,
        code: 'CC24S',
        name: 'Cotton Combed 24s',
        description: 'Nyaman',
        gsm_weight: 185,
        thickness_level: 3,
        comfort_level: 5,
        additional_price: 5000,
        image_path: null,
        macro_image_path: null,
        sort_order: 1,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ];

    const fabricColors: FabricColorRow[] = [
      {
        id: 1,
        fabric_id: 1,
        color_name: 'Jet Black',
        color_hex: '#111111',
        sort_order: 1,
        is_active: true,
      },
    ];

    const sizes: SizeRow[] = [
      { id: 1, code: 'M', sort_order: 1, extra_charge: 0, is_active: true },
      { id: 2, code: 'XXL', sort_order: 2, extra_charge: 15000, is_active: true },
    ];

    const printSizes: PrintSizeRow[] = [
      {
        id: 1,
        code: 'A4',
        name: 'Sablon A4',
        dimensions_cm: '21 x 29.7 cm',
        width_cm: 21,
        height_cm: 29.7,
        price_per_spot: 25000,
        sort_order: 1,
        is_active: true,
      },
    ];

    const paymentAccounts: PaymentAccountRow[] = [
      {
        id: 1,
        method: PAYMENT_METHOD.BANK_TRANSFER,
        provider_name: 'BCA',
        account_number: '1234567890',
        account_holder: 'YNG APPAREL',
        qr_image_path: null,
        instructions: 'Transfer sesuai tagihan.',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ];

    const findUserByUuid = async (uuid: string): Promise<AuthDbUserRow | null> => {
      for (const u of usersById.values()) {
        if (u.user_uuid === uuid) {
          return {
            id: u.id,
            user_uuid: u.user_uuid,
            role: u.role,
            full_name: u.full_name,
            email: u.email,
            whatsapp: u.whatsapp,
            is_active: u.is_active,
            token_version: u.token_version,
          };
        }
      }
      return null;
    };

    let nextAddrId = 1;
    const accountRepo: AccountRepository = {
      async findUserWithPasswordById(userId) {
        return usersById.get(userId) ?? null;
      },
      async updateUserProfile(userId, patch: UpdateProfileRequestDto) {
        const user = usersById.get(userId);
        if (!user || !user.is_active) return null;
        if (patch.fullName !== undefined) user.full_name = patch.fullName;
        if (patch.whatsapp !== undefined) user.whatsapp = patch.whatsapp;
        return {
          id: user.id,
          user_uuid: user.user_uuid,
          role: user.role,
          full_name: user.full_name,
          email: user.email,
          whatsapp: user.whatsapp,
          is_active: user.is_active,
          token_version: user.token_version,
        };
      },
      async countActiveOrdersByUser() {
        return 0;
      },
      async deactivateCustomerAccount(userId) {
        const user = usersById.get(userId);
        if (!user || !user.is_active || user.role !== USER_ROLE.USER) return false;
        user.is_active = false;
        user.token_version += 1;
        return true;
      },
      async listAddressesByUser(userId) {
        return Array.from(addressesByUuid.values()).filter((a) => a.user_id === userId);
      },
      async createAddressAtomic(userId, input: CreateUserAddressDto, maxAddresses) {
        const existing = Array.from(addressesByUuid.values()).filter((a) => a.user_id === userId);
        if (existing.length >= maxAddresses) {
          throw new AppError(`Maksimal ${maxAddresses} alamat tersimpan.`, 400);
        }
        const isDefault = existing.length === 0 || Boolean(input.isDefault);
        if (isDefault) {
          for (const addr of existing) addr.is_default = false;
        }
        const row: UserAddressRow = {
          id: nextAddrId++,
          address_uuid: randomUUID(),
          user_id: userId,
          label: input.label,
          recipient_name: input.recipientName,
          recipient_whatsapp: input.recipientWhatsapp,
          province_name: input.provinceName,
          city_name: input.cityName,
          district_name: input.districtName,
          postal_code: input.postalCode,
          full_address: input.fullAddress,
          is_default: isDefault,
          created_at: now,
          updated_at: now,
        };
        addressesByUuid.set(row.address_uuid, row);
        return row;
      },
      async updateAddressAtomic(userId, addressUuid, patch: UpdateUserAddressDto) {
        const row = addressesByUuid.get(addressUuid);
        if (!row || row.user_id !== userId) return null;
        if (patch.label !== undefined) row.label = patch.label;
        if (patch.recipientName !== undefined) row.recipient_name = patch.recipientName;
        if (patch.recipientWhatsapp !== undefined) row.recipient_whatsapp = patch.recipientWhatsapp;
        if (patch.provinceName !== undefined) row.province_name = patch.provinceName;
        if (patch.cityName !== undefined) row.city_name = patch.cityName;
        if (patch.districtName !== undefined) row.district_name = patch.districtName;
        if (patch.postalCode !== undefined) row.postal_code = patch.postalCode;
        if (patch.fullAddress !== undefined) row.full_address = patch.fullAddress;
        if (patch.isDefault === true) {
          for (const addr of addressesByUuid.values()) {
            if (addr.user_id === userId) addr.is_default = false;
          }
          row.is_default = true;
        }
        return row;
      },
      async deleteAddressAtomic(userId, addressUuid) {
        const row = addressesByUuid.get(addressUuid);
        if (!row || row.user_id !== userId) return false;
        addressesByUuid.delete(addressUuid);
        return true;
      },
    };

    const regionRepo: RegionRepository = {
      fetchProvinces: async () => [{ id: '21', name: 'KEPULAUAN RIAU' }],
      fetchRegencies: async (provinceId) =>
        provinceId === '21' ? [{ id: '2171', name: 'KOTA BATAM' }] : [],
      fetchDistricts: async (regencyId) =>
        regencyId === '2171' ? [{ id: '2171010', name: 'BATAM KOTA' }] : [],
    };

    const wishlistRepo: WishlistRepository = {
      async listActiveByUser(userId) {
        const savedIds = wishlistModelIdsByUser.get(userId) ?? [];
        const items: WishlistModelRow[] = savedIds
          .map((id) => modelsStore.find((m) => m.id === id && m.is_active))
          .filter((m): m is GarmentModelRow => Boolean(m))
          .map((m) => ({
            garment_model_id: m.id,
            slug: m.slug,
            name: m.name,
            description: m.description,
            base_price: m.base_price,
            image_path: m.image_path,
            created_at: now,
          }));
        const fabricsByModel = new Map<number, WishlistFabricRow[]>();
        for (const item of items) {
          fabricsByModel.set(item.garment_model_id, [
            {
              model_id: item.garment_model_id,
              id: fabrics[0].id,
              code: fabrics[0].code,
              name: fabrics[0].name,
              additional_price: fabrics[0].additional_price,
            },
          ]);
        }
        return { items, fabricsByModel };
      },
      async findActiveModel(input): Promise<ActiveWishlistTargetRow | null> {
        const found = modelsStore.find(
          (m) =>
            m.is_active &&
            ((input.modelSlug && m.slug === input.modelSlug) ||
              (input.garmentModelId !== undefined && m.id === input.garmentModelId))
        );
        return found ? { id: found.id, slug: found.slug } : null;
      },
      async addModel(userId, garmentModelId) {
        const list = wishlistModelIdsByUser.get(userId) ?? [];
        if (!list.includes(garmentModelId)) {
          wishlistModelIdsByUser.set(userId, [garmentModelId, ...list]);
        }
      },
      async removeModelBySlug(userId, modelSlug) {
        const target = modelsStore.find((m) => m.slug === modelSlug);
        if (!target) return false;
        const list = wishlistModelIdsByUser.get(userId) ?? [];
        wishlistModelIdsByUser.set(
          userId,
          list.filter((id) => id !== target.id)
        );
        return true;
      },
      async mergeModelSlugs(userId, modelSlugs) {
        const list = [...(wishlistModelIdsByUser.get(userId) ?? [])];
        for (const slug of modelSlugs) {
          const target = modelsStore.find((m) => m.is_active && m.slug === slug);
          if (target && !list.includes(target.id)) {
            list.push(target.id);
          }
        }
        wishlistModelIdsByUser.set(userId, list);
      },
    };

    const catalogRepo: Pick<
      CatalogRepository,
      'loadPricingReferenceData' | 'listActivePaymentAccounts'
    > = {
      async listActivePaymentAccounts() {
        return paymentAccounts;
      },
      async loadPricingReferenceData(_ids: PricingLookupIds): Promise<PricingReferenceData> {
        return {
          modelsById: new Map(modelsStore.map((m) => [m.id, m])),
          fabricsById: new Map(fabrics.map((f) => [f.id, f])),
          compatibleModelFabrics: new Set(['1:1', '2:1']),
          fabricColorsById: new Map(fabricColors.map((c) => [c.id, c])),
          colorVariantsByModelId: new Map(),
          sizesById: new Map(sizes.map((s) => [s.id, s])),
          printSizesById: new Map(printSizes.map((p) => [p.id, p])),
          dpMinQty: 12,
          dpPercent: 70,
        };
      },
    };

    let nextCartId = 1;
    const cartRepo: CartRepository = {
      async listByUser(userId) {
        return Array.from(cartRowsByUuid.values()).filter((r) => r.user_id === userId);
      },
      async findByUuidAndUser(userId, cartItemUuid) {
        const row = cartRowsByUuid.get(cartItemUuid);
        return row && row.user_id === userId ? row : null;
      },
      async createAtomic(input) {
        const existing = Array.from(cartRowsByUuid.values()).filter(
          (r) => r.user_id === input.userId
        );
        if (existing.length >= input.maxItems) {
          throw new AppError(`Keranjang maksimal ${input.maxItems} item.`, 400);
        }
        const row: CartItemRow = {
          id: nextCartId++,
          cart_item_uuid: randomUUID(),
          user_id: input.userId,
          model_id: input.modelId,
          fabric_id: input.fabricId,
          config: input.config as CartItemConfigDto,
          config_version: 1,
          created_at: now,
          updated_at: now,
        };
        cartRowsByUuid.set(row.cart_item_uuid, row);
        return row;
      },
      async updateAtomic(input) {
        const row = cartRowsByUuid.get(input.cartItemUuid);
        if (!row || row.user_id !== input.userId) return null;
        const previousConfig = row.config;
        row.model_id = input.modelId;
        row.fabric_id = input.fabricId;
        row.config = input.config;
        row.config_version += 1;
        row.updated_at = new Date().toISOString();
        const otherCartItems = Array.from(cartRowsByUuid.values()).filter(
          (r) => r.user_id === input.userId && r.cart_item_uuid !== row.cart_item_uuid
        );
        return { updated: row, previousConfig, otherCartItems };
      },
      async deleteAtomic(userId, cartItemUuid) {
        const row = cartRowsByUuid.get(cartItemUuid);
        if (!row || row.user_id !== userId) return null;
        cartRowsByUuid.delete(cartItemUuid);
        const remainingCartItems = Array.from(cartRowsByUuid.values()).filter(
          (r) => r.user_id === userId
        );
        return { deleted: row, remainingCartItems };
      },
    };

    let nextOrderId = 100;
    const orderRepo: OrderRepository & TrackerRepository = {
      async createWebsiteOrderAtomic(input) {
        if (input.idempotencyKey) {
          for (const rec of ordersByUuid.values()) {
            if (
              rec.order.user_id === input.userId &&
              rec.order.idempotency_key === input.idempotencyKey
            ) {
              return { transactionUuid: rec.order.transaction_uuid, deduplicated: true };
            }
          }
        }

        const selectedRows = input.payload.cartItemUuids
          .map((uuid) => cartRowsByUuid.get(uuid))
          .filter((r): r is CartItemRow => Boolean(r && r.user_id === input.userId));
        if (selectedRows.length !== input.payload.cartItemUuids.length) {
          throw new AppError('Sebagian item keranjang tidak ditemukan.', 404);
        }

        const user = usersById.get(input.userId)!;
        const txUuid = randomUUID();
        const orderId = nextOrderId++;
        const firstRow = selectedRows[0];
        const model = modelsStore.find((m) => m.id === firstRow.model_id)!;
        const totalQty = selectedRows.reduce(
          (sum, r) => sum + r.config.sizes.reduce((sSum, s) => sSum + s.qty, 0),
          0
        );
        const subtotal = totalQty * (model.base_price + fabrics[0].additional_price);
        const isDp = input.payload.paymentScheme === PAYMENT_SCHEME.DP;
        if (isDp && totalQty < 12) {
          throw new AppError('Total kuantitas belum memenuhi minimal syarat DP.', 400);
        }
        const dpRequired = isDp ? Math.round((subtotal * 70) / 100) : subtotal;

        const orderRow: OrderRow = {
          id: orderId,
          transaction_uuid: txUuid,
          order_code: `YNG-TEST${orderId}`.slice(0, 10),
          user_id: input.userId,
          source: ORDER_SOURCE.WEBSITE,
          idempotency_key: input.idempotencyKey,
          customer_name: input.payload.address?.recipientName ?? user.full_name,
          customer_whatsapp: user.whatsapp ?? '6281234567890',
          fulfillment_type: input.payload.fulfillmentType ?? FULFILLMENT_TYPE.PICKUP,
          shipping_method:
            input.payload.shippingMethod ??
            (input.payload.fulfillmentType === FULFILLMENT_TYPE.SHIP ? 'COURIER' : 'PICKUP'),
          province_name: input.payload.address?.provinceName ?? null,
          city_name: input.payload.address?.cityName ?? null,
          district_name: input.payload.address?.districtName ?? null,
          postal_code: input.payload.address?.postalCode ?? null,
          full_address: input.payload.address?.fullAddress ?? null,
          total_qty: totalQty,
          dp_min_qty_snapshot: 12,
          is_dp_eligible: totalQty >= 12,
          payment_scheme: input.payload.paymentScheme,
          dp_percent_snapshot: isDp ? 70 : null,
          subtotal_amount: subtotal,
          discount_amount: 0,
          discount_note: null,
          shipping_cost: 0,
          grand_total: subtotal,
          dp_required_amount: dpRequired,
          remaining_balance: subtotal,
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
          payment_due_at: '2026-12-04T10:00:00.000Z',
          cancelled_reason: null,
          cancelled_at: null,
          completed_at: null,
          cancel_request_status: CANCEL_REQUEST_STATUS.NONE,
          cancel_request_reason: null,
          cancel_request_refund_info: null,
          cancel_requested_at: null,
          cancel_request_resolved_at: null,
          cancel_request_admin_note: null,
          created_at: now,
          updated_at: now,
        };

        const itemRow: OrderItemRow = {
          id: orderId * 10,
          order_id: orderId,
          model_id: model.id,
          fabric_id: 1,
          model_name: model.name,
          fabric_name: fabrics[0].name,
          fabric_color_id: 1,
          is_custom_color: false,
          color_name: 'Jet Black',
          color_hex: '#111111',
          needs_design_help: true,
          production_notes: null,
          locked_base_price: model.base_price,
          locked_fabric_price: fabrics[0].additional_price,
          item_qty: totalQty,
          line_subtotal: subtotal,
        };

        const itemSizes: OrderItemSizeRow[] = firstRow.config.sizes.map((s, idx) => ({
          id: orderId * 100 + idx,
          order_item_id: itemRow.id,
          size_id: s.sizeId,
          size_code: 'M',
          qty: s.qty,
          locked_extra_charge: 0,
        }));

        const itemPrints: OrderItemPrintRow[] = [];
        const payments: OrderPaymentRow[] = [
          {
            id: orderId * 10,
            payment_uuid: randomUUID(),
            order_id: orderId,
            payment_stage: isDp ? PAYMENT_STAGE.DP : PAYMENT_STAGE.FULL,
            payment_method: null,
            payment_account_id: null,
            amount: dpRequired,
            proof_image_path: null,
            status: PAYMENT_STATUS.PENDING,
            rejection_reason: null,
            proof_uploaded_at: null,
            verified_at: null,
            created_at: now,
          },
        ];

        ordersByUuid.set(txUuid, {
          order: orderRow,
          items: [itemRow],
          itemSizes,
          itemPrints,
          payments,
          qcPhotos: [],
          statusHistory: [
            {
              id: 1,
              order_id: orderId,
              from_status: null,
              to_status: 'NEW_ORDER',
              notes: null,
              created_at: now,
            },
          ],
        });

        for (const uuid of input.payload.cartItemUuids) {
          cartRowsByUuid.delete(uuid);
        }

        return { transactionUuid: txUuid, deduplicated: false };
      },

      async listOrdersByUser(userId, pagination) {
        const all = Array.from(ordersByUuid.values())
          .filter((rec) => rec.order.user_id === userId)
          .map(buildOrderSummaryRow);
        const start = (pagination.page - 1) * pagination.limit;
        return {
          rows: all.slice(start, start + pagination.limit),
          total: all.length,
        };
      },

      async findOrderDetailByUuid(transactionUuid, userId) {
        const rec = ordersByUuid.get(transactionUuid);
        if (!rec) return null;
        if (userId !== undefined && rec.order.user_id !== userId) return null;
        return rec;
      },

      async findOrderDetailByOrderCode(orderCode) {
        for (const rec of ordersByUuid.values()) {
          if (rec.order.order_code.toUpperCase() === orderCode.toUpperCase()) {
            return rec;
          }
        }
        return null;
      },

      async getSignedUrlExpirySeconds() {
        return 3600;
      },

      async findOrderPaymentsByTransactionUuid(transactionUuid) {
        const rec = ordersByUuid.get(transactionUuid);
        return rec ? { order: rec.order, payments: rec.payments } : null;
      },

      async uploadPaymentProofAtomic() {
        return null;
      },

      async customerCancelOrderAtomic(input): Promise<{
        action: CustomerCancelAction;
        transactionUuid: string;
      } | null> {
        const rec = ordersByUuid.get(input.transactionUuid);
        if (!rec) return null;
        if (input.userId !== undefined && rec.order.user_id !== input.userId) return null;

        const status = rec.order.production_status;
        if (status !== PRODUCTION_STATUS.NEW_ORDER && status !== PRODUCTION_STATUS.PRINT_QUEUE) {
          throw new AppError(
            'Pesanan sudah memasuki tahap produksi lanjut dan tidak dapat dibatalkan.',
            409
          );
        }

        const hasVerifiedOrProof = rec.payments.some(
          (p) => p.status === PAYMENT_STATUS.VERIFIED || Boolean(p.proof_image_path)
        );
        if (!hasVerifiedOrProof && status === PRODUCTION_STATUS.NEW_ORDER) {
          rec.order.production_status = PRODUCTION_STATUS.CANCELLED;
          rec.order.cancelled_reason = input.reason;
          rec.order.cancelled_at = new Date().toISOString();
          return { action: 'INSTANT_CANCELLED', transactionUuid: rec.order.transaction_uuid };
        }

        if (rec.order.cancel_request_status === CANCEL_REQUEST_STATUS.PENDING) {
          throw new AppError('Pengajuan pembatalan sudah dikirim sebelumnya.', 409);
        }
        rec.order.cancel_request_status = CANCEL_REQUEST_STATUS.PENDING;
        rec.order.cancel_request_reason = input.reason;
        rec.order.cancel_request_refund_info = input.refundInfo;
        rec.order.cancel_requested_at = new Date().toISOString();
        return { action: 'REQUEST_SUBMITTED', transactionUuid: rec.order.transaction_uuid };
      },
    };

    const accountService = createAccountService({ accountRepo });
    const regionService = createRegionService(regionRepo);
    const wishlistService = createWishlistService({
      wishlistRepo,
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/catalog/${p}` : null),
    });
    const cartService = createCartService({
      cartRepo,
      catalogRepo,
      removeStorageFiles: async () => [],
    });
    const orderService = createOrderService({
      orderRepo,
      catalogRepo,
      storage: {
        upload: async () => ({ id: '1', path: 'ok', fullPath: 'ok' }),
        download: async () => Buffer.from(''),
        move: async () => ({ message: 'Successfully moved' }),
        remove: async () => [],
        getSignedUrl: async (bucket, p) => `https://signed.example.test/${bucket}/${p}`,
      },
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/catalog/${p}` : null),
      telegram: {
        notifyNewOrder: async () => ({ sent: false, skipped: true }),
        notifyPaymentProofUploaded: async () => ({ sent: false, skipped: true }),
      },
    });
    const trackerService = createTrackerService({
      trackerRepo: orderRepo,
      catalogRepo,
      orderService,
      getSignedUrl: async (bucket, p) => `https://signed.example.test/${bucket}/${p}`,
      getPublicCatalogUrl: (p) => (p ? `https://cdn.example.test/catalog/${p}` : null),
    });

    const built = await createGraphQLTestApp({
      accountService,
      regionService,
      wishlistService,
      cartService,
      orderService,
      trackerService,
      findUserByUuid,
      nodeEnv: 'test',
      trackerLimiter: (_req, res, next) => {
        trackerHitCount += 1;
        if (trackerHitCount > 3) {
          return res.status(429).json({
            errors: [
              {
                message: 'Terlalu banyak percobaan pelacakan.',
                extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
              },
            ],
            data: null,
          });
        }
        return next();
      },
    });

    app = built.app;
    stopApp = built.stop;

    adminCookie = `${env.cookieName}=${signAuthToken({
      userUuid: ADMIN_UUID,
      role: USER_ROLE.ADMIN,
      tokenVersion: 0,
    })}`;
    userACookie = `${env.cookieName}=${signAuthToken({
      userUuid: USER_A_UUID,
      role: USER_ROLE.USER,
      tokenVersion: 0,
    })}`;
    userBCookie = `${env.cookieName}=${signAuthToken({
      userUuid: USER_B_UUID,
      role: USER_ROLE.USER,
      tokenVersion: 0,
    })}`;
  });

  beforeEach(() => {
    trackerHitCount = 0;
    usersById.clear();
    addressesByUuid.clear();
    wishlistModelIdsByUser.clear();
    cartRowsByUuid.clear();
    ordersByUuid.clear();
    modelsStore[0].is_active = true;

    usersById.set(1, {
      id: 1,
      user_uuid: ADMIN_UUID,
      role: USER_ROLE.ADMIN,
      full_name: 'Admin YNG',
      email: 'admin@yngapparel.id',
      whatsapp: null,
      password_hash: passwordHash,
      is_active: true,
      token_version: 0,
      last_login_at: null,
    });
    usersById.set(2, {
      id: 2,
      user_uuid: USER_A_UUID,
      role: USER_ROLE.USER,
      full_name: 'Pelanggan A',
      email: 'usera@example.com',
      whatsapp: '6281234567890',
      password_hash: passwordHash,
      is_active: true,
      token_version: 0,
      last_login_at: null,
    });
    usersById.set(3, {
      id: 3,
      user_uuid: USER_B_UUID,
      role: USER_ROLE.USER,
      full_name: 'Pelanggan B',
      email: 'userb@example.com',
      whatsapp: '6289876543210',
      password_hash: passwordHash,
      is_active: true,
      token_version: 0,
      last_login_at: null,
    });
  });

  afterAll(async () => {
    await stopApp();
  });

  describe('1. Account & Alamat', () => {
    it('menolak Guest 401, mendukung updateProfile, CRUD alamat, isolasi 404, serta deactivateAccount (tolak ADMIN 403 & cabut cookie)', async () => {
      const guestRes = await request(app)
        .post('/graphql')
        .send({ query: `query { myAddresses { addressUuid } }` });
      expect(guestRes.body.errors[0].extensions).toMatchObject({
        code: 'UNAUTHENTICATED',
        httpStatus: 401,
      });

      const profRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation UpdateProfile($input: UpdateProfileInput!) {
              updateProfile(input: $input) { fullName whatsapp email role }
            }
          `,
          variables: { input: { fullName: 'Pelanggan A Baru', whatsapp: '0812-0000-1111' } },
        });
      expect(profRes.status).toBe(200);
      expect(profRes.headers['cache-control']).toBe('no-store');
      expect(profRes.body.data.updateProfile).toMatchObject({
        fullName: 'Pelanggan A Baru',
        whatsapp: '6281200001111',
      });

      const createAddr = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation CreateAddress($input: CreateUserAddressInput!) {
              createAddress(input: $input) { addressUuid label recipientName isDefault }
            }
          `,
          variables: {
            input: {
              label: 'Rumah',
              recipientName: 'Pelanggan A',
              recipientWhatsapp: '081234567890',
              provinceName: 'Kepulauan Riau',
              cityName: 'Kota Batam',
              districtName: 'Batam Kota',
              postalCode: '29461',
              fullAddress: 'Jl. Ahmad Yani No. 10',
            },
          },
        });
      const createdAddr = createAddr.body.data.createAddress as UserAddressDto;
      expect(createdAddr.isDefault).toBe(true);

      // Isolasi User B mencoba edit/hapus alamat User A -> 404
      const idorUpdate = await request(app)
        .post('/graphql')
        .set('Cookie', userBCookie)
        .send({
          query: `
            mutation UpdateAddress($uuid: String!, $input: UpdateUserAddressInput!) {
              updateAddress(addressUuid: $uuid, input: $input) { addressUuid }
            }
          `,
          variables: { uuid: createdAddr.addressUuid, input: { label: 'Diretas' } },
        });
      expect(idorUpdate.body.errors[0].extensions).toMatchObject({
        code: 'NOT_FOUND',
        httpStatus: 404,
      });

      const listRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({ query: `query { myAddresses { addressUuid label } }` });
      expect(listRes.body.data.myAddresses).toHaveLength(1);

      const delRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation DeleteAddr($uuid: String!) { deleteAddress(addressUuid: $uuid) }`,
          variables: { uuid: createdAddr.addressUuid },
        });
      expect(delRes.body.data.deleteAddress).toBe(true);

      // Admin tidak boleh deactivate mandiri -> 403
      const adminDeact = await request(app)
        .post('/graphql')
        .set('Cookie', adminCookie)
        .send({
          query: `mutation Deact($input: DeactivateAccountInput!) { deactivateAccount(input: $input) }`,
          variables: { input: { currentPassword: 'Rahasia123!' } },
        });
      expect(adminDeact.body.errors[0].extensions).toMatchObject({
        code: 'FORBIDDEN',
        httpStatus: 403,
      });

      // User A deactivate -> cabut cookie & sesi lama mati
      const userDeact = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation Deact($input: DeactivateAccountInput!) { deactivateAccount(input: $input) }`,
          variables: { input: { currentPassword: 'Rahasia123!' } },
        });
      expect(userDeact.body.data.deactivateAccount).toBe(true);
      expect(getSetCookies(userDeact).some((c) => c.includes(`${env.cookieName}=;`))).toBe(true);

      const afterDeact = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({ query: `query { myAddresses { addressUuid } }` });
      expect(afterDeact.body.errors[0].extensions.httpStatus).toBe(401);
    });
  });

  describe('2. Regions & SSRF Guard', () => {
    it('mengembalikan provinsi/kota/kecamatan Title Case dan menolak ID non-digit / path traversal 400', async () => {
      const okRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query Regions {
              regionProvinces { id name }
              regionRegencies(provinceId: "21") { id name }
              regionDistricts(regencyId: "2171") { id name }
            }
          `,
        });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toEqual({
        regionProvinces: [{ id: '21', name: 'Kepulauan Riau' }],
        regionRegencies: [{ id: '2171', name: 'Kota Batam' }],
        regionDistricts: [{ id: '2171010', name: 'Batam Kota' }],
      });

      const ssrfRes = await request(app)
        .post('/graphql')
        .send({
          query: `query BadRegion($pid: String!) { regionRegencies(provinceId: $pid) { id } }`,
          variables: { pid: '11/../../admin' },
        });
      expect(ssrfRes.body.errors[0].extensions).toMatchObject({
        code: 'BAD_USER_INPUT',
        httpStatus: 400,
      });
    });
  });

  describe('3. Wishlist & Cart', () => {
    it('mengelola wishlist (list, add, remove, merge) serta cart (add, update, delete, warnings nonaktif, isolasi 404)', async () => {
      const mergeRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation Merge($slugs: [String!]!) {
              mergeWishlist(modelSlugs: $slugs) {
                items { garmentModelId slug name basePrice fabrics { id code } }
              }
            }
          `,
          variables: { slugs: ['kaos-heavyweight'] },
        });
      expect(mergeRes.headers['cache-control']).toBe('no-store');
      expect(
        (mergeRes.body.data.mergeWishlist.items as WishlistItemDto[]).map((i) => i.slug)
      ).toEqual(['kaos-heavyweight']);

      const addWish = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation AddW($slug: String) { addWishlistItem(modelSlug: $slug) { items { slug } } }`,
          variables: { slug: 'hoodie-boxy' },
        });
      expect(addWish.body.data.addWishlistItem.items).toHaveLength(2);

      const remWish = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation RemW($slug: String!) { removeWishlistItem(modelSlug: $slug) { items { slug } } }`,
          variables: { slug: 'kaos-heavyweight' },
        });
      expect(
        remWish.body.data.removeWishlistItem.items.map((i: { slug: string }) => i.slug)
      ).toEqual(['hoodie-boxy']);

      // Cart CRUD + pricing server + Cache-Control: no-store
      const addCart = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation AddCart($input: UpsertCartItemInput!) {
              addCartItem(input: $input) {
                cartItemUuid
                itemQty
                lineSubtotal
                isAvailable
                pricing { modelSlug colorName }
              }
            }
          `,
          variables: {
            input: {
              modelId: 1,
              fabricId: 1,
              fabricColorId: 1,
              sizes: [{ sizeId: 1, qty: 6 }],
              prints: [
                {
                  printSizeId: 1,
                  printPosition: PRINT_POSITION.FRONT_CENTER,
                  needsDesignHelp: true,
                },
              ],
            },
          },
        });
      expect(addCart.headers['cache-control']).toBe('no-store');
      const createdCart = addCart.body.data.addCartItem;
      expect(createdCart.itemQty).toBe(6);
      // (75000 + 5000 + 25000) * 6 = 630000
      expect(createdCart.lineSubtotal).toBe(630000);

      // Update oleh User B -> 404
      const idorCart = await request(app)
        .post('/graphql')
        .set('Cookie', userBCookie)
        .send({
          query: `
            mutation UpdCart($uuid: String!, $input: UpsertCartItemInput!) {
              updateCartItem(cartItemUuid: $uuid, input: $input) { cartItemUuid }
            }
          `,
          variables: {
            uuid: createdCart.cartItemUuid,
            input: {
              modelId: 1,
              fabricId: 1,
              fabricColorId: 1,
              sizes: [{ sizeId: 1, qty: 2 }],
            },
          },
        });
      expect(idorCart.body.errors[0].extensions).toMatchObject({
        code: 'NOT_FOUND',
        httpStatus: 404,
      });

      // Model nonaktif -> myCart tetap tampil dengan isAvailable: false & warnings
      modelsStore[0].is_active = false;
      const myCartRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            query MyCart {
              myCart {
                items { cartItemUuid isAvailable warnings }
                summary { totalItems availableItemCount unavailableItemCount }
              }
            }
          `,
        });
      expect(myCartRes.body.data.myCart.items[0].isAvailable).toBe(false);
      expect(myCartRes.body.data.myCart.items[0].warnings.length).toBeGreaterThan(0);

      const delCart = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation DelCart($uuid: String!) { deleteCartItem(cartItemUuid: $uuid) { cartItemUuid } }`,
          variables: { uuid: createdCart.cartItemUuid },
        });
      expect(delCart.body.data.deleteCartItem.cartItemUuid).toBe(createdCart.cartItemUuid);
    });
  });

  describe('4. Orders & Pembatalan 3-Fase', () => {
    it('createOrder (idempotencyKey), myOrders (thumbnail metadata), myOrder (isolasi 404), orderPayments, dan cancelOrder 3-fase', async () => {
      const addCart = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation AddCart($input: UpsertCartItemInput!) {
              addCartItem(input: $input) { cartItemUuid }
            }
          `,
          variables: {
            input: {
              modelId: 1,
              fabricId: 1,
              fabricColorId: 1,
              sizes: [{ sizeId: 1, qty: 12 }],
            },
          },
        });
      const cartItemUuid = addCart.body.data.addCartItem.cartItemUuid as string;
      const idemKey = randomUUID();

      const createOrderRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation CreateOrder($input: CreateOrderInput!) {
              createOrder(input: $input) {
                transactionUuid
                orderCode
                paymentScheme
                totalQty
                grandTotal
                dpRequiredAmount
                cancellationEligibility
              }
            }
          `,
          variables: {
            input: {
              cartItemUuids: [cartItemUuid],
              fulfillmentType: FULFILLMENT_TYPE.PICKUP,
              paymentScheme: PAYMENT_SCHEME.DP,
              idempotencyKey: idemKey,
            },
          },
        });
      expect(createOrderRes.status).toBe(200);
      expect(createOrderRes.headers['cache-control']).toBe('no-store');
      const order = createOrderRes.body.data.createOrder as OrderDetailDto;
      expect(order.paymentScheme).toBe(PAYMENT_SCHEME.DP);
      expect(order.totalQty).toBe(12);
      expect(order.cancellationEligibility).toBe(CANCELLATION_ELIGIBILITY.INSTANT);

      // Idempotency retry mengembalikan order yang sama
      const retryOrderRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `mutation CreateOrder($input: CreateOrderInput!) { createOrder(input: $input) { transactionUuid } }`,
          variables: {
            input: {
              cartItemUuids: [cartItemUuid],
              fulfillmentType: FULFILLMENT_TYPE.PICKUP,
              paymentScheme: PAYMENT_SCHEME.DP,
              idempotencyKey: idemKey,
            },
          },
        });
      expect(retryOrderRes.body.data.createOrder.transactionUuid).toBe(order.transactionUuid);

      // myOrders menyertakan primaryItemName, primaryItemImageUrl, itemCount, cancelRequest
      const listRes = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            query MyOrders {
              myOrders(page: 1, limit: 10) {
                items {
                  transactionUuid
                  orderCode
                  primaryItemName
                  primaryItemImageUrl
                  itemCount
                  cancelRequest { status }
                }
                meta { page limit total totalPages }
              }
            }
          `,
        });
      const listItems = listRes.body.data.myOrders.items as OrderSummaryDto[];
      expect(listItems[0]).toMatchObject({
        transactionUuid: order.transactionUuid,
        primaryItemName: 'Kaos Heavyweight',
        primaryItemImageUrl: 'https://cdn.example.test/catalog/models/kaos-heavyweight.jpg',
        itemCount: 1,
        cancelRequest: { status: CANCEL_REQUEST_STATUS.NONE },
      });

      // Isolasi myOrder User B -> 404
      const idorOrder = await request(app)
        .post('/graphql')
        .set('Cookie', userBCookie)
        .send({
          query: `query MyOrder($uuid: String!) { myOrder(uuid: $uuid) { transactionUuid } }`,
          variables: { uuid: order.transactionUuid },
        });
      expect(idorOrder.body.errors[0].extensions).toMatchObject({
        code: 'NOT_FOUND',
        httpStatus: 404,
      });

      // orderPayments publik
      const payRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            query OrderPayments($uuid: String!) {
              orderPayments(uuid: $uuid) {
                transactionUuid
                orderCode
                payments { paymentUuid paymentStage status }
                paymentAccounts { providerName }
              }
            }
          `,
          variables: { uuid: order.transactionUuid },
        });
      expect(
        (payRes.body.data.orderPayments as OrderPaymentsResponseDto).paymentAccounts
      ).toHaveLength(1);

      // Fase 1: INSTANT_CANCELLED
      const cancelInstant = await request(app)
        .post('/graphql')
        .set('Cookie', userACookie)
        .send({
          query: `
            mutation Cancel($uuid: String!, $input: CancelOrderInput!) {
              cancelOrder(uuid: $uuid, input: $input) {
                action
                order { productionStatus cancelledReason }
              }
            }
          `,
          variables: {
            uuid: order.transactionUuid,
            input: { reason: 'Berubah pikiran sebelum bayar' },
          },
        });
      expect(cancelInstant.body.data.cancelOrder.action).toBe('INSTANT_CANCELLED');
      expect(cancelInstant.body.data.cancelOrder.order.productionStatus).toBe('CANCELLED');
    });
  });

  describe('5. Live Tracker & Rate Limiter Operasi', () => {
    it('trackOrderLookup (sukses + 404 anti-enumerasi), trackOrder (masking PII + no-store), cancelTrackedOrder, dan trackerLimiter kebal spoofing operationName', async () => {
      const txUuid = randomUUID();
      const orderCode = 'YNG-K7M2QX';
      const now = '2026-12-01T10:00:00.000Z';

      ordersByUuid.set(txUuid, {
        order: {
          id: 900,
          transaction_uuid: txUuid,
          order_code: orderCode,
          user_id: null,
          source: ORDER_SOURCE.WHATSAPP,
          idempotency_key: null,
          customer_name: 'Rizky Pratama',
          customer_whatsapp: '6281234567890',
          fulfillment_type: FULFILLMENT_TYPE.SHIP,
          province_name: 'Kepulauan Riau',
          city_name: 'Kota Batam',
          district_name: 'Batam Kota',
          postal_code: '29461',
          full_address: 'Jl. Rahasia Banget No. 99',
          total_qty: 12,
          dp_min_qty_snapshot: 12,
          is_dp_eligible: true,
          payment_scheme: PAYMENT_SCHEME.DP,
          dp_percent_snapshot: 70,
          subtotal_amount: 960000,
          discount_amount: 0,
          discount_note: null,
          shipping_cost: 0,
          grand_total: 960000,
          dp_required_amount: 672000,
          remaining_balance: 288000,
          refunded_amount: 0,
          production_status: PRODUCTION_STATUS.PRINT_QUEUE as ProductionStatus,
          design_status: DESIGN_STATUS.APPROVED,
          design_review_notes: null,
          admin_notes: null,
          estimated_finish_date: null,
          shipping_courier: null,
          shipping_service: null,
          tracking_receipt_number: null,
          shipped_at: null,
          payment_due_at: null,
          cancelled_reason: null,
          cancelled_at: null,
          completed_at: null,
          cancel_request_status: CANCEL_REQUEST_STATUS.NONE as CancelRequestStatus,
          cancel_request_reason: null,
          cancel_request_refund_info: null,
          cancel_requested_at: null,
          cancel_request_resolved_at: null,
          cancel_request_admin_note: null,
          created_at: now,
          updated_at: now,
        },
        items: [],
        itemSizes: [],
        itemPrints: [],
        payments: [
          {
            id: 901,
            payment_uuid: randomUUID(),
            order_id: 900,
            payment_stage: PAYMENT_STAGE.DP,
            payment_method: PAYMENT_METHOD.BANK_TRANSFER as PaymentMethod,
            payment_account_id: 1,
            amount: 672000,
            proof_image_path: 'proof.jpg',
            status: PAYMENT_STATUS.VERIFIED,
            rejection_reason: null,
            proof_uploaded_at: now,
            verified_at: now,
            created_at: now,
          },
        ],
        qcPhotos: [] as OrderQcPhotoRow[],
        statusHistory: [] as OrderStatusHistoryRow[],
      });

      const lookupOk = await request(app)
        .post('/graphql')
        .send({
          query: `
            query TrackLookup($input: TrackOrderLookupInput!) {
              trackOrderLookup(input: $input) {
                transactionUuid
                orderCode
                customerNameMasked
                customerWhatsappMasked
                addressSummaryMasked
                stages { step key state }
              }
            }
          `,
          variables: { input: { code: orderCode, whatsappLast4: '7890' } },
        });
      expect(lookupOk.status).toBe(200);
      expect(lookupOk.headers['cache-control']).toBe('no-store');
      const tracked = lookupOk.body.data.trackOrderLookup as TrackerOrderDto;
      expect(tracked.customerNameMasked).not.toBe('Rizky Pratama');
      expect(tracked.customerWhatsappMasked).toMatch(/7890$/);
      expect(tracked.addressSummaryMasked).toBe('Kota Batam, Kepulauan Riau');
      expect(JSON.stringify(lookupOk.body)).not.toContain('Rahasia Banget');

      // WA salah -> pesan 404 generik anti-enumerasi
      const wrongWa = await request(app)
        .post('/graphql')
        .send({
          query: `query TrackLookup($input: TrackOrderLookupInput!) { trackOrderLookup(input: $input) { orderCode } }`,
          variables: { input: { code: orderCode, whatsappLast4: '0000' } },
        });
      expect(wrongWa.body.errors[0].extensions).toMatchObject({
        code: 'NOT_FOUND',
        httpStatus: 404,
      });

      // Magic link
      const magicRes = await request(app)
        .post('/graphql')
        .send({
          query: `query TrackMagic($uuid: String!) { trackOrder(uuid: $uuid) { orderCode customerNameMasked } }`,
          variables: { uuid: txUuid },
        });
      expect(magicRes.headers['cache-control']).toBe('no-store');
      expect(magicRes.body.data.trackOrder.orderCode).toBe(orderCode);

      // Cancel via tracker (PRINT_QUEUE + DP VERIFIED -> REQUEST_SUBMITTED)
      const cancelTrack = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation CancelTrack($id: String!, $input: TrackedCancelOrderInput!) {
              cancelTrackedOrder(identifier: $id, input: $input) {
                action
                order { cancelRequest { status reason } }
              }
            }
          `,
          variables: {
            id: txUuid,
            input: {
              reason: 'Acara batal total',
              refundInfo: 'BCA 1234567890 a.n. Rizky',
              code: orderCode,
              whatsappLast4: '7890',
            },
          },
        });
      expect(cancelTrack.body.data.cancelTrackedOrder.action).toBe('REQUEST_SUBMITTED');
      expect(cancelTrack.body.data.cancelTrackedOrder.order.cancelRequest.status).toBe('PENDING');

      // Hit ke-4 dengan operationName palsu tetap terkena trackerLimiter (429) karena berbasis AST
      const throttled = await request(app)
        .post('/graphql')
        .send({
          operationName: 'CatalogCategories',
          query: `query CatalogCategories { trackOrderLookup(input: { code: "${orderCode}", whatsappLast4: "7890" }) { orderCode } }`,
        });
      expect(throttled.status).toBe(429);
    });
  });
});
