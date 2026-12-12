import {
  CANCEL_REQUEST_STATUS,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  NOTIFICATION_TYPE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  REFUND_STATUS,
  SHIPPING_METHOD,
  buildTrackingUrl,
  getCourierByCode,
  getPaymentStageLabel,
  getProductionStatusLabel,
  parseOrderExtras,
  type AdminCreateManualOrderRequestDto,
  type AdminKanbanBoardDto,
  type AdminOrderCardDto,
  type AdminOrderDetailDto,
  type AdminOrderQcPhotoDto,
  type AdminPaymentListItemDto,
  type AdminUpdateAddressRequestDto,
  type CourierCode,
  type DesignStatus,
  type PaginationMeta,
  type ProductionStatus,
  type Rupiah,
} from '@yng/shared';
import { STORAGE_BUCKETS } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import adminOrderModel, {
  assertValidStatusTransition,
  hasCompleteAddress,
  type AdminOrderListFilters,
  type AdminOrderListRow,
  type AdminOrderRepository,
  type AdminPaymentListFilters,
} from '../models/adminOrderModel.js';
import catalogModel, { type CatalogRepository } from '../models/catalogModel.js';
import {
  buildCancellationInfo,
  computeAutoCompleteAt,
  evaluateCancellationEligibility,
  mapOrderCancelRequest,
  resolveCancellationEligibilityFromFlags,
  type DesignFileTransferPlan,
  type OrderDetailRecord,
} from '../models/orderModel.js';
import { processQcPhotoImage, processRefundProofImage } from './imageService.js';
import { generateSpkPdfBuffer } from './spkService.js';
import * as storageService from './storageService.js';
import defaultNotificationService, {
  NOOP_NOTIFICATION_SERVICE,
  runNotificationSafely,
  type NotificationPublisher,
  type NotifyUserPayload,
} from './notificationService.js';
import defaultTelegramService, { type TelegramService } from './telegramService.js';

export { assertValidStatusTransition };

const KANBAN_COLUMN_ORDER: readonly ProductionStatus[] = [
  PRODUCTION_STATUS.NEW_ORDER,
  PRODUCTION_STATUS.PRINT_QUEUE,
  PRODUCTION_STATUS.PRESSING_QC,
  PRODUCTION_STATUS.AWAITING_SETTLEMENT,
  PRODUCTION_STATUS.SHIPPING,
];

export interface AdminOrderServiceDeps {
  adminOrderRepo?: AdminOrderRepository;
  catalogRepo?: Pick<CatalogRepository, 'loadPricingReferenceData'>;
  storage?: {
    upload: typeof storageService.upload;
    download: typeof storageService.download;
    move?: typeof storageService.move;
    remove: typeof storageService.remove;
    getSignedUrl: typeof storageService.getSignedUrl;
  };
  processQcPhoto?: typeof processQcPhotoImage;
  processRefundProof?: typeof processRefundProofImage;
  generateSpk?: typeof generateSpkPdfBuffer;
  telegram?: Pick<TelegramService, 'notifyNewOrder'>;
  notifications?: NotificationPublisher;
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
  bucket:
    | typeof STORAGE_BUCKETS.DESIGNS
    | typeof STORAGE_BUCKETS.PAYMENT_PROOFS
    | typeof STORAGE_BUCKETS.QC_PHOTOS,
  objectPath: string | null,
  expiresIn: number
): Promise<string | null> {
  if (!objectPath) return null;
  try {
    return await getSignedUrl(bucket, objectPath, expiresIn);
  } catch (err: unknown) {
    console.warn(`[AdminOrderService] Gagal membuat signed URL (${bucket}):`, err);
    return null;
  }
}

