import {
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  NOTIFICATION_TYPE,
  PRODUCTION_STATUS,
  SHIPPING_METHOD,
  buildOrderEstimatedLeadTime,
  buildTrackingUrl,
  getCourierByCode,
  getPaymentStageLabel,
  parseOrderExtras,
  type CreateOrderRequestDto,
  type CustomerCancelAction,
  type CustomerCancelOrderResponseDto,
  type OrderDetailDto,
  type OrderPaymentDto,
  type OrderPaymentsResponseDto,
  type OrderReviewSummaryDto,
  type OrderReviewableModelDto,
  type OrderSummaryDto,
  type PaginationMeta,
  type PaymentMethod,
  type PublicPaymentAccountDto,
  type ResubmitOrderItemDesignInput,
  type UploadDeliveryProofResultDto,
  type UploadPaymentProofResultDto,
} from '@yng/shared';
import { STORAGE_BUCKETS } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import catalogModel, { type CatalogRepository } from '../models/catalogModel.js';
import type { PaymentAccountRow } from '../models/masterModel.js';
import orderModel, {
  buildCancellationInfo,
  buildUserCartFileRegex,
  computeAutoCompleteAt,
  evaluateCancellationEligibility,
  mapOrderCancelRequest,
  resolveActivePaymentDeadline,
  resolveCancellationEligibilityFromFlags,
  resolveProductionStartedAt,
  type CustomerCancelRefundDetails,
  type DesignFileTransferPlan,
  type OrderDetailRecord,
  type OrderPaymentRow,
  type OrderRepository,
  type OrderRow,
} from '../models/orderModel.js';
import { processDeliveryProofImage, processPaymentProofImage } from './imageService.js';
import defaultNotificationService, {
  NOOP_NOTIFICATION_SERVICE,
  runNotificationSafely,
  type NotificationPublisher,
} from './notificationService.js';
import * as storageService from './storageService.js';
import defaultTelegramService, { type TelegramService } from './telegramService.js';
import defaultShippingService, { type ShippingService } from './shippingService.js';

export interface OrderServiceDeps {
  orderRepo?: OrderRepository;
  catalogRepo?: Pick<CatalogRepository, 'loadPricingReferenceData' | 'listActivePaymentAccounts'>;
  shippingService?: Pick<ShippingService, 'resolveAuthoritativeShippingSelection'>;
  storage?: {
    upload: typeof storageService.upload;
    download: typeof storageService.download;
    move: typeof storageService.move;
    remove: typeof storageService.remove;
    getSignedUrl: typeof storageService.getSignedUrl;
  };
  getPublicCatalogUrl?: (filePath: string | null) => string | null;
  processProofImage?: typeof processPaymentProofImage;
  processDeliveryProof?: typeof processDeliveryProofImage;
  telegram?: Pick<TelegramService, 'notifyNewOrder' | 'notifyPaymentProofUploaded'> & {
    notifyDesignResubmitted?: TelegramService['notifyDesignResubmitted'];
  };
  notifications?: NotificationPublisher;
}

