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
  RECEIVED_BY_ROLE,
  REFUND_STATUS,
  SHIPPING_CONFIG_LIMITS,
  SHIPPING_METHOD,
  normalizeShippingConfig,
  type CancelRequestStatus,
  type CancellationEligibility,
  type CancellationEligibilityDto,
  type CreateOrderRequestDto,
  type CustomerCancelAction,
  type DesignStatus,
  type FulfillmentType,
  type OrderCancelRequestDto,
  type OrderSource,
  type PaymentMethod,
  type PaymentScheme,
  type PaymentStage,
  type PaymentStatus,
  type PrintPosition,
  type ProductionStatus,
  type ReceivedByRole,
  type RefundStatus,
  type Rupiah,
  type ShippingMethod,
} from '@yng/shared';
import path from 'node:path';
import { query, withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import type { CartItemRow } from './cartModel.js';
import type { CatalogRepository, PricingLookupIds, SqlQueryExecutor } from './catalogModel.js';
import {
  calculateQuoteFromReferenceData,
  resolveInitialPaymentRequirement,
} from '../services/pricingService.js';
import shippingService, {
  buildPickupShippingOption,
  calculateOrderWeightGram,
  type AuthoritativeShippingResolution,
} from '../services/shippingService.js';
import { maskAccountNumber, maskCustomerName } from '../utils/masking.js';
import { generateOrderCode } from '../utils/orderCode.js';
import { normalizeWhatsApp } from '../utils/phone.js';

export interface OrderRow {
  id: number;
  transaction_uuid: string;
  order_code: string;
  user_id: number | null;
  source: OrderSource;
  idempotency_key: string | null;
  customer_name: string;
  customer_whatsapp: string;
  fulfillment_type: FulfillmentType;
  shipping_method?: ShippingMethod;
  province_name: string | null;
  city_name: string | null;
  district_name: string | null;
  postal_code: string | null;
  full_address: string | null;
  total_qty: number;
  total_weight_gram?: number;
  dp_min_qty_snapshot: number;
  is_dp_eligible: boolean;
  payment_scheme: PaymentScheme;
  dp_percent_snapshot: number | null;
  subtotal_amount: Rupiah;
  extras_json?: unknown;
  extras_total?: Rupiah;
  discount_amount: Rupiah;
  discount_note: string | null;
  shipping_cost: Rupiah;
  grand_total: Rupiah;
  dp_required_amount: Rupiah;
  remaining_balance: Rupiah;
  refunded_amount: Rupiah;
  production_status: ProductionStatus;
  design_status: DesignStatus;
  design_review_notes: string | null;
  admin_notes: string | null;
  estimated_finish_date: Date | string | null;
  shipping_courier: string | null;
  shipping_service: string | null;
  shipping_etd?: string | null;
  tracking_receipt_number: string | null;
  shipped_at: Date | string | null;
  received_at?: Date | string | null;
  received_by_role?: ReceivedByRole | null;
  delivery_proof_storage_path?: string | null;
  delivery_note?: string | null;
  payment_due_at: Date | string | null;
  cancelled_reason: string | null;
  cancelled_at: Date | string | null;
  completed_at: Date | string | null;
  cancel_request_status: CancelRequestStatus;
  cancel_request_reason: string | null;
  cancel_request_refund_info: string | null;
  cancel_requested_at: Date | string | null;
  cancel_request_resolved_at: Date | string | null;
  cancel_request_admin_note: string | null;
  refund_required?: boolean;
  refund_amount?: Rupiah;
  refund_status?: RefundStatus;
  refund_bank_name?: string | null;
  refund_account_number?: string | null;
  refund_account_holder?: string | null;
  refund_proof_storage_path?: string | null;
  refund_reference?: string | null;
  refunded_by?: number | null;
  refunded_at?: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface OrderItemRow {
  id: number;
  order_id: number;
  model_id: number;
  fabric_id: number;
  model_name: string;
  fabric_name: string;
  fabric_color_id: number | null;
  is_custom_color: boolean;
  color_name: string;
  color_hex: string | null;
  needs_design_help: boolean;
  production_notes: string | null;
  locked_base_price: Rupiah;
  locked_fabric_price: Rupiah;
  item_qty: number;
  line_subtotal: Rupiah;
}

export interface OrderItemSizeRow {
  id: number;
  order_item_id: number;
  size_id: number;
  size_code: string;
  qty: number;
  locked_extra_charge: Rupiah;
}

export interface OrderItemPrintRow {
  id: number;
  order_item_id: number;
  print_size_id: number;
  print_size_code: string;
  print_position: PrintPosition;
  raw_design_file_path: string | null;
  design_file_name: string | null;
  locked_spot_price: Rupiah;
}

export interface OrderPaymentRow {
  id: number;
  payment_uuid: string;
  order_id: number;
  payment_stage: PaymentStage;
  payment_method: PaymentMethod | null;
  payment_account_id: number | null;
  amount: Rupiah;
  proof_image_path: string | null;
  status: PaymentStatus;
  rejection_reason: string | null;
  proof_uploaded_at: Date | string | null;
  verified_at: Date | string | null;
  created_at: Date | string;
}

export interface OrderQcPhotoRow {
  id: number;
  order_id: number;
  photo_path: string;
  created_at: Date | string;
}

export interface OrderStatusHistoryRow {
  id: number;
  order_id: number;
  from_status: string | null;
  to_status: string;
  notes: string | null;
  created_at: Date | string;
}

export interface OrderSummaryRow {
  transaction_uuid: string;
  order_code: string;
  fulfillment_type: FulfillmentType;
  shipping_method?: ShippingMethod;
  shipping_courier?: string | null;
  shipping_service?: string | null;
  shipping_etd?: string | null;
  total_weight_gram?: number;
  shipping_cost?: Rupiah;
  total_qty: number;
  primary_item_name: string | null;
  primary_item_image_path: string | null;
  item_count: number;
  payment_scheme: PaymentScheme;
  dp_percent_snapshot: number | null;
  grand_total: Rupiah;
  dp_required_amount: Rupiah;
  remaining_balance: Rupiah;
  production_status: ProductionStatus;
  design_status: DesignStatus;
  initial_payment_status: PaymentStatus | null;
  initial_payment_has_proof: boolean;
  has_pending_proof: boolean;
  verified_paid_amount: Rupiah;
  cancel_request_status: CancelRequestStatus;
  cancel_request_reason: string | null;
  cancel_request_refund_info: string | null;
  cancel_requested_at: Date | string | null;
  cancel_request_resolved_at: Date | string | null;
  cancel_request_admin_note: string | null;
  refund_required?: boolean;
  refund_amount?: Rupiah;
  refund_status?: RefundStatus;
  refund_bank_name?: string | null;
  refund_account_number?: string | null;
  refund_account_holder?: string | null;
  refund_proof_storage_path?: string | null;
  refund_reference?: string | null;
  refunded_at?: Date | string | null;
  shipped_at?: Date | string | null;
  received_at?: Date | string | null;
  received_by_role?: ReceivedByRole | null;
  payment_due_at: Date | string | null;
  created_at: Date | string;
}

export interface OrderReviewSummaryRow {
  uuid: string;
  garment_model_id: number;
  model_slug: string;
  model_name: string;
  rating: number;
  comment: string;
  photo_storage_path: string | null;
  photo_url: string | null;
  is_hidden: boolean;
  created_at: Date | string;
}

export interface OrderDetailRecord {
  order: OrderRow;
  items: OrderItemRow[];
  itemSizes: OrderItemSizeRow[];
  itemPrints: OrderItemPrintRow[];
  payments: OrderPaymentRow[];
  qcPhotos: OrderQcPhotoRow[];
  statusHistory: OrderStatusHistoryRow[];
}

export interface CustomerCancelRefundDetails {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface CustomerCancelRefundPlan {
  refundRequired: boolean;
  refundAmount: Rupiah;
  refundStatus: RefundStatus;
  refundBankName: string | null;
  refundAccountNumber: string | null;
  refundAccountHolder: string | null;
}

export interface DesignFileTransferPlan {
  fromPath: string;
  toPath: string;
  mode: 'move' | 'copy';
}

export interface OrderRepository {
  createWebsiteOrderAtomic(input: {
    userId: number;
    idempotencyKey: string | null;
    payload: CreateOrderRequestDto;
    authoritativeShipping?: AuthoritativeShippingResolution;
    catalogRepo: Pick<CatalogRepository, 'loadPricingReferenceData'>;
    executeDesignTransfers: (transfers: DesignFileTransferPlan[]) => Promise<void>;
  }): Promise<{ transactionUuid: string; deduplicated: boolean }>;
  listOrdersByUser(
    userId: number,
    pagination: { page: number; limit: number }
  ): Promise<{ rows: OrderSummaryRow[]; total: number }>;
  findOrderDetailByUuid(
    transactionUuid: string,
    userId?: number
  ): Promise<OrderDetailRecord | null>;
  findOrderByIdempotencyKey?(
    idempotencyKey: string
  ): Promise<{ transactionUuid: string; userId: number | null } | null>;
  findOrderPaymentsByTransactionUuid(
    transactionUuid: string
  ): Promise<{ order: OrderRow; payments: OrderPaymentRow[] } | null>;
  uploadPaymentProofAtomic(input: {
    transactionUuid: string;
    paymentUuid: string;
    paymentMethod: PaymentMethod;
    paymentAccountId: number | null;
    processAndUploadProof: (
      orderTransactionUuid: string,
      paymentUuid: string
    ) => Promise<{ path: string }>;
  }): Promise<{
    order: OrderRow;
    payment: OrderPaymentRow;
    previousProofPath: string | null;
  } | null>;
  customerCancelOrderAtomic(input: {
    transactionUuid: string;
    userId?: number;
    reason: string;
    refundInfo: string | null;
    refundDetails?: CustomerCancelRefundDetails | null;
  }): Promise<{ action: CustomerCancelAction; transactionUuid: string } | null>;
  setDeliveryProofAtomic?(input: {
    transactionUuid: string;
    userId: number;
    proofPath: string;
  }): Promise<{ order: OrderRow; previousProofPath: string | null } | null>;
  confirmOrderReceivedAtomic?(input: {
    transactionUuid: string;
    userId: number;
    deliveryNote: string | null;
  }): Promise<{ transactionUuid: string } | null>;
  findOrderReviewsAndModels?(
    orderId: number,
    modelIds: readonly number[]
  ): Promise<{
    reviews: OrderReviewSummaryRow[];
    modelMetaById: Map<number, { slug: string; image_path: string | null }>;
  }>;
  resubmitOrderItemDesignAtomic?(input: {
    transactionUuid: string;
    userId: number;
    itemIndex: number;
    printIndex: number;
    sourceFilePath: string;
    fileName: string | null;
    customerNote: string | null;
    moveDesignFile: (fromPath: string, toPath: string) => Promise<void>;
  }): Promise<{
    transactionUuid: string;
    orderCode: string;
    customerName: string;
    itemLabel: string;
    previousDesignPath: string | null;
  } | null>;
}

export interface TrackerRepository {
  findOrderDetailByUuid(
    transactionUuid: string,
    userId?: number
  ): Promise<OrderDetailRecord | null>;
  findOrderByIdempotencyKey?(
    idempotencyKey: string
  ): Promise<{ transactionUuid: string; userId: number | null } | null>;
  findOrderDetailByOrderCode(orderCode: string): Promise<OrderDetailRecord | null>;
  getSignedUrlExpirySeconds(): Promise<number>;
}

const ORDER_COLUMNS =
  'id, transaction_uuid, order_code, user_id, source, idempotency_key, customer_name, customer_whatsapp, fulfillment_type, shipping_method, province_name, city_name, district_name, postal_code, full_address, total_qty, total_weight_gram, dp_min_qty_snapshot, is_dp_eligible, payment_scheme, dp_percent_snapshot, subtotal_amount, extras_json, extras_total, discount_amount, discount_note, shipping_cost, grand_total, dp_required_amount, remaining_balance, refunded_amount, production_status, design_status, design_review_notes, admin_notes, estimated_finish_date, shipping_courier, shipping_service, shipping_etd, tracking_receipt_number, shipped_at, received_at, received_by_role, delivery_proof_storage_path, delivery_note, payment_due_at, cancelled_reason, cancelled_at, completed_at, cancel_request_status, cancel_request_reason, cancel_request_refund_info, cancel_requested_at, cancel_request_resolved_at, cancel_request_admin_note, refund_required, refund_amount, refund_status, refund_bank_name, refund_account_number, refund_account_holder, refund_proof_storage_path, refund_reference, refunded_by, refunded_at, created_at, updated_at';

const PAYMENT_COLUMNS =
  'id, payment_uuid, order_id, payment_stage, payment_method, payment_account_id, amount, proof_image_path, status, rejection_reason, proof_uploaded_at, verified_at, created_at';

const AUTO_COMPLETE_MS_PER_DAY = 86_400_000;

export function computeAutoCompleteAt(
  productionStatus: ProductionStatus,
  shippedAt: Date | string | null | undefined,
  days = 7
): string | null {
  if (productionStatus !== PRODUCTION_STATUS.SHIPPING || !shippedAt) {
    return null;
  }
  const parsed = shippedAt instanceof Date ? shippedAt.getTime() : Date.parse(shippedAt);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed + days * AUTO_COMPLETE_MS_PER_DAY).toISOString();
}

/**
 * Mengembalikan tenggat waktu pembayaran (`payment_due_at`) hanya bila pesanan masih
 * di tahap `NEW_ORDER` dan belum memiliki pembayaran `VERIFIED` atau bukti bayar `PENDING`.
 * Konsisten dengan syarat scheduler `cancelExpiredUnpaidOrders`.
 */
export function resolveActivePaymentDeadline(
  order: Pick<OrderRow, 'production_status' | 'payment_due_at'>,
  payments: readonly Pick<OrderPaymentRow, 'status' | 'proof_image_path'>[]
): string | null {
  if (order.production_status !== PRODUCTION_STATUS.NEW_ORDER || !order.payment_due_at) {
    return null;
  }
  const hasProtectedPayment = payments.some(
    (p) =>
      p.status === PAYMENT_STATUS.VERIFIED ||
      (p.status === PAYMENT_STATUS.PENDING && Boolean(p.proof_image_path))
  );
  if (hasProtectedPayment) {
    return null;
  }
  const parsed =
    order.payment_due_at instanceof Date
      ? order.payment_due_at.getTime()
      : Date.parse(order.payment_due_at);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/**
 * Menentukan waktu mulai produksi dari entri `order_status_history` terawal saat masuk `PRINT_QUEUE`.
 */
export function resolveProductionStartedAt(
  statusHistory: readonly Pick<OrderStatusHistoryRow, 'to_status' | 'created_at'>[]
): string | null {
  for (const entry of statusHistory) {
    if (entry.to_status === PRODUCTION_STATUS.PRINT_QUEUE && entry.created_at) {
      const parsed =
        entry.created_at instanceof Date
          ? entry.created_at.getTime()
          : Date.parse(entry.created_at);
      if (!Number.isNaN(parsed)) {
        return new Date(parsed).toISOString();
      }
    }
  }
  return null;
}

export function resolveCancellationEligibilityFromFlags(input: {
  productionStatus: ProductionStatus;
  verifiedPaidAmount: number;
  hasPendingProof: boolean;
}): CancellationEligibility {
  if (input.productionStatus !== PRODUCTION_STATUS.NEW_ORDER) {
    return CANCELLATION_ELIGIBILITY.LOCKED;
  }
  if (input.verifiedPaidAmount > 0 || input.hasPendingProof) {
    return CANCELLATION_ELIGIBILITY.REQUEST;
  }
  return CANCELLATION_ELIGIBILITY.INSTANT;
}

export function evaluateCancellationEligibility(input: {
  productionStatus: ProductionStatus;
  payments: ReadonlyArray<Pick<OrderPaymentRow, 'status' | 'proof_image_path' | 'amount'>>;
}): {
  eligibility: CancellationEligibility;
  verifiedPaidAmount: number;
  hasPendingProof: boolean;
} {
  const verifiedPaidAmount = input.payments
    .filter((p) => p.status === PAYMENT_STATUS.VERIFIED)
    .reduce((sum, p) => sum + Math.round(Number(p.amount)), 0);
  const hasPendingProof = input.payments.some(
    (p) => p.status === PAYMENT_STATUS.PENDING && p.proof_image_path !== null
  );
  const eligibility = resolveCancellationEligibilityFromFlags({
    productionStatus: input.productionStatus,
    verifiedPaidAmount,
    hasPendingProof,
  });
  return { eligibility, verifiedPaidAmount, hasPendingProof };
}

function toNullableIsoTimestamp(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function buildCancellationInfo(input: {
  eligibility: CancellationEligibility;
  verifiedPaidAmount: number;
}): CancellationEligibilityDto {
  const canCancel = input.eligibility !== CANCELLATION_ELIGIBILITY.LOCKED;
  return {
    mode: input.eligibility,
    canCancel,
    requiresRefundDetails: canCancel && input.verifiedPaidAmount > 0,
    estimatedRefundAmount: canCancel ? Math.max(0, Math.round(input.verifiedPaidAmount)) : 0,
  };
}

export function resolveCustomerCancelRefundPlan(input: {
  verifiedPaidAmount: number;
  refundDetails: CustomerCancelRefundDetails | null;
}): CustomerCancelRefundPlan {
  const paid = Math.max(0, Math.round(input.verifiedPaidAmount));
  if (paid <= 0) {
    return {
      refundRequired: false,
      refundAmount: 0,
      refundStatus: REFUND_STATUS.NOT_REQUIRED,
      refundBankName: null,
      refundAccountNumber: null,
      refundAccountHolder: null,
    };
  }

  const bankName = input.refundDetails?.bankName.trim() ?? '';
  const accountNumber = input.refundDetails?.accountNumber.trim() ?? '';
  const accountHolder = input.refundDetails?.accountHolder.trim() ?? '';
  if (!bankName || !accountNumber || !accountHolder) {
    throw new AppError(
      'Data rekening refund (bank/e-wallet, nomor rekening, dan nama pemilik) wajib diisi karena pembayaran sudah terverifikasi.',
      400
    );
  }

  return {
    refundRequired: true,
    refundAmount: paid,
    refundStatus: REFUND_STATUS.PENDING_TRANSFER,
    refundBankName: bankName,
    refundAccountNumber: accountNumber,
    refundAccountHolder: accountHolder,
  };
}

export function mapOrderCancelRequest(
  row: Pick<
    OrderRow,
    | 'cancel_request_status'
    | 'cancel_request_reason'
    | 'cancel_request_refund_info'
    | 'cancel_requested_at'
    | 'cancel_request_resolved_at'
    | 'cancel_request_admin_note'
    | 'refund_required'
    | 'refund_amount'
    | 'refund_status'
    | 'refund_bank_name'
    | 'refund_account_number'
    | 'refund_account_holder'
    | 'refund_proof_storage_path'
    | 'refund_reference'
    | 'refunded_at'
  >,
  options: { maskSensitive?: boolean } = {}
): OrderCancelRequestDto {
  const maskSensitive = Boolean(options.maskSensitive);
  const rawAccountNumber = row.refund_account_number ?? null;
  const rawAccountHolder = row.refund_account_holder ?? null;

  return {
    status: row.cancel_request_status ?? CANCEL_REQUEST_STATUS.NONE,
    reason: row.cancel_request_reason ?? null,
    refundInfo: maskSensitive ? null : (row.cancel_request_refund_info ?? null),
    refundRequired: Boolean(row.refund_required),
    refundAmount: Math.round(Number(row.refund_amount ?? 0)),
    refundStatus: row.refund_status ?? REFUND_STATUS.NOT_REQUIRED,
    refundBankName: row.refund_bank_name ?? null,
    refundAccountNumber: maskSensitive ? maskAccountNumber(rawAccountNumber) : rawAccountNumber,
    refundAccountHolder:
      maskSensitive && rawAccountHolder ? maskCustomerName(rawAccountHolder) : rawAccountHolder,
    hasRefundProof: Boolean(row.refund_proof_storage_path),
    refundProofUrl: null,
    refundReference: row.refund_reference ?? null,
    refundedAt: toNullableIsoTimestamp(row.refunded_at),
    requestedAt: toNullableIsoTimestamp(row.cancel_requested_at),
    resolvedAt: toNullableIsoTimestamp(row.cancel_request_resolved_at),
    adminNote: row.cancel_request_admin_note ?? null,
  };
}

export interface OrderModelDeps {
  query?: typeof query;
  withTransaction?: typeof withTransaction;
}

export function buildUserCartFileRegex(userUuid: string): RegExp {
  const escapedUuid = userUuid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^carts\\/${escapedUuid}\\/[a-f0-9]{32}\\.(png|jpg|webp|svg|pdf)$`, 'i');
}

export function buildDesignTransferPlans(
  designTransfersByFromPath: ReadonlyMap<string, string>,
  remainingCartConfigs: ReadonlyArray<CartItemRow['config']>
): DesignFileTransferPlan[] {
  if (designTransfersByFromPath.size === 0) {
    return [];
  }

  const stillReferenced = new Set<string>();
  for (const remConfig of remainingCartConfigs) {
    for (const spot of remConfig.prints ?? []) {
      if (spot.fileRef) {
        stillReferenced.add(spot.fileRef);
      }
    }
  }

  const plans: DesignFileTransferPlan[] = [];
  for (const [fromPath, toPath] of designTransfersByFromPath.entries()) {
    plans.push({
      fromPath,
      toPath,
      mode: stillReferenced.has(fromPath) ? 'copy' : 'move',
    });
  }
  return plans;
}

function collectLookupIds(rows: readonly CartItemRow[], includeExtras = false): PricingLookupIds {
  const modelIds = new Set<number>();
  const fabricIds = new Set<number>();
  const fabricColorIds = new Set<number>();
  const sizeIds = new Set<number>();
  const printSizeIds = new Set<number>();

  for (const row of rows) {
    modelIds.add(row.model_id);
    fabricIds.add(row.fabric_id);
    if (row.config.fabricColorId !== null && row.config.fabricColorId !== undefined) {
      fabricColorIds.add(row.config.fabricColorId);
    }
    for (const s of row.config.sizes ?? []) {
      sizeIds.add(s.sizeId);
    }
    for (const p of row.config.prints ?? []) {
      printSizeIds.add(p.printSizeId);
    }
  }

  return {
    modelIds: [...modelIds],
    fabricIds: [...fabricIds],
    fabricColorIds: [...fabricColorIds],
    sizeIds: [...sizeIds],
    printSizeIds: [...printSizeIds],
    includeExtras,
  };
}

async function loadOrderDetailWithExecutor(
  executor: SqlQueryExecutor,
  transactionUuid: string,
  userId?: number
): Promise<OrderDetailRecord | null> {
  const orderResult =
    userId !== undefined
      ? await executor.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
           FROM orders
           WHERE transaction_uuid = $1
             AND user_id = $2
           LIMIT 1`,
          [transactionUuid, userId]
        )
      : await executor.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
           FROM orders
           WHERE transaction_uuid = $1
           LIMIT 1`,
          [transactionUuid]
        );

  const order = orderResult.rows[0];
  if (!order) {
    return null;
  }

  const [itemsRes, paymentsRes, qcRes, historyRes] = await Promise.all([
    executor.query<OrderItemRow>(
      `SELECT id, order_id, model_id, fabric_id, model_name, fabric_name, fabric_color_id,
              is_custom_color, color_name, color_hex, needs_design_help, production_notes,
              locked_base_price, locked_fabric_price, item_qty, line_subtotal
       FROM order_items
       WHERE order_id = $1
       ORDER BY id ASC`,
      [order.id]
    ),
    executor.query<OrderPaymentRow>(
      `SELECT ${PAYMENT_COLUMNS}
       FROM payments
       WHERE order_id = $1
       ORDER BY id ASC`,
      [order.id]
    ),
    executor.query<OrderQcPhotoRow>(
      `SELECT id, order_id, photo_path, created_at
       FROM order_qc_photos
       WHERE order_id = $1
       ORDER BY created_at ASC, id ASC`,
      [order.id]
    ),
    executor.query<OrderStatusHistoryRow>(
      `SELECT id, order_id, from_status, to_status, notes, created_at
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY created_at ASC, id ASC`,
      [order.id]
    ),
  ]);

  const itemIds = itemsRes.rows.map((item) => item.id);
  let itemSizes: OrderItemSizeRow[] = [];
  let itemPrints: OrderItemPrintRow[] = [];

  if (itemIds.length > 0) {
    const [sizesRes, printsRes] = await Promise.all([
      executor.query<OrderItemSizeRow>(
        `SELECT id, order_item_id, size_id, size_code, qty, locked_extra_charge
         FROM order_item_sizes
         WHERE order_item_id = ANY($1::bigint[])
         ORDER BY id ASC`,
        [itemIds]
      ),
      executor.query<OrderItemPrintRow>(
        `SELECT id, order_item_id, print_size_id, print_size_code, print_position,
                raw_design_file_path, design_file_name, locked_spot_price
         FROM order_item_prints
         WHERE order_item_id = ANY($1::bigint[])
         ORDER BY id ASC`,
        [itemIds]
      ),
    ]);
    itemSizes = sizesRes.rows;
    itemPrints = printsRes.rows;
  }

  return {
    order,
    items: itemsRes.rows,
    itemSizes,
    itemPrints,
    payments: paymentsRes.rows,
    qcPhotos: qcRes.rows,
    statusHistory: historyRes.rows,
  };
}

export function createOrderModel(deps: OrderModelDeps = {}): OrderRepository & TrackerRepository {
  const dbQuery = deps.query ?? query;
  const runInTransaction = deps.withTransaction ?? withTransaction;

  return {
    async createWebsiteOrderAtomic({
      userId,
      idempotencyKey,
      payload,
      authoritativeShipping,
      catalogRepo,
      executeDesignTransfers,
    }) {
      return runInTransaction(async (client) => {
        const userRes = await client.query<{
          id: number;
          user_uuid: string;
          full_name: string;
          whatsapp: string | null;
        }>(
          `SELECT id, user_uuid, full_name, whatsapp
           FROM users
           WHERE id = $1
             AND is_active = TRUE
           FOR UPDATE`,
          [userId]
        );
        const user = userRes.rows[0];
        if (!user) {
          throw new AppError('Akun pengguna tidak ditemukan atau tidak aktif.', 401);
        }

        if (idempotencyKey) {
          const existingOrderRes = await client.query<{
            id: number;
            user_id: number | null;
            transaction_uuid: string;
          }>(
            `SELECT id, user_id, transaction_uuid
             FROM orders
             WHERE idempotency_key = $1
             LIMIT 1`,
            [idempotencyKey]
          );
          const existingOrder = existingOrderRes.rows[0];
          if (existingOrder) {
            if (existingOrder.user_id !== userId) {
              throw new AppError('Idempotency-Key sudah digunakan.', 409);
            }
            return {
              transactionUuid: existingOrder.transaction_uuid,
              deduplicated: true,
            };
          }
        }

        const uniqueCartUuids = [...new Set(payload.cartItemUuids)];
        const cartRes = await client.query<CartItemRow>(
          `SELECT id, cart_item_uuid, user_id, model_id, fabric_id, config, config_version, created_at, updated_at
         FROM cart_items
         WHERE user_id = $1
           AND cart_item_uuid = ANY($2::uuid[])
         ORDER BY created_at ASC, id ASC
         FOR UPDATE`,
          [userId, uniqueCartUuids]
        );
        if (cartRes.rows.length !== uniqueCartUuids.length) {
          throw new AppError(
            'Sebagian item keranjang yang dipilih tidak ditemukan atau bukan milik Anda.',
            404
          );
        }

        const effectiveFulfillmentType: FulfillmentType =
          authoritativeShipping?.fulfillmentType ??
          (payload.shippingMethod === SHIPPING_METHOD.PICKUP ||
          payload.fulfillmentType === FULFILLMENT_TYPE.PICKUP
            ? FULFILLMENT_TYPE.PICKUP
            : FULFILLMENT_TYPE.SHIP);

        // Resolusi & validasi alamat / penerima sebelum kalkulasi
        let customerName: string;
        let customerWhatsapp: string;
        let provinceName: string | null = null;
        let cityName: string | null = null;
        let districtName: string | null = null;
        let postalCode: string | null = null;
        let fullAddress: string | null = null;

        if (effectiveFulfillmentType === FULFILLMENT_TYPE.SHIP) {
          if (payload.addressUuid) {
            const addrRes = await client.query<{
              recipient_name: string;
              recipient_whatsapp: string;
              province_name: string;
              city_name: string;
              district_name: string;
              postal_code: string;
              full_address: string;
            }>(
              `SELECT recipient_name, recipient_whatsapp, province_name, city_name,
                    district_name, postal_code, full_address
             FROM user_addresses
             WHERE address_uuid = $1
               AND user_id = $2
             LIMIT 1`,
              [payload.addressUuid, userId]
            );
            const addr = addrRes.rows[0];
            if (!addr) {
              throw new AppError('Alamat tersimpan tidak ditemukan.', 404);
            }
            customerName = addr.recipient_name;
            customerWhatsapp = addr.recipient_whatsapp;
            provinceName = addr.province_name;
            cityName = addr.city_name;
            districtName = addr.district_name;
            postalCode = addr.postal_code;
            fullAddress = addr.full_address;
          } else if (payload.address) {
            const normalizedWa = normalizeWhatsApp(payload.address.recipientWhatsapp);
            if (!normalizedWa) {
              throw new AppError(
                'Nomor WhatsApp penerima harus berformat 62xxxxxxxxxx atau 08xxxxxxxxxx.',
                400
              );
            }
            customerName = payload.address.recipientName.trim();
            customerWhatsapp = normalizedWa;
            provinceName = payload.address.provinceName.trim();
            cityName = payload.address.cityName.trim();
            districtName = payload.address.districtName.trim();
            postalCode = payload.address.postalCode.trim();
            fullAddress = payload.address.fullAddress.trim();
          } else {
            throw new AppError(
              'Pilih alamat tersimpan atau isi alamat pengiriman lengkap untuk opsi Kirim.',
              400
            );
          }
        } else {
          const rawName = (payload.pickupName ?? user.full_name).trim();
          const rawWa = payload.pickupWhatsapp ?? user.whatsapp;
          const normalizedWa = normalizeWhatsApp(rawWa);
          if (!rawName) {
            throw new AppError('Nama pengambil pesanan wajib diisi.', 400);
          }
          if (!normalizedWa) {
            throw new AppError(
              'Nomor WhatsApp wajib diisi dengan format yang valid untuk pengambilan.',
              400
            );
          }
          customerName = rawName;
          customerWhatsapp = normalizedWa;
        }

        // Hitung ulang harga & validasi Dynamic DP Gatekeeper dari katalog aktif server
        const lookup = collectLookupIds(cartRes.rows, (payload.extras?.length ?? 0) > 0);
        const refData = await catalogRepo.loadPricingReferenceData(lookup, client);

        const quote = calculateQuoteFromReferenceData(
          {
            items: cartRes.rows.map((row) => ({
              modelId: row.model_id,
              fabricId: row.fabric_id,
              isCustomColor: row.config.isCustomColor,
              fabricColorId: row.config.fabricColorId,
              colorName: row.config.colorName,
              colorHex: row.config.colorHex,
              sizes: row.config.sizes,
              prints: (row.config.prints ?? []).map((p) => ({
                printSizeId: p.printSizeId,
                printPosition: p.printPosition,
              })),
            })),
            extras: payload.extras,
          },
          refData
        );

        const paymentReq = resolveInitialPaymentRequirement(quote, payload.paymentScheme);

        let shippingResolved = authoritativeShipping;
        if (!shippingResolved) {
          const shippingCfgRes = await client.query<{ shipping_config: unknown }>(
            `SELECT shipping_config
             FROM app_settings
             WHERE setting_key = 'shipping_config'
             LIMIT 1`
          );
          const shippingConfig = normalizeShippingConfig(shippingCfgRes.rows[0]?.shipping_config);
          const weightStats = calculateOrderWeightGram(
            quote.items.map((item) => {
              const modelRow = refData.modelsById.get(item.modelId);
              return {
                weightGram:
                  typeof modelRow?.weight_gram === 'number'
                    ? modelRow.weight_gram
                    : SHIPPING_CONFIG_LIMITS.DEFAULT_MODEL_WEIGHT_GRAM,
                quantity: item.itemQty,
              };
            }),
            shippingConfig.packagingWeightGram
          );

          if (effectiveFulfillmentType === FULFILLMENT_TYPE.PICKUP) {
            if (!shippingConfig.enablePickup) {
              throw new AppError('Pengambilan langsung di workshop sedang dinonaktifkan.', 400);
            }
            const pickupOpt = buildPickupShippingOption();
            shippingResolved = {
              fulfillmentType: FULFILLMENT_TYPE.PICKUP,
              shippingMethod: SHIPPING_METHOD.PICKUP,
              courierCode: pickupOpt.courierCode,
              shippingService: pickupOpt.serviceCode,
              shippingEtd: pickupOpt.etd,
              shippingFee: 0,
              totalWeightGram: weightStats.totalWeightGram,
              chargeableWeightKg: weightStats.chargeableWeightKg,
            };
          } else {
            const rawCourier = payload.courierCode?.trim().toUpperCase() || '';
            const rawService =
              (payload.serviceCode ?? payload.shippingService)?.trim().toUpperCase() || '';
            if (!rawCourier || !rawService) {
              throw new AppError('Pilihan kurir dan layanan pengiriman wajib dipilih.', 400);
            }
            const calc = await shippingService.getShippingOptions({
              itemsWeightGram: weightStats.itemsWeightGram,
              packagingWeightGram: weightStats.packagingWeightGram,
              provinceId: payload.provinceId ?? payload.address?.provinceId ?? null,
              provinceName,
              regencyId: payload.regencyId ?? payload.address?.regencyId ?? null,
              districtId: payload.districtId ?? payload.address?.districtId ?? null,
              shippingConfig,
            });
            const matched = calc.options.find(
              (opt) =>
                opt.method === SHIPPING_METHOD.COURIER &&
                opt.courierCode.toUpperCase() === rawCourier &&
                opt.serviceCode.toUpperCase() === rawService
            );
            if (!matched) {
              throw new AppError(
                'Layanan kurir yang dipilih tidak tersedia untuk tujuan tersebut.',
                400
              );
            }
            shippingResolved = {
              fulfillmentType: FULFILLMENT_TYPE.SHIP,
              shippingMethod: SHIPPING_METHOD.COURIER,
              courierCode: matched.courierCode,
              shippingService: matched.serviceCode,
              shippingEtd: matched.etd,
              shippingFee: matched.cost,
              totalWeightGram: calc.totalWeightGram,
              chargeableWeightKg: calc.chargeableWeightKg,
            };
          }
        }

        const lockedShippingFee = shippingResolved.shippingFee;
        const lockedGrandTotal = quote.subtotalAmount + lockedShippingFee;
        const lockedDpRequiredAmount =
          paymentReq.paymentScheme === PAYMENT_SCHEME.FULL
            ? lockedGrandTotal
            : paymentReq.dpRequiredAmount;

        const dueHoursRes = await client.query<{ setting_value: string }>(
          `SELECT setting_value FROM app_settings WHERE setting_key = 'initial_payment_due_hours' LIMIT 1`
        );
        const parsedDueHours = Number.parseInt(dueHoursRes.rows[0]?.setting_value ?? '', 10);
        const paymentDueHours =
          Number.isInteger(parsedDueHours) && parsedDueHours > 0 ? parsedDueHours : 24;

        // Insert orders dengan retry jika order_code bentrok (23505)
        let insertedOrder: { id: number; transaction_uuid: string; order_code: string } | null =
          null;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const candidateCode = generateOrderCode();
          try {
            await client.query('SAVEPOINT sp_insert_order');
            const insertOrderRes = await client.query<{
              id: number;
              transaction_uuid: string;
              order_code: string;
            }>(
              `INSERT INTO orders (
               order_code, user_id, source, idempotency_key,
               customer_name, customer_whatsapp,
               fulfillment_type, shipping_method, province_name, city_name, district_name, postal_code, full_address,
               total_qty, total_weight_gram, dp_min_qty_snapshot, payment_scheme, dp_percent_snapshot,
               subtotal_amount, discount_amount, shipping_cost, dp_required_amount, remaining_balance,
               shipping_courier, shipping_service, shipping_etd,
               production_status, design_status, payment_due_at
             )
             VALUES (
               $1, $2, $3, $4,
               $5, $6,
               $7, $8, $9, $10, $11, $12, $13,
               $14, $15, $16, $17, $18,
               $19, 0, $20, $21, $22,
               $23, $24, $25,
               $26, $27, NOW() + ($28::int * INTERVAL '1 hour')
             )
             RETURNING id, transaction_uuid, order_code`,
              [
                candidateCode,
                userId,
                ORDER_SOURCE.WEBSITE,
                idempotencyKey,
                customerName,
                customerWhatsapp,
                shippingResolved.fulfillmentType,
                shippingResolved.shippingMethod,
                provinceName,
                cityName,
                districtName,
                postalCode,
                fullAddress,
                quote.totalQty,
                shippingResolved.totalWeightGram,
                quote.dpMinQty,
                paymentReq.paymentScheme,
                paymentReq.dpPercentSnapshot,
                quote.subtotalAmount,
                lockedShippingFee,
                lockedDpRequiredAmount,
                lockedGrandTotal,
                shippingResolved.courierCode,
                shippingResolved.shippingService,
                shippingResolved.shippingEtd,
                PRODUCTION_STATUS.NEW_ORDER,
                DESIGN_STATUS.PENDING,
                paymentDueHours,
              ]
            );
            await client.query('RELEASE SAVEPOINT sp_insert_order');
            insertedOrder = insertOrderRes.rows[0];
            break;
          } catch (err: unknown) {
            await client.query('ROLLBACK TO SAVEPOINT sp_insert_order');
            const pgErr = err as { code?: string; constraint?: string };
            if (pgErr.code === '23505' && pgErr.constraint === 'orders_order_code_key') {
              continue;
            }
            if (
              idempotencyKey &&
              pgErr.code === '23505' &&
              pgErr.constraint === 'orders_idempotency_key_key'
            ) {
              const raceOrderRes = await client.query<{
                user_id: number | null;
                transaction_uuid: string;
              }>(
                `SELECT user_id, transaction_uuid
               FROM orders
               WHERE idempotency_key = $1
               LIMIT 1`,
                [idempotencyKey]
              );
              const raceOrder = raceOrderRes.rows[0];
              if (raceOrder) {
                if (raceOrder.user_id !== userId) {
                  throw new AppError('Idempotency-Key sudah digunakan.', 409);
                }
                return {
                  transactionUuid: raceOrder.transaction_uuid,
                  deduplicated: true,
                };
              }
            }
            throw err;
          }
        }

        if (!insertedOrder) {
          throw new AppError('Gagal menghasilkan kode pesanan unik. Silakan coba lagi.', 500);
        }

        // Batch 13: snapshot Extra (subtotal_amount sudah memuat total Extra)
        if (quote.extras && quote.extras.length > 0) {
          await client.query(
            `UPDATE orders SET extras_json = $2::jsonb, extras_total = $3 WHERE id = $1`,
            [insertedOrder.id, JSON.stringify(quote.extras), quote.extrasTotalAmount ?? 0]
          );
        }

        const userFileRegex = buildUserCartFileRegex(user.user_uuid);
        const designTransfersByFromPath = new Map<string, string>();

        for (let i = 0; i < cartRes.rows.length; i += 1) {
          const cartRow = cartRes.rows[i]!;
          const breakdown = quote.items[i]!;
          const needsDesignHelp = (cartRow.config.prints ?? []).some((p) => p.needsDesignHelp);

          const itemRes = await client.query<{ id: number }>(
            `INSERT INTO order_items (
             order_id, model_id, fabric_id, model_name, fabric_name,
             fabric_color_id, is_custom_color, color_name, color_hex,
             needs_design_help, production_notes,
             locked_base_price, locked_fabric_price, item_qty, line_subtotal
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           RETURNING id`,
            [
              insertedOrder.id,
              breakdown.modelId,
              breakdown.fabricId,
              breakdown.modelName,
              breakdown.fabricName,
              breakdown.fabricColorId,
              breakdown.isCustomColor,
              breakdown.colorName,
              breakdown.colorHex,
              needsDesignHelp,
              cartRow.config.productionNotes ?? null,
              breakdown.basePrice,
              breakdown.fabricAdditionalPrice,
              breakdown.itemQty,
              breakdown.lineSubtotal,
            ]
          );
          const orderItemId = itemRes.rows[0]!.id;

          for (const sizeEntry of breakdown.sizes) {
            await client.query(
              `INSERT INTO order_item_sizes (
               order_item_id, size_id, size_code, qty, locked_extra_charge
             )
             VALUES ($1, $2, $3, $4, $5)`,
              [
                orderItemId,
                sizeEntry.sizeId,
                sizeEntry.sizeCode,
                sizeEntry.qty,
                sizeEntry.extraCharge,
              ]
            );
          }

          const configPrints = cartRow.config.prints ?? [];
          for (let pIdx = 0; pIdx < breakdown.prints.length; pIdx += 1) {
            const printBreakdown = breakdown.prints[pIdx]!;
            const configPrint = configPrints[pIdx];
            let targetDesignPath: string | null = null;
            let designFileName: string | null = null;

            if (configPrint && !configPrint.needsDesignHelp && configPrint.fileRef) {
              if (!userFileRegex.test(configPrint.fileRef)) {
                throw new AppError(
                  'Referensi file desain pada keranjang tidak valid atau bukan milik Anda.',
                  400
                );
              }
              const existingTargetPath = designTransfersByFromPath.get(configPrint.fileRef);
              const baseFile = path.posix.basename(configPrint.fileRef);
              targetDesignPath =
                existingTargetPath ?? `orders/${insertedOrder.transaction_uuid}/${baseFile}`;
              designFileName = configPrint.fileName ?? baseFile;
              if (!existingTargetPath) {
                designTransfersByFromPath.set(configPrint.fileRef, targetDesignPath);
              }
            }

            await client.query(
              `INSERT INTO order_item_prints (
               order_item_id, print_size_id, print_size_code, print_position,
               raw_design_file_path, design_file_name, locked_spot_price
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                orderItemId,
                printBreakdown.printSizeId,
                printBreakdown.printSizeCode,
                printBreakdown.printPosition,
                targetDesignPath,
                designFileName,
                printBreakdown.pricePerSpot,
              ]
            );
          }
        }

        const initialStage =
          paymentReq.paymentScheme === PAYMENT_SCHEME.DP ? PAYMENT_STAGE.DP : PAYMENT_STAGE.FULL;
        await client.query(
          `INSERT INTO payments (order_id, payment_stage, amount, status)
         VALUES ($1, $2, $3, $4)`,
          [insertedOrder.id, initialStage, lockedDpRequiredAmount, PAYMENT_STATUS.PENDING]
        );

        if (paymentReq.paymentScheme === PAYMENT_SCHEME.DP) {
          const settlementAmount = Math.max(0, lockedGrandTotal - lockedDpRequiredAmount);
          if (settlementAmount > 0) {
            await client.query(
              `INSERT INTO payments (order_id, payment_stage, amount, status)
               VALUES ($1, $2, $3, $4)`,
              [insertedOrder.id, PAYMENT_STAGE.SETTLEMENT, settlementAmount, PAYMENT_STATUS.PENDING]
            );
          }
        }

        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, notes)
         VALUES ($1, NULL, $2, $3)`,
          [insertedOrder.id, PRODUCTION_STATUS.NEW_ORDER, 'Pesanan dibuat dari keranjang website.']
        );

        // Hapus HANYA item keranjang yang di-checkout dalam transaksi yang sama
        await client.query(
          `DELETE FROM cart_items
         WHERE user_id = $1
           AND cart_item_uuid = ANY($2::uuid[])`,
          [userId, uniqueCartUuids]
        );

        if (designTransfersByFromPath.size > 0) {
          const remainingRes = await client.query<{ config: CartItemRow['config'] }>(
            `SELECT config
           FROM cart_items
           WHERE user_id = $1`,
            [userId]
          );
          const transferPlans = buildDesignTransferPlans(
            designTransfersByFromPath,
            remainingRes.rows.map((r) => r.config)
          );

          await executeDesignTransfers(transferPlans);
        }

        return {
          transactionUuid: insertedOrder.transaction_uuid,
          deduplicated: false,
        };
      });
    },

    async listOrdersByUser(userId, { page, limit }) {
      const offset = (page - 1) * limit;
      const countRes = await dbQuery<{ total: number }>(
        `SELECT COUNT(*)::int AS total
       FROM orders
       WHERE user_id = $1`,
        [userId]
      );
      const total = countRes.rows[0]?.total ?? 0;

      const rowsRes = await dbQuery<OrderSummaryRow>(
        `SELECT o.transaction_uuid,
              o.order_code,
              o.fulfillment_type,
              o.shipping_method,
              o.shipping_courier,
              o.shipping_service,
              o.shipping_etd,
              o.total_weight_gram,
              o.shipping_cost,
              o.total_qty,
              first_item.primary_item_name,
              first_item.primary_item_image_path,
              COALESCE(item_stats.item_count, 0)::int AS item_count,
              o.payment_scheme,
              o.dp_percent_snapshot,
              o.grand_total,
              o.dp_required_amount,
              o.remaining_balance,
              o.production_status,
              o.design_status,
              p.status AS initial_payment_status,
              (p.proof_image_path IS NOT NULL) AS initial_payment_has_proof,
              EXISTS (
                SELECT 1
                FROM payments pp
                WHERE pp.order_id = o.id
                  AND pp.status = 'PENDING'
                  AND pp.proof_image_path IS NOT NULL
              ) AS has_pending_proof,
              COALESCE(
                (
                  SELECT SUM(pv.amount)
                  FROM payments pv
                  WHERE pv.order_id = o.id
                    AND pv.status = 'VERIFIED'
                ),
                0
              )::numeric AS verified_paid_amount,
              o.cancel_request_status,
              o.cancel_request_reason,
              o.cancel_request_refund_info,
              o.cancel_requested_at,
              o.cancel_request_resolved_at,
              o.cancel_request_admin_note,
              o.refund_required,
              o.refund_amount,
              o.refund_status,
              o.refund_bank_name,
              o.refund_account_number,
              o.refund_account_holder,
              o.refund_proof_storage_path,
              o.refund_reference,
              o.refunded_at,
              o.shipped_at,
              o.received_at,
              o.received_by_role,
              o.payment_due_at,
              o.created_at
       FROM orders o
       LEFT JOIN LATERAL (
         SELECT oi.model_name AS primary_item_name,
                gm.image_path AS primary_item_image_path
         FROM order_items oi
         LEFT JOIN garment_models gm ON gm.id = oi.model_id
         WHERE oi.order_id = o.id
         ORDER BY oi.id ASC
         LIMIT 1
       ) first_item ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS item_count
         FROM order_items oi_cnt
         WHERE oi_cnt.order_id = o.id
       ) item_stats ON TRUE
       LEFT JOIN payments p
         ON p.order_id = o.id
        AND p.payment_stage = CASE
          WHEN o.payment_scheme = 'DP' THEN 'DP'::payment_stage_t
          ELSE 'FULL'::payment_stage_t
        END
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
      );

      return {
        rows: rowsRes.rows,
        total,
      };
    },

    async findOrderDetailByUuid(transactionUuid, userId) {
      return loadOrderDetailWithExecutor({ query: dbQuery }, transactionUuid, userId);
    },

    async findOrderByIdempotencyKey(idempotencyKey) {
      const res = await dbQuery<{ transaction_uuid: string; user_id: number | null }>(
        `SELECT transaction_uuid, user_id
         FROM orders
         WHERE idempotency_key = $1
         LIMIT 1`,
        [idempotencyKey]
      );
      const row = res.rows[0];
      if (!row) return null;
      return {
        transactionUuid: row.transaction_uuid,
        userId: row.user_id !== null ? Number(row.user_id) : null,
      };
    },

    async findOrderDetailByOrderCode(orderCode) {
      const orderRes = await dbQuery<{ transaction_uuid: string }>(
        `SELECT transaction_uuid
         FROM orders
         WHERE UPPER(order_code) = $1
         LIMIT 1`,
        [orderCode.trim().toUpperCase()]
      );
      const row = orderRes.rows[0];
      if (!row) {
        return null;
      }
      return loadOrderDetailWithExecutor({ query: dbQuery }, row.transaction_uuid);
    },

    async getSignedUrlExpirySeconds() {
      const settingsRes = await dbQuery<{ setting_value: string }>(
        `SELECT setting_value
         FROM app_settings
         WHERE setting_key = 'signed_url_expiry_seconds'
         LIMIT 1`
      );
      const parsed = Number.parseInt(settingsRes.rows[0]?.setting_value ?? '', 10);
      if (!Number.isInteger(parsed)) {
        return 3600;
      }
      return Math.min(86400, Math.max(60, parsed));
    },

    async findOrderPaymentsByTransactionUuid(transactionUuid) {
      const orderRes = await dbQuery<OrderRow>(
        `SELECT ${ORDER_COLUMNS}
       FROM orders
       WHERE transaction_uuid = $1
       LIMIT 1`,
        [transactionUuid]
      );
      const order = orderRes.rows[0];
      if (!order) {
        return null;
      }

      const paymentsRes = await dbQuery<OrderPaymentRow>(
        `SELECT ${PAYMENT_COLUMNS}
       FROM payments
       WHERE order_id = $1
       ORDER BY id ASC`,
        [order.id]
      );

      return {
        order,
        payments: paymentsRes.rows,
      };
    },

    async uploadPaymentProofAtomic({
      transactionUuid,
      paymentUuid,
      paymentMethod,
      paymentAccountId,
      processAndUploadProof,
    }) {
      return runInTransaction(async (client) => {
        const orderRes = await client.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
         FROM orders
         WHERE transaction_uuid = $1
         FOR UPDATE`,
          [transactionUuid]
        );
        const order = orderRes.rows[0];
        if (!order) {
          return null;
        }

        if (order.production_status === PRODUCTION_STATUS.CANCELLED) {
          throw new AppError(
            'Pesanan yang sudah dibatalkan tidak dapat menerima bukti pembayaran.',
            409
          );
        }

        const paymentRes = await client.query<OrderPaymentRow>(
          `SELECT ${PAYMENT_COLUMNS}
         FROM payments
         WHERE payment_uuid = $1
           AND order_id = $2
         FOR UPDATE`,
          [paymentUuid, order.id]
        );
        const payment = paymentRes.rows[0];
        if (!payment) {
          return null;
        }

        if (payment.status === PAYMENT_STATUS.VERIFIED) {
          throw new AppError('Pembayaran untuk tahap ini sudah terverifikasi.', 409);
        }

        if (paymentAccountId !== null) {
          const accountRes = await client.query<{
            id: number;
            method: PaymentMethod;
            is_active: boolean;
          }>(
            `SELECT id, method, is_active
           FROM payment_accounts
           WHERE id = $1
           LIMIT 1`,
            [paymentAccountId]
          );
          const account = accountRes.rows[0];
          if (!account || !account.is_active) {
            throw new AppError('Rekening atau QRIS pembayaran tidak ditemukan atau nonaktif.', 400);
          }
          if (account.method !== paymentMethod) {
            throw new AppError(
              `Metode pembayaran harus ${account.method === PAYMENT_METHOD.QRIS ? 'QRIS' : 'BANK_TRANSFER'} sesuai rekening yang dipilih.`,
              400
            );
          }
        }

        const uploaded = await processAndUploadProof(order.transaction_uuid, payment.payment_uuid);

        const updatedRes = await client.query<OrderPaymentRow>(
          `UPDATE payments
         SET payment_method = $1,
             payment_account_id = $2,
             proof_image_path = $3,
             status = $4,
             rejection_reason = NULL,
             proof_uploaded_at = NOW()
         WHERE id = $5
         RETURNING ${PAYMENT_COLUMNS}`,
          [paymentMethod, paymentAccountId, uploaded.path, PAYMENT_STATUS.PENDING, payment.id]
        );

        return {
          order,
          payment: updatedRes.rows[0],
          previousProofPath: payment.proof_image_path,
        };
      });
    },

    async customerCancelOrderAtomic({
      transactionUuid,
      userId,
      reason,
      refundInfo,
      refundDetails = null,
    }) {
      return runInTransaction(async (client) => {
        const orderRes =
          userId !== undefined
            ? await client.query<OrderRow>(
                `SELECT ${ORDER_COLUMNS}
                 FROM orders
                 WHERE transaction_uuid = $1
                   AND user_id = $2
                 FOR UPDATE`,
                [transactionUuid, userId]
              )
            : await client.query<OrderRow>(
                `SELECT ${ORDER_COLUMNS}
                 FROM orders
                 WHERE transaction_uuid = $1
                 FOR UPDATE`,
                [transactionUuid]
              );

        const order = orderRes.rows[0];
        if (!order) {
          return null;
        }

        const paymentsRes = await client.query<OrderPaymentRow>(
          `SELECT ${PAYMENT_COLUMNS}
           FROM payments
           WHERE order_id = $1
           ORDER BY id ASC
           FOR UPDATE`,
          [order.id]
        );

        const evaluation = evaluateCancellationEligibility({
          productionStatus: order.production_status,
          payments: paymentsRes.rows,
        });

        if (evaluation.eligibility === CANCELLATION_ELIGIBILITY.LOCKED) {
          throw new AppError(
            'Pesanan tidak dapat dibatalkan karena sudah masuk tahap produksi atau sudah selesai/dibatalkan.',
            409
          );
        }

        const trimmedReason = reason.trim();
        const trimmedRefundInfo = refundInfo?.trim() || null;

        if (evaluation.eligibility === CANCELLATION_ELIGIBILITY.INSTANT) {
          await client.query(
            `UPDATE orders
             SET production_status = $1,
                 cancelled_reason = $2,
                 cancelled_at = NOW(),
                 refunded_amount = 0,
                 cancel_request_status = $3,
                 cancel_request_reason = NULL,
                 cancel_request_refund_info = NULL,
                 cancel_requested_at = NULL,
                 cancel_request_resolved_at = NULL,
                 cancel_request_admin_note = NULL,
                 refund_required = FALSE,
                 refund_amount = 0,
                 refund_status = 'NOT_REQUIRED',
                 refund_bank_name = NULL,
                 refund_account_number = NULL,
                 refund_account_holder = NULL,
                 refund_proof_storage_path = NULL,
                 refund_reference = NULL,
                 refunded_by = NULL,
                 refunded_at = NULL
             WHERE id = $4`,
            [PRODUCTION_STATUS.CANCELLED, trimmedReason, CANCEL_REQUEST_STATUS.NONE, order.id]
          );

          await client.query(
            `INSERT INTO order_status_history (order_id, from_status, to_status, notes, changed_by)
             VALUES ($1, $2, $3, $4, NULL)`,
            [
              order.id,
              order.production_status,
              PRODUCTION_STATUS.CANCELLED,
              `Dibatalkan sendiri oleh pelanggan: ${trimmedReason}`,
            ]
          );

          return {
            action: 'INSTANT_CANCELLED' as const,
            transactionUuid: order.transaction_uuid,
          };
        }

        if (order.cancel_request_status === CANCEL_REQUEST_STATUS.PENDING) {
          throw new AppError(
            'Pengajuan pembatalan untuk pesanan ini sudah dikirim dan sedang ditinjau admin.',
            409
          );
        }

        const refundPlan = resolveCustomerCancelRefundPlan({
          verifiedPaidAmount: evaluation.verifiedPaidAmount,
          refundDetails,
        });

        await client.query(
          `UPDATE orders
           SET cancel_request_status = $1,
               cancel_request_reason = $2,
               cancel_request_refund_info = $3,
               cancel_requested_at = NOW(),
               cancel_request_resolved_at = NULL,
               cancel_request_admin_note = NULL,
               refund_required = $5,
               refund_amount = $6,
               refund_status = $7,
               refund_bank_name = $8,
               refund_account_number = $9,
               refund_account_holder = $10,
               refund_proof_storage_path = NULL,
               refund_reference = NULL,
               refunded_by = NULL,
               refunded_at = NULL
           WHERE id = $4`,
          [
            CANCEL_REQUEST_STATUS.PENDING,
            trimmedReason,
            trimmedRefundInfo,
            order.id,
            refundPlan.refundRequired,
            refundPlan.refundAmount,
            refundPlan.refundStatus,
            refundPlan.refundBankName,
            refundPlan.refundAccountNumber,
            refundPlan.refundAccountHolder,
          ]
        );

        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, notes, changed_by)
           VALUES ($1, $2, $3, $4, NULL)`,
          [
            order.id,
            order.production_status,
            order.production_status,
            `Pelanggan mengajukan pembatalan: ${trimmedReason}`,
          ]
        );

        return {
          action: 'REQUEST_SUBMITTED' as const,
          transactionUuid: order.transaction_uuid,
        };
      });
    },

    async setDeliveryProofAtomic({ transactionUuid, userId, proofPath }) {
      return runInTransaction(async (client) => {
        const orderRes = await client.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
           FROM orders
           WHERE transaction_uuid = $1
             AND user_id = $2
           FOR UPDATE`,
          [transactionUuid, userId]
        );
        const order = orderRes.rows[0];
        if (!order) return null;

        if (order.production_status !== PRODUCTION_STATUS.SHIPPING) {
          throw new AppError(
            'Foto bukti penerimaan hanya dapat diunggah saat pesanan dalam status Pengiriman / Siap Diambil.',
            409
          );
        }

        const previousProofPath = order.delivery_proof_storage_path ?? null;
        const updatedRes = await client.query<OrderRow>(
          `UPDATE orders
           SET delivery_proof_storage_path = $1
           WHERE id = $2
           RETURNING ${ORDER_COLUMNS}`,
          [proofPath, order.id]
        );

        return {
          order: updatedRes.rows[0] ?? order,
          previousProofPath,
        };
      });
    },

    async confirmOrderReceivedAtomic({ transactionUuid, userId, deliveryNote }) {
      return runInTransaction(async (client) => {
        const orderRes = await client.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
           FROM orders
           WHERE transaction_uuid = $1
             AND user_id = $2
           FOR UPDATE`,
          [transactionUuid, userId]
        );
        const order = orderRes.rows[0];
        if (!order) return null;

        if (order.production_status !== PRODUCTION_STATUS.SHIPPING) {
          throw new AppError(
            'Pesanan hanya dapat dikonfirmasi diterima saat berstatus Pengiriman / Siap Diambil.',
            409
          );
        }

        const cleanNote = deliveryNote?.trim() || null;
        await client.query(
          `UPDATE orders
           SET production_status = $1,
               completed_at = COALESCE(completed_at, NOW()),
               received_at = NOW(),
               received_by_role = $2,
               delivery_note = COALESCE($3, delivery_note)
           WHERE id = $4`,
          [PRODUCTION_STATUS.COMPLETED, RECEIVED_BY_ROLE.USER, cleanNote, order.id]
        );

        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, notes, changed_by)
           VALUES ($1, $2, $3, $4, NULL)`,
          [
            order.id,
            PRODUCTION_STATUS.SHIPPING,
            PRODUCTION_STATUS.COMPLETED,
            cleanNote
              ? `Pesanan dikonfirmasi diterima oleh pelanggan: ${cleanNote}`
              : 'Pesanan dikonfirmasi diterima oleh pelanggan.',
          ]
        );

        return { transactionUuid: order.transaction_uuid };
      });
    },

    async findOrderReviewsAndModels(orderId, modelIds) {
      const uniqueModelIds = [...new Set(modelIds.map((id) => Number(id)).filter((id) => id > 0))];
      const [reviewsRes, modelsRes] = await Promise.all([
        dbQuery<OrderReviewSummaryRow>(
          `SELECT pr.uuid,
                  pr.garment_model_id,
                  gm.slug AS model_slug,
                  gm.name AS model_name,
                  pr.rating,
                  pr.comment,
                  pr.photo_storage_path,
                  pr.photo_url,
                  pr.is_hidden,
                  pr.created_at
           FROM product_reviews pr
           INNER JOIN garment_models gm ON gm.id = pr.garment_model_id
           WHERE pr.order_id = $1
           ORDER BY pr.created_at ASC, pr.id ASC`,
          [orderId]
        ),
        uniqueModelIds.length > 0
          ? dbQuery<{ id: number; slug: string; image_path: string | null }>(
              `SELECT id, slug, image_path
               FROM garment_models
               WHERE id = ANY($1::bigint[])`,
              [uniqueModelIds]
            )
          : Promise.resolve({
              rows: [] as Array<{ id: number; slug: string; image_path: string | null }>,
            }),
      ]);

      const modelMetaById = new Map<number, { slug: string; image_path: string | null }>();
      for (const row of modelsRes.rows) {
        modelMetaById.set(Number(row.id), {
          slug: row.slug,
          image_path: row.image_path,
        });
      }

      return {
        reviews: reviewsRes.rows,
        modelMetaById,
      };
    },

    async resubmitOrderItemDesignAtomic({
      transactionUuid,
      userId,
      itemIndex,
      printIndex,
      sourceFilePath,
      fileName,
      customerNote,
      moveDesignFile,
    }) {
      return runInTransaction(async (client) => {
        const orderRes = await client.query<OrderRow>(
          `SELECT ${ORDER_COLUMNS}
           FROM orders
           WHERE transaction_uuid = $1
             AND user_id = $2
           FOR UPDATE`,
          [transactionUuid, userId]
        );
        const order = orderRes.rows[0];
        if (!order) return null;

        if (
          order.production_status === PRODUCTION_STATUS.COMPLETED ||
          order.production_status === PRODUCTION_STATUS.CANCELLED
        ) {
          throw new AppError(
            'Pesanan yang sudah selesai atau dibatalkan tidak dapat merevisi desain.',
            409
          );
        }

        if (order.design_status !== DESIGN_STATUS.NEED_REVISION) {
          throw new AppError('Pesanan ini tidak sedang dalam status perlu revisi desain.', 409);
        }

        const itemsRes = await client.query<OrderItemRow>(
          `SELECT id, order_id, model_id, fabric_id, model_name, fabric_name, fabric_color_id,
                  is_custom_color, color_name, color_hex, needs_design_help, production_notes,
                  locked_base_price, locked_fabric_price, item_qty, line_subtotal
           FROM order_items
           WHERE order_id = $1
           ORDER BY id ASC`,
          [order.id]
        );
        const targetItem = itemsRes.rows[itemIndex];
        if (!targetItem) {
          throw new AppError('Item pesanan yang dipilih untuk revisi tidak ditemukan.', 400);
        }

        const printsRes = await client.query<OrderItemPrintRow>(
          `SELECT id, order_item_id, print_size_id, print_size_code, print_position,
                  raw_design_file_path, design_file_name, locked_spot_price
           FROM order_item_prints
           WHERE order_item_id = $1
           ORDER BY id ASC`,
          [targetItem.id]
        );
        const targetPrint = printsRes.rows[printIndex];
        if (!targetPrint) {
          throw new AppError('Titik sablon pada item pesanan tidak ditemukan.', 400);
        }

        const safeBasename = path.posix.basename(sourceFilePath);
        if (!safeBasename || safeBasename === '.' || safeBasename === '..') {
          throw new AppError('Nama file desain revisi tidak valid.', 400);
        }

        const previousDesignPath = targetPrint.raw_design_file_path;
        const destinationPath = `orders/${order.transaction_uuid}/${safeBasename}`;
        await moveDesignFile(sourceFilePath, destinationPath);

        const cleanFileName = fileName?.trim() || safeBasename;
        await client.query(
          `UPDATE order_item_prints
           SET raw_design_file_path = $1,
               design_file_name = $2
           WHERE id = $3`,
          [destinationPath, cleanFileName, targetPrint.id]
        );

        await client.query(
          `UPDATE orders
           SET design_status = $1
           WHERE id = $2`,
          [DESIGN_STATUS.PENDING, order.id]
        );

        const cleanNote = customerNote?.trim() || null;
        const itemLabel = `${targetItem.model_name} (${targetPrint.print_position})`;
        const historyNote = cleanNote
          ? `Desain revisi diunggah pelanggan untuk ${itemLabel} (${cleanFileName}): ${cleanNote}`
          : `Desain revisi diunggah pelanggan untuk ${itemLabel} (${cleanFileName}).`;

        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, notes, changed_by)
           VALUES ($1, $2, $3, $4, NULL)`,
          [order.id, order.production_status, order.production_status, historyNote]
        );

        return {
          transactionUuid: order.transaction_uuid,
          orderCode: order.order_code,
          customerName: order.customer_name,
          itemLabel,
          previousDesignPath,
        };
      });
    },
  };
}

export const orderModel: OrderRepository & TrackerRepository = createOrderModel();

export default orderModel;