function mapAdminOrderCard(row: AdminOrderListRow): AdminOrderCardDto {
  const cancelRequest = mapOrderCancelRequest(row);
  const cancellationEligibility = resolveCancellationEligibilityFromFlags({
    productionStatus: row.production_status,
    verifiedPaidAmount: Math.round(Number(row.verified_paid_amount ?? 0)),
    hasPendingProof: Boolean(row.has_pending_proof),
  });

  return {
    id: Number(row.id),
    transactionUuid: row.transaction_uuid,
    orderCode: row.order_code,
    source: row.source,
    customerName: row.customer_name,
    customerWhatsapp: row.customer_whatsapp,
    fulfillmentType: row.fulfillment_type,
    shippingMethod:
      row.shipping_method ??
      (row.fulfillment_type === FULFILLMENT_TYPE.PICKUP
        ? SHIPPING_METHOD.PICKUP
        : SHIPPING_METHOD.COURIER),
    totalQty: Number(row.total_qty),
    totalWeightGram: Number(row.total_weight_gram ?? 0),
    paymentScheme: row.payment_scheme,
    dpPercentSnapshot: row.dp_percent_snapshot !== null ? Number(row.dp_percent_snapshot) : null,
    shippingFee: Number(row.shipping_cost ?? 0),
    grandTotal: Number(row.grand_total),
    remainingBalance: Number(row.remaining_balance),
    productionStatus: row.production_status,
    designStatus: row.design_status,
    initialPaymentStatus: row.initial_payment_status,
    initialPaymentHasProof: Boolean(row.initial_payment_has_proof),
    hasPendingProof: Boolean(row.has_pending_proof),
    readyToProcess:
      row.production_status === PRODUCTION_STATUS.NEW_ORDER &&
      row.design_status === DESIGN_STATUS.APPROVED &&
      row.initial_payment_status === PAYMENT_STATUS.VERIFIED,
    addressIncomplete: row.fulfillment_type === FULFILLMENT_TYPE.SHIP && !hasCompleteAddress(row),
    hasCustomColor: Boolean(row.has_custom_color),
    qcPhotoCount: Number(row.qc_photo_count),
    courierCode: row.shipping_courier,
    shippingCourier: row.shipping_courier,
    shippingService: row.shipping_service ?? null,
    shippingEtd: row.shipping_etd ?? null,
    trackingReceiptNumber: row.tracking_receipt_number,
    paymentDueAt: toNullableIsoString(row.payment_due_at),
    estimatedFinishDate: toNullableIsoString(row.estimated_finish_date),
    cancelRequestStatus: cancelRequest.status,
    cancelRequest,
    cancellationEligibility,
    createdAt: toIsoString(row.created_at),
  };
}

/**
 * Membangun service operasional pesanan admin (`/api/admin/orders/*` & `/api/admin/payments/*`).
 */