function toPublicPaymentAccountDto(
  row: PaymentAccountRow,
  getPublicCatalogUrl: (filePath: string | null) => string | null
): PublicPaymentAccountDto {
  return {
    id: Number(row.id),
    method: row.method,
    providerName: row.provider_name,
    accountNumber: row.account_number,
    accountHolder: row.account_holder,
    qrImageUrl: getPublicCatalogUrl(row.qr_image_path),
    instructions: row.instructions,
  };
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIsoString(value: Date | string | null): string | null {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  return toIsoString(value);
}

async function resolveSignedUrlSafe(
  getSignedUrl: typeof storageService.getSignedUrl,
  bucket: typeof STORAGE_BUCKETS.PAYMENT_PROOFS | typeof STORAGE_BUCKETS.QC_PHOTOS,
  objectPath: string | null
): Promise<string | null> {
  if (!objectPath) return null;
  try {
    return await getSignedUrl(bucket, objectPath);
  } catch (err: unknown) {
    console.warn(`[OrderService] Gagal membuat signed URL (${bucket}):`, err);
    return null;
  }
}

async function mapPaymentRowToDto(
  payment: OrderPaymentRow,
  dpPercentSnapshot: number | null,
  getSignedUrl: typeof storageService.getSignedUrl
): Promise<OrderPaymentDto> {
  const proofImageUrl = await resolveSignedUrlSafe(
    getSignedUrl,
    STORAGE_BUCKETS.PAYMENT_PROOFS,
    payment.proof_image_path
  );

  return {
    paymentUuid: payment.payment_uuid,
    paymentStage: payment.payment_stage,
    paymentStageLabel: getPaymentStageLabel(payment.payment_stage, dpPercentSnapshot),
    paymentMethod: payment.payment_method,
    paymentAccountId:
      payment.payment_account_id !== null ? Number(payment.payment_account_id) : null,
    amount: Number(payment.amount),
    status: payment.status,
    hasProof: Boolean(payment.proof_image_path),
    proofImageUrl,
    rejectionReason: payment.rejection_reason,
    proofUploadedAt: toNullableIsoString(payment.proof_uploaded_at),
    verifiedAt: toNullableIsoString(payment.verified_at),
    createdAt: toIsoString(payment.created_at),
  };
}

async function mapOrderDetailRecordToDto(
  record: OrderDetailRecord,
  paymentAccounts: PublicPaymentAccountDto[],
  getSignedUrl: typeof storageService.getSignedUrl,
  reviewExtras: {
    reviews: OrderReviewSummaryDto[];
    reviewableModels: OrderReviewableModelDto[];
  } = { reviews: [], reviewableModels: [] }
): Promise<OrderDetailDto> {
  const { order, items, itemSizes, itemPrints, payments, qcPhotos, statusHistory } = record;

  const sizesByItemId = new Map<number, typeof itemSizes>();
  for (const s of itemSizes) {
    const list = sizesByItemId.get(s.order_item_id) ?? [];
    list.push(s);
    sizesByItemId.set(s.order_item_id, list);
  }

  const printsByItemId = new Map<number, typeof itemPrints>();
  for (const p of itemPrints) {
    const list = printsByItemId.get(p.order_item_id) ?? [];
    list.push(p);
    printsByItemId.set(p.order_item_id, list);
  }

  const [paymentDtos, qcPhotoDtos, refundProofUrl, deliveryProofUrl] = await Promise.all([
    Promise.all(
      payments.map((payment) =>
        mapPaymentRowToDto(payment, order.dp_percent_snapshot, getSignedUrl)
      )
    ),
    Promise.all(
      qcPhotos.map(async (photo) => {
        const signed = await resolveSignedUrlSafe(
          getSignedUrl,
          STORAGE_BUCKETS.QC_PHOTOS,
          photo.photo_path
        );
        return {
          photoUrl: signed ?? '',
          createdAt: toIsoString(photo.created_at),
        };
      })
    ),
    resolveSignedUrlSafe(
      getSignedUrl,
      STORAGE_BUCKETS.PAYMENT_PROOFS,
      order.refund_proof_storage_path ?? null
    ),
    resolveSignedUrlSafe(
      getSignedUrl,
      STORAGE_BUCKETS.QC_PHOTOS,
      order.delivery_proof_storage_path ?? null
    ),
  ]);

  const courierInfo = getCourierByCode(order.shipping_courier);
  const trackingUrl = buildTrackingUrl(order.shipping_courier, order.tracking_receipt_number);
  const cancelEvaluation = evaluateCancellationEligibility({
    productionStatus: order.production_status,
    payments,
  });

  return {
    transactionUuid: order.transaction_uuid,
    orderCode: order.order_code,
    source: order.source,
    customerName: order.customer_name,
    customerWhatsapp: order.customer_whatsapp,
    fulfillmentType: order.fulfillment_type,
    shippingMethod:
      order.shipping_method ??
      (order.fulfillment_type === FULFILLMENT_TYPE.PICKUP
        ? SHIPPING_METHOD.PICKUP
        : SHIPPING_METHOD.COURIER),
    provinceName: order.province_name,
    cityName: order.city_name,
    districtName: order.district_name,
    postalCode: order.postal_code,
    fullAddress: order.full_address,
    totalQty: Number(order.total_qty),
    totalWeightGram: Number(order.total_weight_gram ?? 0),
    dpMinQtySnapshot: Number(order.dp_min_qty_snapshot),
    isDpEligible: Boolean(order.is_dp_eligible),
    paymentScheme: order.payment_scheme,
    dpPercentSnapshot:
      order.dp_percent_snapshot !== null ? Number(order.dp_percent_snapshot) : null,
    subtotalAmount: Number(order.subtotal_amount),
    extras: parseOrderExtras(order.extras_json),
    extrasTotal: Number(order.extras_total ?? 0),
    discountAmount: Number(order.discount_amount),
    discountNote: order.discount_note,
    shippingCost: Number(order.shipping_cost),
    shippingFee: Number(order.shipping_cost),
    grandTotal: Number(order.grand_total),
    dpRequiredAmount: Number(order.dp_required_amount),
    remainingBalance: Number(order.remaining_balance),
    productionStatus: order.production_status,
    designStatus: order.design_status,
    designReviewNotes: order.design_review_notes,
    estimatedFinishDate: toNullableIsoString(order.estimated_finish_date),
    courierCode: order.shipping_courier,
    shippingCourier: order.shipping_courier,
    shippingService: order.shipping_service,
    shippingEtd: order.shipping_etd ?? null,
    trackingReceiptNumber: order.tracking_receipt_number,
    courierInfo,
    trackingUrl,
    shippedAt: toNullableIsoString(order.shipped_at),
    receivedAt: toNullableIsoString(order.received_at ?? null),
    receivedByRole: order.received_by_role ?? null,
    deliveryProofUrl,
    deliveryNote: order.delivery_note ?? null,
    canConfirmReceived: order.production_status === PRODUCTION_STATUS.SHIPPING,
    autoCompleteAt: computeAutoCompleteAt(order.production_status, order.shipped_at ?? null),
    paymentDueAt: toNullableIsoString(order.payment_due_at),
    paymentDeadlineAt: resolveActivePaymentDeadline(order, payments),
    estimatedLeadTime: buildOrderEstimatedLeadTime({
      totalQty: Number(order.total_qty),
      productionStatus: order.production_status,
      productionStartedAt: resolveProductionStartedAt(statusHistory),
      fallbackUpdatedAt: order.updated_at,
    }),
    canResubmitDesign:
      order.design_status === DESIGN_STATUS.NEED_REVISION &&
      order.production_status !== PRODUCTION_STATUS.COMPLETED &&
      order.production_status !== PRODUCTION_STATUS.CANCELLED,
    cancelledReason: order.cancelled_reason,
    cancelledAt: toNullableIsoString(order.cancelled_at),
    completedAt: toNullableIsoString(order.completed_at),
    cancelRequest: {
      ...mapOrderCancelRequest(order),
      refundProofUrl,
    },
    cancellationEligibility: cancelEvaluation.eligibility,
    cancellationInfo: buildCancellationInfo(cancelEvaluation),
    createdAt: toIsoString(order.created_at),
    updatedAt: toIsoString(order.updated_at),
    items: items.map((item) => ({
      modelName: item.model_name,
      fabricName: item.fabric_name,
      isCustomColor: item.is_custom_color,
      colorName: item.color_name,
      colorHex: item.color_hex,
      needsDesignHelp: item.needs_design_help,
      productionNotes: item.production_notes,
      lockedBasePrice: Number(item.locked_base_price),
      lockedFabricPrice: Number(item.locked_fabric_price),
      itemQty: Number(item.item_qty),
      lineSubtotal: Number(item.line_subtotal),
      sizes: (sizesByItemId.get(item.id) ?? []).map((s) => ({
        sizeCode: s.size_code,
        qty: Number(s.qty),
        lockedExtraCharge: Number(s.locked_extra_charge),
      })),
      prints: (printsByItemId.get(item.id) ?? []).map((p) => ({
        printSizeCode: p.print_size_code,
        printPosition: p.print_position,
        designFileName: p.design_file_name,
        hasDesignFile: Boolean(p.raw_design_file_path),
        lockedSpotPrice: Number(p.locked_spot_price),
      })),
    })),
    payments: paymentDtos,
    paymentAccounts,
    qcPhotos: qcPhotoDtos.filter((photo) => photo.photoUrl.length > 0),
    statusHistory: statusHistory.map((h) => ({
      fromStatus: h.from_status,
      toStatus: h.to_status,
      notes: h.notes,
      createdAt: toIsoString(h.created_at),
    })),
    reviews: reviewExtras.reviews,
    reviewableModels: reviewExtras.reviewableModels,
  };
}

function buildOrderPaymentsResponse(
  order: OrderRow,
  paymentDtos: OrderPaymentDto[],
  paymentAccounts: PublicPaymentAccountDto[]
): OrderPaymentsResponseDto {
  return {
    transactionUuid: order.transaction_uuid,
    orderCode: order.order_code,
    productionStatus: order.production_status,
    paymentScheme: order.payment_scheme,
    dpPercentSnapshot:
      order.dp_percent_snapshot !== null ? Number(order.dp_percent_snapshot) : null,
    grandTotal: Number(order.grand_total),
    remainingBalance: Number(order.remaining_balance),
    paymentDueAt: toNullableIsoString(order.payment_due_at),
    payments: paymentDtos,
    paymentAccounts,
  };
}

/**
 * Membangun service pesanan pelanggan (`/api/orders`, `/api/me/orders`, upload bukti bayar).
 */
export function createOrderService(deps: OrderServiceDeps = {}) {
  const orderRepo = deps.orderRepo ?? orderModel;
  const catalogRepo = deps.catalogRepo ?? catalogModel;
  const shippingSvc = deps.shippingService ?? (deps.orderRepo ? null : defaultShippingService);
  const storage = deps.storage ?? {
    upload: storageService.upload,
    download: storageService.download,
    move: storageService.move,
    remove: storageService.remove,
    getSignedUrl: storageService.getSignedUrl,
  };
  const getPublicCatalogUrl =
    deps.getPublicCatalogUrl ??
    ((filePath: string | null) =>
      filePath ? storageService.getPublicUrl(STORAGE_BUCKETS.CATALOG, filePath) : null);
  const processProof = deps.processProofImage ?? processPaymentProofImage;
  const processDeliveryProof = deps.processDeliveryProof ?? processDeliveryProofImage;
  const telegram = deps.telegram ?? defaultTelegramService;
  const notifications =
    deps.notifications ?? (deps.orderRepo ? NOOP_NOTIFICATION_SERVICE : defaultNotificationService);

  async function buildOrderDetailDto(
    record: OrderDetailRecord,
    paymentAccounts: PublicPaymentAccountDto[]
  ): Promise<OrderDetailDto> {
    if (
      !orderRepo.findOrderReviewsAndModels ||
      record.order.production_status !== PRODUCTION_STATUS.COMPLETED
    ) {
      return mapOrderDetailRecordToDto(record, paymentAccounts, storage.getSignedUrl);
    }

    const uniqueModelIds = [
      ...new Set(record.items.map((item) => Number(item.model_id)).filter((id) => id > 0)),
    ];
    const { reviews: reviewRows, modelMetaById } = await orderRepo.findOrderReviewsAndModels(
      record.order.id,
      uniqueModelIds
    );

    const reviews: OrderReviewSummaryDto[] = reviewRows.map((row) => ({
      uuid: row.uuid,
      garmentModelId: Number(row.garment_model_id),
      modelSlug: row.model_slug,
      modelName: row.model_name,
      rating: Number(row.rating),
      comment: row.comment,
      photoUrl:
        row.photo_url ??
        (row.photo_storage_path ? getPublicCatalogUrl(row.photo_storage_path) : null),
      isHidden: Boolean(row.is_hidden),
      createdAt: toIsoString(row.created_at),
    }));

    const reviewedModelIds = new Set(reviews.map((r) => r.garmentModelId));
    const seenModels = new Set<number>();
    const reviewableModels: OrderReviewableModelDto[] = [];
    for (const item of record.items) {
      const modelId = Number(item.model_id);
      if (modelId <= 0 || seenModels.has(modelId)) continue;
      seenModels.add(modelId);
      const meta = modelMetaById.get(modelId);
      reviewableModels.push({
        modelId,
        modelSlug: meta?.slug ?? `model-${modelId}`,
        modelName: item.model_name,
        modelImageUrl: getPublicCatalogUrl(meta?.image_path ?? null),
        alreadyReviewed: reviewedModelIds.has(modelId),
      });
    }

    return mapOrderDetailRecordToDto(record, paymentAccounts, storage.getSignedUrl, {
      reviews,
      reviewableModels,
    });
  }

  async function loadActivePaymentAccountDtos(): Promise<PublicPaymentAccountDto[]> {
    const rows = await catalogRepo.listActivePaymentAccounts();
    return rows.map((row) => toPublicPaymentAccountDto(row, getPublicCatalogUrl));
  }

  async function executeDesignTransfers(plans: DesignFileTransferPlan[]): Promise<void> {
    for (const plan of plans) {
      if (plan.mode === 'move') {
        await storage.move(STORAGE_BUCKETS.DESIGNS, plan.fromPath, plan.toPath);
      } else {
        const buffer = await storage.download(STORAGE_BUCKETS.DESIGNS, plan.fromPath);
        await storage.upload(STORAGE_BUCKETS.DESIGNS, plan.toPath, buffer, { upsert: true });
      }
    }
  }

  return {
    async checkoutFromCart(input: {
      userId: number;
      idempotencyKey: string | null;
      payload: CreateOrderRequestDto;
    }): Promise<{ order: OrderDetailDto; deduplicated: boolean }> {
      if (input.idempotencyKey && orderRepo.findOrderByIdempotencyKey) {
        const existingIdem = await orderRepo.findOrderByIdempotencyKey(input.idempotencyKey);
        if (existingIdem) {
          if (existingIdem.userId !== input.userId) {
            throw new AppError('Idempotency-Key sudah digunakan.', 409);
          }
          const [detail, paymentAccounts] = await Promise.all([
            orderRepo.findOrderDetailByUuid(existingIdem.transactionUuid, input.userId),
            loadActivePaymentAccountDtos(),
          ]);
          if (detail) {
            const orderDto = await mapOrderDetailRecordToDto(
              detail,
              paymentAccounts,
              storage.getSignedUrl
            );
            return {
              order: orderDto,
              deduplicated: true,
            };
          }
        }
      }

      const authoritativeShipping = shippingSvc
        ? await shippingSvc.resolveAuthoritativeShippingSelection({
            userId: input.userId,
            payload: input.payload,
          })
        : undefined;

      const fallbackFulfillment =
        input.payload.fulfillmentType ??
        (input.payload.shippingMethod === SHIPPING_METHOD.PICKUP
          ? FULFILLMENT_TYPE.PICKUP
          : FULFILLMENT_TYPE.SHIP);

      const normalizedPayload: CreateOrderRequestDto = {
        ...input.payload,
        fulfillmentType: authoritativeShipping?.fulfillmentType ?? fallbackFulfillment,
        shippingMethod:
          authoritativeShipping?.shippingMethod ??
          input.payload.shippingMethod ??
          (fallbackFulfillment === FULFILLMENT_TYPE.PICKUP
            ? SHIPPING_METHOD.PICKUP
            : SHIPPING_METHOD.COURIER),
        courierCode: authoritativeShipping?.courierCode ?? input.payload.courierCode,
        serviceCode:
          authoritativeShipping?.shippingService ??
          input.payload.serviceCode ??
          input.payload.shippingService,
      };

      const created = await orderRepo.createWebsiteOrderAtomic({
        userId: input.userId,
        idempotencyKey: input.idempotencyKey,
        payload: normalizedPayload,
        authoritativeShipping,
        catalogRepo,
        executeDesignTransfers,
      });

      const [detail, paymentAccounts] = await Promise.all([
        orderRepo.findOrderDetailByUuid(created.transactionUuid, input.userId),
        loadActivePaymentAccountDtos(),
      ]);
      if (!detail) {
        throw new AppError('Pesanan berhasil dibuat tetapi gagal dimuat kembali.', 500);
      }

      const orderDto = await buildOrderDetailDto(detail, paymentAccounts);
      if (!created.deduplicated) {
        void telegram.notifyNewOrder({
          orderCode: orderDto.orderCode,
          source: orderDto.source,
          customerName: orderDto.customerName,
          totalQty: orderDto.totalQty,
          grandTotal: orderDto.grandTotal,
          paymentScheme: orderDto.paymentScheme,
          dpPercentSnapshot: orderDto.dpPercentSnapshot,
          fulfillmentType: orderDto.fulfillmentType,
        });
        runNotificationSafely(
          () =>
            notifications.notifyAdmins({
              type: NOTIFICATION_TYPE.ORDER_CREATED,
              title: 'Pesanan Baru Masuk',
              message: `Pesanan #${orderDto.orderCode} dari ${orderDto.customerName} (${orderDto.totalQty} pcs).`,
              linkPath: `/admin/orders/${orderDto.transactionUuid}`,
              orderUuid: orderDto.transactionUuid,
            }),
          'OrderService'
        );
      }
      return {
        order: orderDto,
        deduplicated: created.deduplicated,
      };
    },

    async listMyOrders(input: {
      userId: number;
      page: number;
      limit: number;
    }): Promise<{ items: OrderSummaryDto[]; meta: PaginationMeta }> {
      const { rows, total } = await orderRepo.listOrdersByUser(input.userId, {
        page: input.page,
        limit: input.limit,
      });

      const items: OrderSummaryDto[] = rows.map((row) => {
        const cancelRequest = mapOrderCancelRequest(row);
        const cancellationEligibility = resolveCancellationEligibilityFromFlags({
          productionStatus: row.production_status,
          verifiedPaidAmount: Math.round(Number(row.verified_paid_amount ?? 0)),
          hasPendingProof: Boolean(row.has_pending_proof),
        });
        return {
          transactionUuid: row.transaction_uuid,
          orderCode: row.order_code,
          fulfillmentType: row.fulfillment_type,
          shippingMethod:
            row.shipping_method ??
            (row.fulfillment_type === FULFILLMENT_TYPE.PICKUP
              ? SHIPPING_METHOD.PICKUP
              : SHIPPING_METHOD.COURIER),
          courierCode: row.shipping_courier ?? null,
          shippingService: row.shipping_service ?? null,
          shippingEtd: row.shipping_etd ?? null,
          totalWeightGram: Number(row.total_weight_gram ?? 0),
          shippingFee: Number(row.shipping_cost ?? 0),
          totalQty: Number(row.total_qty),
          primaryItemName: row.primary_item_name ?? null,
          primaryItemImageUrl: getPublicCatalogUrl(row.primary_item_image_path ?? null),
          itemCount: Number(row.item_count ?? 0),
          paymentScheme: row.payment_scheme,
          dpPercentSnapshot:
            row.dp_percent_snapshot !== null ? Number(row.dp_percent_snapshot) : null,
          grandTotal: Number(row.grand_total),
          dpRequiredAmount: Number(row.dp_required_amount),
          remainingBalance: Number(row.remaining_balance),
          productionStatus: row.production_status,
          designStatus: row.design_status,
          initialPaymentStatus: row.initial_payment_status,
          initialPaymentHasProof: Boolean(row.initial_payment_has_proof),
          cancelRequestStatus: cancelRequest.status,
          cancelRequest,
          cancellationEligibility,
          shippedAt: toNullableIsoString(row.shipped_at ?? null),
          receivedAt: toNullableIsoString(row.received_at ?? null),
          receivedByRole: row.received_by_role ?? null,
          canConfirmReceived: row.production_status === PRODUCTION_STATUS.SHIPPING,
          autoCompleteAt: computeAutoCompleteAt(row.production_status, row.shipped_at ?? null),
          paymentDueAt: toNullableIsoString(row.payment_due_at),
          createdAt: toIsoString(row.created_at),
        };
      });

      return {
        items,
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / input.limit)),
        },
      };
    },

    async getMyOrderDetail(userId: number, transactionUuid: string): Promise<OrderDetailDto> {
      const [record, paymentAccounts] = await Promise.all([
        orderRepo.findOrderDetailByUuid(transactionUuid, userId),
        loadActivePaymentAccountDtos(),
      ]);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      const orderDto = await buildOrderDetailDto(record, paymentAccounts);
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.ORDER_RECEIVED,
            title: 'Pesanan Diterima Pelanggan',
            message: `Pelanggan telah mengonfirmasi penerimaan pesanan #${orderDto.orderCode}.`,
            linkPath: `/admin/orders/${orderDto.transactionUuid}`,
            orderUuid: orderDto.transactionUuid,
          }),
        'OrderService'
      );
      return orderDto;
    },

    async getOrderPayments(transactionUuid: string): Promise<OrderPaymentsResponseDto> {
      const [result, paymentAccounts] = await Promise.all([
        orderRepo.findOrderPaymentsByTransactionUuid(transactionUuid),
        loadActivePaymentAccountDtos(),
      ]);
      if (!result) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      const paymentDtos = await Promise.all(
        result.payments.map((payment) =>
          mapPaymentRowToDto(payment, result.order.dp_percent_snapshot, storage.getSignedUrl)
        )
      );
      return buildOrderPaymentsResponse(result.order, paymentDtos, paymentAccounts);
    },

    async uploadPaymentProof(input: {
      transactionUuid: string;
      paymentUuid: string;
      paymentMethod: PaymentMethod;
      paymentAccountId: number | null;
      buffer: Buffer;
    }): Promise<UploadPaymentProofResultDto> {
      let uploadedPath: string | null = null;
      let result: Awaited<ReturnType<OrderRepository['uploadPaymentProofAtomic']>>;

      try {
        result = await orderRepo.uploadPaymentProofAtomic({
          transactionUuid: input.transactionUuid,
          paymentUuid: input.paymentUuid,
          paymentMethod: input.paymentMethod,
          paymentAccountId: input.paymentAccountId,
          processAndUploadProof: async (orderUuid, paymentUuid) => {
            const processed = await processProof(input.buffer, orderUuid, paymentUuid);
            await storage.upload(STORAGE_BUCKETS.PAYMENT_PROOFS, processed.path, processed.buffer, {
              contentType: processed.mimeType,
              upsert: false,
            });
            uploadedPath = processed.path;
            return { path: processed.path };
          },
        });
      } catch (err: unknown) {
        if (uploadedPath) {
          try {
            await storage.remove(STORAGE_BUCKETS.PAYMENT_PROOFS, [uploadedPath]);
          } catch (cleanupErr: unknown) {
            console.warn(
              '[OrderService] Gagal membersihkan bukti bayar yang gagal disimpan:',
              cleanupErr
            );
          }
        }
        throw err;
      }

      if (!result) {
        throw new AppError('Pesanan atau tagihan pembayaran tidak ditemukan.', 404);
      }

      if (
        result.previousProofPath &&
        result.previousProofPath !== result.payment.proof_image_path
      ) {
        try {
          await storage.remove(STORAGE_BUCKETS.PAYMENT_PROOFS, [result.previousProofPath]);
        } catch (err: unknown) {
          console.warn('[OrderService] Gagal menghapus bukti bayar lama:', err);
        }
      }

      const paymentDto = await mapPaymentRowToDto(
        result.payment,
        result.order.dp_percent_snapshot,
        storage.getSignedUrl
      );

      void telegram.notifyPaymentProofUploaded({
        orderCode: result.order.order_code,
        paymentStageLabel: paymentDto.paymentStageLabel,
        amount: paymentDto.amount,
        paymentMethod: paymentDto.paymentMethod,
      });
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.PAYMENT_UPLOADED,
            title: 'Bukti Pembayaran Baru',
            message: `Bukti ${paymentDto.paymentStageLabel} untuk #${result.order.order_code} telah diunggah.`,
            linkPath: `/admin/orders/${result.order.transaction_uuid}`,
            orderUuid: result.order.transaction_uuid,
          }),
        'OrderService'
      );

      return {
        transactionUuid: result.order.transaction_uuid,
        orderCode: result.order.order_code,
        payment: paymentDto,
      };
    },

    async cancelMyOrder(input: {
      userId: number;
      transactionUuid: string;
      reason: string;
      refundInfo: string | null;
      refundDetails?: CustomerCancelRefundDetails | null;
    }): Promise<CustomerCancelOrderResponseDto> {
      const result = await orderRepo.customerCancelOrderAtomic({
        transactionUuid: input.transactionUuid,
        userId: input.userId,
        reason: input.reason,
        refundInfo: input.refundInfo,
        refundDetails: input.refundDetails ?? null,
      });
      if (!result) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const [record, paymentAccounts] = await Promise.all([
        orderRepo.findOrderDetailByUuid(result.transactionUuid, input.userId),
        loadActivePaymentAccountDtos(),
      ]);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const order = await buildOrderDetailDto(record, paymentAccounts);
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type:
              result.action === 'REQUEST_SUBMITTED'
                ? NOTIFICATION_TYPE.CANCEL_REQUESTED
                : NOTIFICATION_TYPE.ORDER_CANCELLED,
            title:
              result.action === 'REQUEST_SUBMITTED'
                ? order.cancelRequest.refundRequired
                  ? 'Pengajuan Batal & Refund'
                  : 'Pengajuan Pembatalan Pesanan'
                : 'Pesanan Dibatalkan Pelanggan',
            message:
              result.action === 'REQUEST_SUBMITTED'
                ? `Pelanggan mengajukan pembatalan untuk #${order.orderCode}: ${input.reason.trim()}`
                : `Pesanan #${order.orderCode} dibatalkan langsung oleh pelanggan: ${input.reason.trim()}`,
            linkPath: `/admin/orders/${order.transactionUuid}`,
            orderUuid: order.transactionUuid,
          }),
        'OrderService'
      );
      return {
        action: result.action,
        order,
      };
    },

    async uploadDeliveryProof(input: {
      userId: number;
      transactionUuid: string;
      buffer: Buffer;
    }): Promise<UploadDeliveryProofResultDto> {
      if (!orderRepo.setDeliveryProofAtomic) {
        throw new AppError('Operasi bukti penerimaan tidak didukung.', 500);
      }

      const existing = await orderRepo.findOrderDetailByUuid(input.transactionUuid, input.userId);
      if (!existing) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (existing.order.production_status !== PRODUCTION_STATUS.SHIPPING) {
        throw new AppError(
          'Foto bukti penerimaan hanya dapat diunggah saat pesanan dalam status Pengiriman / Siap Diambil.',
          409
        );
      }

      const processed = await processDeliveryProof(input.buffer, input.transactionUuid);
      await storage.upload(STORAGE_BUCKETS.QC_PHOTOS, processed.path, processed.buffer, {
        contentType: processed.mimeType,
        upsert: false,
      });

      let saved: { order: OrderRow; previousProofPath: string | null } | null;
      try {
        saved = await orderRepo.setDeliveryProofAtomic({
          transactionUuid: input.transactionUuid,
          userId: input.userId,
          proofPath: processed.path,
        });
      } catch (err: unknown) {
        try {
          await storage.remove(STORAGE_BUCKETS.QC_PHOTOS, [processed.path]);
        } catch (cleanupErr: unknown) {
          console.warn('[OrderService] Gagal membersihkan foto bukti terima yatim:', cleanupErr);
        }
        throw err;
      }

      if (!saved) {
        try {
          await storage.remove(STORAGE_BUCKETS.QC_PHOTOS, [processed.path]);
        } catch (cleanupErr: unknown) {
          console.warn('[OrderService] Gagal membersihkan foto bukti terima yatim:', cleanupErr);
        }
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (saved.previousProofPath && saved.previousProofPath !== processed.path) {
        try {
          await storage.remove(STORAGE_BUCKETS.QC_PHOTOS, [saved.previousProofPath]);
        } catch (cleanupErr: unknown) {
          console.warn('[OrderService] Gagal menghapus bukti terima lama:', cleanupErr);
        }
      }

      const signed = await resolveSignedUrlSafe(
        storage.getSignedUrl,
        STORAGE_BUCKETS.QC_PHOTOS,
        processed.path
      );

      return {
        transactionUuid: saved.order.transaction_uuid,
        deliveryProofUrl: signed ?? '',
      };
    },

    async confirmOrderReceived(input: {
      userId: number;
      transactionUuid: string;
      deliveryNote: string | null;
    }): Promise<OrderDetailDto> {
      if (!orderRepo.confirmOrderReceivedAtomic) {
        throw new AppError('Operasi konfirmasi penerimaan tidak didukung.', 500);
      }

      const confirmed = await orderRepo.confirmOrderReceivedAtomic({
        transactionUuid: input.transactionUuid,
        userId: input.userId,
        deliveryNote: input.deliveryNote,
      });
      if (!confirmed) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const [record, paymentAccounts] = await Promise.all([
        orderRepo.findOrderDetailByUuid(confirmed.transactionUuid, input.userId),
        loadActivePaymentAccountDtos(),
      ]);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      const orderDto = await buildOrderDetailDto(record, paymentAccounts);
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.ORDER_RECEIVED,
            title: 'Pesanan Diterima Pelanggan',
            message: `Pelanggan telah mengonfirmasi penerimaan pesanan #${orderDto.orderCode}.`,
            linkPath: `/admin/orders/${orderDto.transactionUuid}`,
            orderUuid: orderDto.transactionUuid,
          }),
        'OrderService'
      );
      return orderDto;
    },

    async cancelOrderByTracker(input: {
      transactionUuid: string;
      reason: string;
      refundInfo: string | null;
      refundDetails?: CustomerCancelRefundDetails | null;
    }): Promise<{ action: CustomerCancelAction; transactionUuid: string }> {
      const result = await orderRepo.customerCancelOrderAtomic({
        transactionUuid: input.transactionUuid,
        reason: input.reason,
        refundInfo: input.refundInfo,
        refundDetails: input.refundDetails ?? null,
      });
      if (!result) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return result;
    },

    async resubmitOrderItemDesign(input: {
      userId: number;
      userUuid: string;
      transactionUuid: string;
      payload: ResubmitOrderItemDesignInput;
    }): Promise<OrderDetailDto> {
      if (!orderRepo.resubmitOrderItemDesignAtomic) {
        throw new AppError('Operasi unggah ulang desain revisi tidak didukung.', 500);
      }

      const cleanFilePath = input.payload.filePath.trim();
      const ownCartRegex = buildUserCartFileRegex(input.userUuid);
      if (
        !ownCartRegex.test(cleanFilePath) ||
        cleanFilePath.includes('..') ||
        cleanFilePath.includes('://')
      ) {
        throw new AppError(
          'Path file desain revisi tidak valid atau bukan milik sesi unggahan Anda.',
          400
        );
      }

      const printIndex = input.payload.printIndex ?? 0;
      const result = await orderRepo.resubmitOrderItemDesignAtomic({
        transactionUuid: input.transactionUuid,
        userId: input.userId,
        itemIndex: input.payload.itemIndex,
        printIndex,
        sourceFilePath: cleanFilePath,
        fileName: input.payload.fileName ?? null,
        customerNote: input.payload.customerNote ?? null,
        moveDesignFile: async (fromPath, toPath) => {
          await storage.move(STORAGE_BUCKETS.DESIGNS, fromPath, toPath);
        },
      });

      if (!result) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (result.previousDesignPath && result.previousDesignPath !== cleanFilePath) {
        try {
          await storage.remove(STORAGE_BUCKETS.DESIGNS, [result.previousDesignPath]);
        } catch (cleanupErr: unknown) {
          console.warn('[OrderService] Gagal menghapus file desain lama pascarevisi:', cleanupErr);
        }
      }

      void telegram.notifyDesignResubmitted?.({
        orderCode: result.orderCode,
        customerName: result.customerName,
        itemLabel: result.itemLabel,
        customerNote: input.payload.customerNote?.trim() || null,
      });
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.DESIGN_RESUBMITTED,
            title: 'Revisi Desain Diunggah',
            message: `${result.customerName} mengunggah ulang desain untuk #${result.orderCode} (${result.itemLabel}).`,
            linkPath: `/admin/orders/${result.transactionUuid}`,
            orderUuid: result.transactionUuid,
          }),
        'OrderService'
      );

      const [record, paymentAccounts] = await Promise.all([
        orderRepo.findOrderDetailByUuid(result.transactionUuid, input.userId),
        loadActivePaymentAccountDtos(),
      ]);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      const orderDto = await buildOrderDetailDto(record, paymentAccounts);
      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.ORDER_RECEIVED,
            title: 'Pesanan Diterima Pelanggan',
            message: `Pelanggan telah mengonfirmasi penerimaan pesanan #${orderDto.orderCode}.`,
            linkPath: `/admin/orders/${orderDto.transactionUuid}`,
            orderUuid: orderDto.transactionUuid,
          }),
        'OrderService'
      );
      return orderDto;
    },
  };
}

export type OrderService = ReturnType<typeof createOrderService>;

export const orderService = createOrderService();

export default orderService;