export function createAdminOrderService(deps: AdminOrderServiceDeps = {}) {
  const repo = deps.adminOrderRepo ?? adminOrderModel;
  const catalogRepo = deps.catalogRepo ?? catalogModel;
  const telegram = deps.telegram ?? defaultTelegramService;
  const notifications =
    deps.notifications ??
    (deps.adminOrderRepo ? NOOP_NOTIFICATION_SERVICE : defaultNotificationService);

  function notifyCustomerIfLinked(
    userId: number | null | undefined,
    payload: Omit<NotifyUserPayload, 'userId'>
  ): void {
    if (userId === null || userId === undefined || userId <= 0) {
      return;
    }
    runNotificationSafely(
      () => notifications.notifyUser({ userId, ...payload }),
      'AdminOrderService'
    );
  }
  const storage = deps.storage ?? {
    upload: storageService.upload,
    download: storageService.download,
    move: storageService.move,
    remove: storageService.remove,
    getSignedUrl: storageService.getSignedUrl,
  };
  const moveInStorage: typeof storageService.move = deps.storage
    ? (deps.storage.move ??
      (async (bucket, fromPath, toPath) => {
        const buf = await storage.download(bucket, fromPath);
        await storage.upload(bucket, toPath, buf, { upsert: true });
        await storage.remove(bucket, [fromPath]);
        return { message: 'Moved' };
      }))
    : storageService.move;
  const processQcPhoto = deps.processQcPhoto ?? processQcPhotoImage;
  const processRefundProof = deps.processRefundProof ?? processRefundProofImage;
  const generateSpk = deps.generateSpk ?? generateSpkPdfBuffer;

  async function mapDetailRecordToAdminDto(
    record: OrderDetailRecord
  ): Promise<AdminOrderDetailDto> {
    const { order, items, itemSizes, itemPrints, payments, qcPhotos, statusHistory } = record;
    const expirySeconds = await repo.getSignedUrlExpirySeconds();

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

    const printUrlMap = new Map<number, string | null>();
    await Promise.all(
      itemPrints.map(async (print) => {
        const url = await resolveSignedUrlSafe(
          storage.getSignedUrl,
          STORAGE_BUCKETS.DESIGNS,
          print.raw_design_file_path,
          expirySeconds
        );
        printUrlMap.set(print.id, url);
      })
    );

    const [paymentDtos, qcPhotoDtos, refundProofUrl, deliveryProofUrl] = await Promise.all([
      Promise.all(
        payments.map(async (payment) => {
          const proofImageUrl = await resolveSignedUrlSafe(
            storage.getSignedUrl,
            STORAGE_BUCKETS.PAYMENT_PROOFS,
            payment.proof_image_path,
            expirySeconds
          );
          return {
            paymentUuid: payment.payment_uuid,
            paymentStage: payment.payment_stage,
            paymentStageLabel: getPaymentStageLabel(
              payment.payment_stage,
              order.dp_percent_snapshot,
              order.shipping_cost
            ),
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
        })
      ),
      Promise.all(
        qcPhotos.map(async (photo): Promise<AdminOrderQcPhotoDto> => {
          const signed = await resolveSignedUrlSafe(
            storage.getSignedUrl,
            STORAGE_BUCKETS.QC_PHOTOS,
            photo.photo_path,
            expirySeconds
          );
          return {
            id: Number(photo.id),
            photoUrl: signed ?? '',
            createdAt: toIsoString(photo.created_at),
          };
        })
      ),
      resolveSignedUrlSafe(
        storage.getSignedUrl,
        STORAGE_BUCKETS.PAYMENT_PROOFS,
        order.refund_proof_storage_path ?? null,
        expirySeconds
      ),
      resolveSignedUrlSafe(
        storage.getSignedUrl,
        STORAGE_BUCKETS.QC_PHOTOS,
        order.delivery_proof_storage_path ?? null,
        expirySeconds
      ),
    ]);

    const courierInfo = getCourierByCode(order.shipping_courier);
    const trackingUrl = buildTrackingUrl(order.shipping_courier, order.tracking_receipt_number);
    const initialPayment = payments.find(
      (p) => p.payment_stage === (order.payment_scheme === 'DP' ? 'DP' : 'FULL')
    );
    const cancelEvaluation = evaluateCancellationEligibility({
      productionStatus: order.production_status,
      payments,
    });

    return {
      id: Number(order.id),
      transactionUuid: order.transaction_uuid,
      orderCode: order.order_code,
      userId: order.user_id !== null ? Number(order.user_id) : null,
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
      refundedAmount: Number(order.refunded_amount),
      productionStatus: order.production_status,
      designStatus: order.design_status,
      designReviewNotes: order.design_review_notes,
      adminNotes: order.admin_notes,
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
      cancelledReason: order.cancelled_reason,
      cancelledAt: toNullableIsoString(order.cancelled_at),
      completedAt: toNullableIsoString(order.completed_at),
      readyToProcess:
        order.production_status === PRODUCTION_STATUS.NEW_ORDER &&
        order.design_status === DESIGN_STATUS.APPROVED &&
        initialPayment?.status === PAYMENT_STATUS.VERIFIED,
      addressIncomplete:
        order.fulfillment_type === FULFILLMENT_TYPE.SHIP && !hasCompleteAddress(order),
      cancelRequest: {
        ...mapOrderCancelRequest(order),
        refundProofUrl,
      },
      cancellationEligibility: cancelEvaluation.eligibility,
      cancellationInfo: buildCancellationInfo(cancelEvaluation),
      createdAt: toIsoString(order.created_at),
      updatedAt: toIsoString(order.updated_at),
      items: items.map((item) => ({
        id: Number(item.id),
        modelId: Number(item.model_id),
        fabricId: Number(item.fabric_id),
        fabricColorId: item.fabric_color_id !== null ? Number(item.fabric_color_id) : null,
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
          id: Number(p.id),
          printSizeCode: p.print_size_code,
          printPosition: p.print_position,
          designFileName: p.design_file_name,
          hasDesignFile: Boolean(p.raw_design_file_path),
          designFileUrl: printUrlMap.get(p.id) ?? null,
          lockedSpotPrice: Number(p.locked_spot_price),
        })),
      })),
      payments: paymentDtos,
      qcPhotos: qcPhotoDtos.filter((photo) => photo.photoUrl.length > 0),
      statusHistory: statusHistory.map((h) => ({
        fromStatus: h.from_status,
        toStatus: h.to_status,
        notes: h.notes,
        createdAt: toIsoString(h.created_at),
      })),
    };
  }

  return {
    async listOrders(
      filters: AdminOrderListFilters
    ): Promise<{ items: AdminOrderCardDto[]; meta: PaginationMeta }> {
      const { rows, total } = await repo.listOrders(filters);
      return {
        items: rows.map(mapAdminOrderCard),
        meta: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.limit)),
        },
      };
    },

    async getKanbanBoard(): Promise<AdminKanbanBoardDto> {
      const { activeRows, completedCount, cancelledCount } = await repo.listKanbanOrders();
      const grouped = new Map<ProductionStatus, AdminOrderCardDto[]>();
      for (const status of KANBAN_COLUMN_ORDER) {
        grouped.set(status, []);
      }

      for (const row of activeRows) {
        const list = grouped.get(row.production_status);
        if (list) {
          list.push(mapAdminOrderCard(row));
        }
      }

      return {
        columns: KANBAN_COLUMN_ORDER.map((status) => {
          const orders = grouped.get(status) ?? [];
          return {
            status,
            label: getProductionStatusLabel(status),
            count: orders.length,
            orders,
          };
        }),
        archivedCounts: {
          completed: completedCount,
          cancelled: cancelledCount,
        },
      };
    },

    async getOrderDetail(transactionUuid: string): Promise<AdminOrderDetailDto> {
      const record = await repo.findOrderDetailByUuid(transactionUuid);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return mapDetailRecordToAdminDto(record);
    },

    async transitionStatus(input: {
      transactionUuid: string;
      toStatus: ProductionStatus;
      notes: string | null;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.transitionStatusAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const nextStatusLabel = getProductionStatusLabel(
        record.order.production_status,
        record.order.fulfillment_type
      );
      let statusMessage = `Status pesanan #${record.order.order_code} diperbarui menjadi ${nextStatusLabel}.`;
      if (record.order.production_status === PRODUCTION_STATUS.SHIPPING) {
        if (record.order.fulfillment_type === FULFILLMENT_TYPE.PICKUP) {
          statusMessage = `Pesanan #${record.order.order_code} sudah selesai diproduksi dan siap diambil di workshop.`;
        } else {
          const courierText = record.order.shipping_courier
            ? ` via ${record.order.shipping_courier}`
            : '';
          const receiptText = record.order.tracking_receipt_number
            ? ` (Resi: ${record.order.tracking_receipt_number})`
            : '';
          statusMessage = `Pesanan #${record.order.order_code} sedang dikirim${courierText}${receiptText}.`;
        }
      }

      notifyCustomerIfLinked(record.order.user_id, {
        type: NOTIFICATION_TYPE.STATUS_UPDATED,
        title: `Status Pesanan: ${nextStatusLabel}`,
        message: statusMessage,
        linkPath: `/pesanan/${record.order.transaction_uuid}`,
        orderUuid: record.order.transaction_uuid,
      });

      return mapDetailRecordToAdminDto(record);
    },

    async reviewDesign(input: {
      transactionUuid: string;
      designStatus: DesignStatus;
      designReviewNotes: string | null;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.reviewDesignAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (input.designStatus === DESIGN_STATUS.APPROVED) {
        notifyCustomerIfLinked(record.order.user_id, {
          type: NOTIFICATION_TYPE.DESIGN_APPROVED,
          title: 'Desain Disetujui',
          message: `Desain pesanan #${record.order.order_code} telah disetujui dan siap masuk antrean produksi.`,
          linkPath: `/pesanan/${record.order.transaction_uuid}`,
          orderUuid: record.order.transaction_uuid,
        });
      } else if (input.designStatus === DESIGN_STATUS.NEED_REVISION) {
        const noteSuffix = input.designReviewNotes?.trim()
          ? ` Catatan: ${input.designReviewNotes.trim()}`
          : '';
        notifyCustomerIfLinked(record.order.user_id, {
          type: NOTIFICATION_TYPE.DESIGN_REVISION,
          title: 'Revisi Desain Diperlukan',
          message: `Desain pesanan #${record.order.order_code} memerlukan revisi sebelum diproduksi.${noteSuffix}`,
          linkPath: `/pesanan/${record.order.transaction_uuid}`,
          orderUuid: record.order.transaction_uuid,
        });
      }

      return mapDetailRecordToAdminDto(record);
    },

    async cancelOrder(input: {
      transactionUuid: string;
      reason: string;
      refundedAmount?: Rupiah;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.cancelOrderAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      notifyCustomerIfLinked(record.order.user_id, {
        type: NOTIFICATION_TYPE.ORDER_CANCELLED,
        title: 'Pesanan Dibatalkan',
        message: `Pesanan #${record.order.order_code} dibatalkan oleh admin. Alasan: ${input.reason.trim()}`,
        linkPath: `/pesanan/${record.order.transaction_uuid}`,
        orderUuid: record.order.transaction_uuid,
      });

      return mapDetailRecordToAdminDto(record);
    },

    async rejectCancelRequest(input: {
      transactionUuid: string;
      adminNote: string;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.rejectCancelRequestAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      notifyCustomerIfLinked(record.order.user_id, {
        type: NOTIFICATION_TYPE.CANCEL_REJECTED,
        title: 'Pengajuan Pembatalan Ditolak',
        message: `Pengajuan pembatalan untuk #${record.order.order_code} ditolak: ${input.adminNote.trim()}`,
        linkPath: `/pesanan/${record.order.transaction_uuid}`,
        orderUuid: record.order.transaction_uuid,
      });

      return mapDetailRecordToAdminDto(record);
    },

    async uploadRefundProof(input: {
      transactionUuid: string;
      buffer: Buffer;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const existing = await repo.findOrderDetailByUuid(input.transactionUuid);
      if (!existing) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (
        existing.order.production_status === PRODUCTION_STATUS.CANCELLED ||
        existing.order.production_status === PRODUCTION_STATUS.COMPLETED
      ) {
        throw new AppError(
          'Bukti refund tidak dapat diunggah karena pesanan sudah selesai atau dibatalkan.',
          409
        );
      }

      if (
        existing.order.cancel_request_status !== CANCEL_REQUEST_STATUS.PENDING ||
        !existing.order.refund_required ||
        existing.order.refund_status !== REFUND_STATUS.PENDING_TRANSFER
      ) {
        throw new AppError(
          'Pesanan tidak memiliki pengajuan pembatalan yang menunggu transfer refund.',
          409
        );
      }

      const processed = await processRefundProof(input.buffer, input.transactionUuid);
      await storage.upload(STORAGE_BUCKETS.PAYMENT_PROOFS, processed.path, processed.buffer, {
        contentType: processed.mimeType,
        upsert: false,
      });

      let saved: Awaited<ReturnType<AdminOrderRepository['setRefundProofAtomic']>>;
      try {
        saved = await repo.setRefundProofAtomic({
          transactionUuid: input.transactionUuid,
          proofPath: processed.path,
        });
      } catch (err: unknown) {
        try {
          await storage.remove(STORAGE_BUCKETS.PAYMENT_PROOFS, [processed.path]);
        } catch (cleanupErr: unknown) {
          console.warn('[AdminOrderService] Gagal membersihkan bukti refund yatim:', cleanupErr);
        }
        throw err;
      }

      if (!saved) {
        try {
          await storage.remove(STORAGE_BUCKETS.PAYMENT_PROOFS, [processed.path]);
        } catch (cleanupErr: unknown) {
          console.warn('[AdminOrderService] Gagal membersihkan bukti refund yatim:', cleanupErr);
        }
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (saved.previousPath && saved.previousPath !== processed.path) {
        try {
          await storage.remove(STORAGE_BUCKETS.PAYMENT_PROOFS, [saved.previousPath]);
        } catch (cleanupErr: unknown) {
          console.warn('[AdminOrderService] Gagal menghapus bukti refund lama:', cleanupErr);
        }
      }

      return mapDetailRecordToAdminDto(saved.detail);
    },

    async completeRefund(input: {
      transactionUuid: string;
      refundReference: string | null;
      adminNote: string | null;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.completeRefundAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const refText = input.refundReference?.trim()
        ? ` (Ref: ${input.refundReference.trim()})`
        : '';
      notifyCustomerIfLinked(record.order.user_id, {
        type: NOTIFICATION_TYPE.REFUND_COMPLETED,
        title: 'Refund Telah Ditransfer',
        message: `Dana refund untuk pesanan #${record.order.order_code} telah ditransfer oleh admin${refText}.`,
        linkPath: `/pesanan/${record.order.transaction_uuid}`,
        orderUuid: record.order.transaction_uuid,
      });

      return mapDetailRecordToAdminDto(record);
    },

    async updateDiscount(input: {
      transactionUuid: string;
      discountAmount: Rupiah;
      discountNote: string | null;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.updateDiscountAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return mapDetailRecordToAdminDto(record);
    },

    async updateAddress(input: {
      transactionUuid: string;
      patch: AdminUpdateAddressRequestDto;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.updateAddressAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return mapDetailRecordToAdminDto(record);
    },

    async updateNotes(input: {
      transactionUuid: string;
      adminNotes?: string | null;
      estimatedFinishDate?: string | null;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.updateNotesAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return mapDetailRecordToAdminDto(record);
    },

    async listPayments(
      filters: AdminPaymentListFilters
    ): Promise<{ items: AdminPaymentListItemDto[]; meta: PaginationMeta }> {
      const [{ rows, total }, expirySeconds] = await Promise.all([
        repo.listPayments(filters),
        repo.getSignedUrlExpirySeconds(),
      ]);

      const items = await Promise.all(
        rows.map(async (row): Promise<AdminPaymentListItemDto> => {
          const proofImageUrl = await resolveSignedUrlSafe(
            storage.getSignedUrl,
            STORAGE_BUCKETS.PAYMENT_PROOFS,
            row.proof_image_path,
            expirySeconds
          );
          return {
            paymentUuid: row.payment_uuid,
            orderTransactionUuid: row.order_transaction_uuid,
            orderCode: row.order_code,
            customerName: row.customer_name,
            customerWhatsapp: row.customer_whatsapp,
            productionStatus: row.production_status,
            paymentStage: row.payment_stage,
            paymentStageLabel: getPaymentStageLabel(
              row.payment_stage,
              row.dp_percent_snapshot,
              row.shipping_cost
            ),
            paymentMethod: row.payment_method,
            paymentAccountId:
              row.payment_account_id !== null ? Number(row.payment_account_id) : null,
            amount: Number(row.amount),
            status: row.status,
            hasProof: Boolean(row.proof_image_path),
            proofImageUrl,
            rejectionReason: row.rejection_reason,
            proofUploadedAt: toNullableIsoString(row.proof_uploaded_at),
            verifiedAt: toNullableIsoString(row.verified_at),
            createdAt: toIsoString(row.created_at),
          };
        })
      );

      return {
        items,
        meta: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.limit)),
        },
      };
    },

    async verifyOrRejectPayment(input: {
      paymentUuid: string;
      approve: boolean;
      rejectionReason: string | null;
      adminUserId: number;
    }): Promise<AdminPaymentListItemDto> {
      const result = await repo.verifyOrRejectPaymentAtomic(input);
      if (!result) {
        throw new AppError('Data pembayaran tidak ditemukan.', 404);
      }

      const stageLabel = getPaymentStageLabel(
        result.payment.payment_stage,
        result.order.dp_percent_snapshot,
        result.order.shipping_cost
      );
      if (input.approve) {
        notifyCustomerIfLinked(result.order.user_id, {
          type: NOTIFICATION_TYPE.PAYMENT_VERIFIED,
          title: 'Pembayaran Diverifikasi',
          message: `Pembayaran ${stageLabel} untuk pesanan #${result.order.order_code} telah diverifikasi.`,
          linkPath: `/pesanan/${result.order.transaction_uuid}`,
          orderUuid: result.order.transaction_uuid,
        });
      } else {
        const reason =
          result.payment.rejection_reason?.trim() ||
          input.rejectionReason?.trim() ||
          'Periksa kembali bukti transfer.';
        notifyCustomerIfLinked(result.order.user_id, {
          type: NOTIFICATION_TYPE.PAYMENT_REJECTED,
          title: 'Pembayaran Ditolak',
          message: `Bukti ${stageLabel} pesanan #${result.order.order_code} ditolak: ${reason}`,
          linkPath: `/pesanan/${result.order.transaction_uuid}`,
          orderUuid: result.order.transaction_uuid,
        });
      }

      const expirySeconds = await repo.getSignedUrlExpirySeconds();
      const proofImageUrl = await resolveSignedUrlSafe(
        storage.getSignedUrl,
        STORAGE_BUCKETS.PAYMENT_PROOFS,
        result.payment.proof_image_path,
        expirySeconds
      );

      return {
        paymentUuid: result.payment.payment_uuid,
        orderTransactionUuid: result.order.transaction_uuid,
        orderCode: result.order.order_code,
        customerName: result.order.customer_name,
        customerWhatsapp: result.order.customer_whatsapp,
        productionStatus: result.order.production_status,
        paymentStage: result.payment.payment_stage,
        paymentStageLabel: getPaymentStageLabel(
          result.payment.payment_stage,
          result.order.dp_percent_snapshot,
          result.order.shipping_cost
        ),
        paymentMethod: result.payment.payment_method,
        paymentAccountId:
          result.payment.payment_account_id !== null
            ? Number(result.payment.payment_account_id)
            : null,
        amount: Number(result.payment.amount),
        status: result.payment.status,
        hasProof: Boolean(result.payment.proof_image_path),
        proofImageUrl,
        rejectionReason: result.payment.rejection_reason,
        proofUploadedAt: toNullableIsoString(result.payment.proof_uploaded_at),
        verifiedAt: toNullableIsoString(result.payment.verified_at),
        createdAt: toIsoString(result.payment.created_at),
      };
    },

    async uploadQcPhotos(input: {
      transactionUuid: string;
      files: readonly Buffer[];
      adminUserId: number;
    }): Promise<AdminOrderQcPhotoDto[]> {
      if (input.files.length === 0) {
        throw new AppError('Minimal satu file foto QC wajib diunggah.', 400);
      }

      const existing = await repo.findOrderDetailByUuid(input.transactionUuid);
      if (!existing) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      if (
        existing.order.production_status === PRODUCTION_STATUS.CANCELLED ||
        existing.order.production_status === PRODUCTION_STATUS.COMPLETED
      ) {
        throw new AppError(
          'Foto QC tidak dapat ditambahkan pada pesanan yang sudah selesai atau dibatalkan.',
          409
        );
      }

      const uploadedPaths: string[] = [];
      try {
        for (const buf of input.files) {
          const processed = await processQcPhoto(buf, input.transactionUuid);
          await storage.upload(STORAGE_BUCKETS.QC_PHOTOS, processed.path, processed.buffer, {
            contentType: processed.mimeType,
            upsert: false,
          });
          uploadedPaths.push(processed.path);
        }

        const result = await repo.addQcPhotosAtomic({
          transactionUuid: input.transactionUuid,
          photoPaths: uploadedPaths,
          adminUserId: input.adminUserId,
        });
        if (!result) {
          throw new AppError('Pesanan tidak ditemukan.', 404);
        }

        notifyCustomerIfLinked(result.order.user_id, {
          type: NOTIFICATION_TYPE.QC_UPLOADED,
          title: 'Foto QC Tersedia',
          message: `Hasil produksi #${result.order.order_code} siap dilihat (${result.insertedPhotos.length} foto QC baru diunggah).`,
          linkPath: `/pesanan/${result.order.transaction_uuid}`,
          orderUuid: result.order.transaction_uuid,
        });

        const expirySeconds = await repo.getSignedUrlExpirySeconds();
        return await Promise.all(
          result.insertedPhotos.map(async (photo) => {
            const signed = await resolveSignedUrlSafe(
              storage.getSignedUrl,
              STORAGE_BUCKETS.QC_PHOTOS,
              photo.photo_path,
              expirySeconds
            );
            return {
              id: Number(photo.id),
              photoUrl: signed ?? '',
              createdAt: toIsoString(photo.created_at),
            };
          })
        );
      } catch (err: unknown) {
        if (uploadedPaths.length > 0) {
          try {
            await storage.remove(STORAGE_BUCKETS.QC_PHOTOS, uploadedPaths);
          } catch (cleanupErr: unknown) {
            console.warn('[AdminOrderService] Gagal membersihkan foto QC yatim:', cleanupErr);
          }
        }
        throw err;
      }
    },

    async deleteQcPhoto(input: {
      transactionUuid: string;
      photoId: number;
    }): Promise<{ deletedId: number }> {
      const deleted = await repo.deleteQcPhotoAtomic(input);
      if (!deleted) {
        throw new AppError('Foto QC atau pesanan tidak ditemukan.', 404);
      }

      try {
        await storage.remove(STORAGE_BUCKETS.QC_PHOTOS, [deleted.deletedPhotoPath]);
      } catch (err: unknown) {
        console.warn('[AdminOrderService] Gagal menghapus file foto QC dari storage:', err);
      }

      return { deletedId: input.photoId };
    },

    async updateShippingCost(input: {
      transactionUuid: string;
      shippingCost: Rupiah;
      notes: string | null;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const existing = await repo.findOrderDetailByUuid(input.transactionUuid);
      if (!existing) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const paidAmount = existing.payments
        .filter((p) => p.status === PAYMENT_STATUS.VERIFIED)
        .reduce((sum, p) => sum + Math.round(Number(p.amount)), 0);
      const remainingAmount = Math.max(
        0,
        Math.round(Number(existing.order.grand_total)) - paidAmount
      );
      const storedRemaining = Math.max(0, Math.round(Number(existing.order.remaining_balance)));
      const isLockedStatus =
        existing.order.production_status === PRODUCTION_STATUS.SHIPPING ||
        existing.order.production_status === PRODUCTION_STATUS.COMPLETED ||
        existing.order.production_status === PRODUCTION_STATUS.CANCELLED;
      const isPaidInFull = paidAmount > 0 && (storedRemaining <= 0 || remainingAmount <= 0);

      if (isLockedStatus || isPaidInFull) {
        throw new AppError(
          'Ongkos kirim sudah terkunci karena pembayaran telah lunas atau pesanan sudah dalam tahap pengiriman/selesai.',
          409
        );
      }

      const record = await repo.updateShippingCostAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }
      return mapDetailRecordToAdminDto(record);
    },

    async updateShipment(input: {
      transactionUuid: string;
      shippingCourier: CourierCode;
      shippingService: string | null;
      trackingReceiptNumber: string;
      adminUserId: number;
    }): Promise<AdminOrderDetailDto> {
      const record = await repo.updateShipmentAtomic(input);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (record.order.production_status === PRODUCTION_STATUS.SHIPPING) {
        notifyCustomerIfLinked(record.order.user_id, {
          type: NOTIFICATION_TYPE.STATUS_UPDATED,
          title: 'Resi Pengiriman Diperbarui',
          message: `Pesanan #${record.order.order_code} dikirim via ${input.shippingCourier} dengan nomor resi ${input.trackingReceiptNumber}.`,
          linkPath: `/pesanan/${record.order.transaction_uuid}`,
          orderUuid: record.order.transaction_uuid,
        });
      }

      return mapDetailRecordToAdminDto(record);
    },

    async generateOrderSpkPdf(
      transactionUuid: string
    ): Promise<{ orderCode: string; pdfBuffer: Buffer }> {
      const record = await repo.findOrderDetailByUuid(transactionUuid);
      if (!record) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      const pdfBuffer = await generateSpk(record, (filePath) =>
        storage.download(STORAGE_BUCKETS.DESIGNS, filePath)
      );

      return {
        orderCode: record.order.order_code,
        pdfBuffer,
      };
    },

    async createManualOrder(input: {
      adminUserId: number;
      adminUserUuid: string;
      payload: AdminCreateManualOrderRequestDto;
    }): Promise<AdminOrderDetailDto> {
      const executeDesignTransfers = async (plans: DesignFileTransferPlan[]) => {
        for (const plan of plans) {
          if (plan.mode === 'move') {
            await moveInStorage(STORAGE_BUCKETS.DESIGNS, plan.fromPath, plan.toPath);
          } else {
            const buf = await storage.download(STORAGE_BUCKETS.DESIGNS, plan.fromPath);
            await storage.upload(STORAGE_BUCKETS.DESIGNS, plan.toPath, buf, { upsert: true });
          }
        }
      };

      const record = await repo.createManualOrderAtomic({
        adminUserId: input.adminUserId,
        adminUserUuid: input.adminUserUuid,
        payload: input.payload,
        catalogRepo,
        executeDesignTransfers,
      });

      const dto = await mapDetailRecordToAdminDto(record);

      void telegram.notifyNewOrder({
        orderCode: dto.orderCode,
        source: dto.source,
        customerName: dto.customerName,
        totalQty: dto.totalQty,
        grandTotal: dto.grandTotal,
        paymentScheme: dto.paymentScheme,
        dpPercentSnapshot: dto.dpPercentSnapshot,
        fulfillmentType: dto.fulfillmentType,
      });

      return dto;
    },
  };
}

export type AdminOrderService = ReturnType<typeof createAdminOrderService>;

export const adminOrderService = createAdminOrderService();

export default adminOrderService;
