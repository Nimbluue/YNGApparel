import type {
  AdminKanbanBoardDto,
  AdminOrderCardDto,
  AdminOrderDetailDto,
  AdminPaymentListItemDto,
  PaginationMeta,
} from '@yng/shared';
import {
  adminOrderUuidParamSchema,
  adminPaymentUuidParamSchema,
  adminQcPhotoParamsSchema,
  cancelOrderBodySchema,
  completeOrderRefundBodySchema,
  createManualOrderBodySchema,
  listAdminOrdersQuerySchema,
  listAdminPaymentsQuerySchema,
  rejectCancelRequestBodySchema,
  rejectPaymentBodySchema,
  reviewDesignBodySchema,
  transitionStatusBodySchema,
  updateAddressBodySchema,
  updateDiscountBodySchema,
  updateNotesBodySchema,
  updateShipmentBodySchema,
  updateShippingCostBodySchema,
  verifyPaymentBodySchema,
} from '../../controllers/adminOrderController.js';
import adminOrderService, { type AdminOrderService } from '../../services/adminOrderService.js';
import { requireGraphQLStaff, type GraphQLContext } from '../context.js';

export const adminOrderTypeDefs = `#graphql
  enum ManualOrderSource {
    WHATSAPP
    INSTAGRAM
    MANUAL
  }

  type AdminOrderCard {
    id: SafeInt!
    transactionUuid: String!
    orderCode: String!
    source: OrderSource!
    customerName: String!
    customerWhatsapp: String!
    fulfillmentType: FulfillmentType!
    shippingMethod: ShippingMethod!
    totalQty: SafeInt!
    totalWeightGram: Int!
    paymentScheme: PaymentScheme!
    dpPercentSnapshot: Int
    shippingFee: Rupiah!
    grandTotal: Rupiah!
    remainingBalance: Rupiah!
    productionStatus: ProductionStatus!
    designStatus: DesignStatus!
    initialPaymentStatus: PaymentStatus
    initialPaymentHasProof: Boolean!
    hasPendingProof: Boolean!
    readyToProcess: Boolean!
    addressIncomplete: Boolean!
    hasCustomColor: Boolean!
    qcPhotoCount: Int!
    courierCode: String
    shippingCourier: String
    shippingService: String
    shippingEtd: String
    trackingReceiptNumber: String
    paymentDueAt: String
    estimatedFinishDate: String
    cancelRequestStatus: CancelRequestStatus!
    cancelRequest: OrderCancelRequest!
    cancellationEligibility: CancellationEligibility!
    createdAt: String!
  }

  type AdminOrderListResponse {
    items: [AdminOrderCard!]!
    meta: PaginationMeta!
  }

  type AdminKanbanArchivedCounts {
    completed: Int!
    cancelled: Int!
  }

  type AdminKanbanColumn {
    status: ProductionStatus!
    label: String!
    count: Int!
    orders: [AdminOrderCard!]!
  }

  type AdminKanbanBoard {
    columns: [AdminKanbanColumn!]!
    archivedCounts: AdminKanbanArchivedCounts!
  }

  type AdminOrderItemPrint {
    id: SafeInt!
    printSizeCode: String!
    printPosition: PrintPosition!
    designFileName: String
    hasDesignFile: Boolean!
    lockedSpotPrice: Rupiah!
    designFileUrl: String
  }

  type AdminOrderItem {
    id: SafeInt!
    modelId: SafeInt!
    fabricId: SafeInt!
    fabricColorId: SafeInt
    modelName: String!
    fabricName: String!
    isCustomColor: Boolean!
    colorName: String!
    colorHex: String
    needsDesignHelp: Boolean!
    productionNotes: String
    lockedBasePrice: Rupiah!
    lockedFabricPrice: Rupiah!
    itemQty: SafeInt!
    lineSubtotal: Rupiah!
    sizes: [OrderItemSize!]!
    prints: [AdminOrderItemPrint!]!
  }

  type AdminOrderQcPhoto {
    id: SafeInt!
    photoUrl: String!
    createdAt: String!
  }

  type AdminOrderDetail {
    id: SafeInt!
    transactionUuid: String!
    orderCode: String!
    userId: SafeInt
    source: OrderSource!
    customerName: String!
    customerWhatsapp: String!
    fulfillmentType: FulfillmentType!
    shippingMethod: ShippingMethod!
    provinceName: String
    cityName: String
    districtName: String
    postalCode: String
    fullAddress: String
    totalQty: SafeInt!
    totalWeightGram: Int!
    dpMinQtySnapshot: SafeInt!
    isDpEligible: Boolean!
    paymentScheme: PaymentScheme!
    dpPercentSnapshot: Int
    subtotalAmount: Rupiah!
    extras: [OrderExtraLine!]
    extrasTotal: Rupiah
    discountAmount: Rupiah!
    discountNote: String
    shippingCost: Rupiah!
    shippingFee: Rupiah!
    grandTotal: Rupiah!
    dpRequiredAmount: Rupiah!
    remainingBalance: Rupiah!
    refundedAmount: Rupiah!
    productionStatus: ProductionStatus!
    designStatus: DesignStatus!
    designReviewNotes: String
    adminNotes: String
    estimatedFinishDate: String
    courierCode: String
    shippingCourier: String
    shippingService: String
    shippingEtd: String
    trackingReceiptNumber: String
    courierInfo: CourierInfo
    trackingUrl: String
    shippedAt: String
    receivedAt: String
    receivedByRole: ReceivedByRole
    deliveryProofUrl: String
    deliveryNote: String
    canConfirmReceived: Boolean!
    autoCompleteAt: String
    paymentDueAt: String
    cancelledReason: String
    cancelledAt: String
    completedAt: String
    readyToProcess: Boolean!
    addressIncomplete: Boolean!
    cancelRequest: OrderCancelRequest!
    cancellationEligibility: CancellationEligibility!
    cancellationInfo: CancellationInfo!
    createdAt: String!
    updatedAt: String!
    items: [AdminOrderItem!]!
    payments: [OrderPayment!]!
    qcPhotos: [AdminOrderQcPhoto!]!
    statusHistory: [OrderStatusHistory!]!
  }

  type AdminPaymentListItem {
    paymentUuid: String!
    orderTransactionUuid: String!
    orderCode: String!
    customerName: String!
    customerWhatsapp: String!
    productionStatus: ProductionStatus!
    paymentStage: PaymentStage!
    paymentStageLabel: String!
    paymentMethod: PaymentMethod
    paymentAccountId: SafeInt
    amount: Rupiah!
    status: PaymentStatus!
    hasProof: Boolean!
    proofImageUrl: String
    rejectionReason: String
    proofUploadedAt: String
    verifiedAt: String
    createdAt: String!
  }

  type AdminPaymentListResponse {
    items: [AdminPaymentListItem!]!
    meta: PaginationMeta!
  }

  type DeleteAdminQcPhotoResult {
    deletedId: SafeInt!
  }

  input AdminOrderListFilterInput {
    status: ProductionStatus
    paymentStatus: PaymentStatus
    fulfillmentType: FulfillmentType
    cancelRequest: CancelRequestStatus
    search: String
    page: Int
    limit: Int
  }

  input AdminPaymentListFilterInput {
    status: PaymentStatus
    hasProof: Boolean
    page: Int
    limit: Int
  }

  input AdminCreateManualOrderItemPrintInput {
    printSizeId: SafeInt!
    printPosition: PrintPosition!
    fileRef: String
    fileName: String
    notes: String
  }

  input AdminCreateManualOrderItemInput {
    modelId: SafeInt!
    fabricId: SafeInt!
    isCustomColor: Boolean
    fabricColorId: SafeInt
    colorName: String
    colorHex: String
    needsDesignHelp: Boolean
    productionNotes: String
    sizes: [CartItemSizeInput!]!
    prints: [AdminCreateManualOrderItemPrintInput!]
  }

  input AdminManualPaymentReceivedInput {
    received: Boolean!
    paymentMethod: PaymentMethod
    paymentAccountId: SafeInt
  }

  input AdminCreateManualOrderInput {
    source: ManualOrderSource!
    userUuid: String
    customerName: String!
    customerWhatsapp: String!
    fulfillmentType: FulfillmentType!
    provinceName: String
    cityName: String
    districtName: String
    postalCode: String
    fullAddress: String
    items: [AdminCreateManualOrderItemInput!]!
    paymentScheme: PaymentScheme!
    discountAmount: Rupiah
    discountNote: String
    shippingCost: Rupiah
    paymentReceived: AdminManualPaymentReceivedInput
    noAutoCancel: Boolean
    adminNotes: String
    estimatedFinishDate: String
  }

  input AdminTransitionStatusInput {
    toStatus: ProductionStatus!
    notes: String
  }

  input AdminReviewDesignInput {
    designStatus: DesignStatus!
    designReviewNotes: String
  }

  input AdminCancelOrderInput {
    reason: String!
    refundedAmount: Rupiah
  }

  input AdminRejectCancelRequestInput {
    adminNote: String!
  }

  input CompleteOrderRefundInput {
    refundReference: String
    adminNote: String
  }

  input AdminUpdateDiscountInput {
    discountAmount: Rupiah!
    discountNote: String
  }

  input AdminUpdateAddressInput {
    fulfillmentType: FulfillmentType
    customerName: String
    customerWhatsapp: String
    provinceName: String
    cityName: String
    districtName: String
    postalCode: String
    fullAddress: String
  }

  input AdminUpdateNotesInput {
    adminNotes: String
    estimatedFinishDate: String
  }

  input AdminUpdateShippingCostInput {
    shippingCost: Rupiah!
    notes: String
  }

  input AdminUpdateShipmentInput {
    shippingCourier: CourierCode!
    shippingService: String
    trackingReceiptNumber: String!
  }

  input AdminVerifyPaymentInput {
    approve: Boolean!
    rejectionReason: String
  }

  input AdminRejectPaymentInput {
    rejectionReason: String!
  }

  extend type Query {
    adminOrders(filter: AdminOrderListFilterInput): AdminOrderListResponse!
    adminKanbanBoard: AdminKanbanBoard!
    adminOrder(uuid: String!): AdminOrderDetail!
    adminPayments(filter: AdminPaymentListFilterInput): AdminPaymentListResponse!
  }

  extend type Mutation {
    createAdminManualOrder(input: AdminCreateManualOrderInput!): AdminOrderDetail!
    updateAdminOrderStatus(uuid: String!, input: AdminTransitionStatusInput!): AdminOrderDetail!
    reviewAdminOrderDesign(uuid: String!, input: AdminReviewDesignInput!): AdminOrderDetail!
    cancelAdminOrder(uuid: String!, input: AdminCancelOrderInput!): AdminOrderDetail!
    rejectAdminOrderCancelRequest(
      uuid: String!
      input: AdminRejectCancelRequestInput!
    ): AdminOrderDetail!
    completeAdminOrderRefund(uuid: String!, input: CompleteOrderRefundInput): AdminOrderDetail!
    updateAdminOrderDiscount(uuid: String!, input: AdminUpdateDiscountInput!): AdminOrderDetail!
    updateAdminOrderAddress(uuid: String!, input: AdminUpdateAddressInput!): AdminOrderDetail!
    updateAdminOrderNotes(uuid: String!, input: AdminUpdateNotesInput!): AdminOrderDetail!
    updateAdminOrderShippingFee(
      uuid: String!
      input: AdminUpdateShippingCostInput!
    ): AdminOrderDetail!
    updateAdminOrderTracking(uuid: String!, input: AdminUpdateShipmentInput!): AdminOrderDetail!
    deleteAdminOrderQcPhoto(uuid: String!, photoId: SafeInt!): DeleteAdminQcPhotoResult!
    verifyAdminPayment(paymentUuid: String!, input: AdminVerifyPaymentInput!): AdminPaymentListItem!
    rejectAdminPayment(paymentUuid: String!, input: AdminRejectPaymentInput!): AdminPaymentListItem!
  }
`;

const TRANSITION_NULLABLE_KEYS = new Set(['notes']);
const REVIEW_DESIGN_NULLABLE_KEYS = new Set(['designReviewNotes']);
const COMPLETE_REFUND_NULLABLE_KEYS = new Set(['refundReference', 'adminNote']);
const DISCOUNT_NULLABLE_KEYS = new Set(['discountNote']);
const ADDRESS_NULLABLE_KEYS = new Set([
  'provinceName',
  'cityName',
  'districtName',
  'postalCode',
  'fullAddress',
]);
const NOTES_NULLABLE_KEYS = new Set(['adminNotes', 'estimatedFinishDate']);
const SHIPPING_COST_NULLABLE_KEYS = new Set(['notes']);
const SHIPMENT_NULLABLE_KEYS = new Set(['shippingService']);
const VERIFY_PAYMENT_NULLABLE_KEYS = new Set(['rejectionReason']);
const MANUAL_ORDER_ROOT_NULLABLE_KEYS = new Set([
  'userUuid',
  'provinceName',
  'cityName',
  'districtName',
  'postalCode',
  'fullAddress',
  'discountNote',
  'paymentReceived',
  'adminNotes',
  'estimatedFinishDate',
]);
const MANUAL_ORDER_ITEM_NULLABLE_KEYS = new Set([
  'fabricColorId',
  'colorName',
  'colorHex',
  'productionNotes',
]);
const MANUAL_ORDER_PRINT_NULLABLE_KEYS = new Set(['fileRef', 'fileName', 'notes']);
const MANUAL_PAYMENT_RECEIVED_NULLABLE_KEYS = new Set(['paymentMethod', 'paymentAccountId']);

function sanitizePlainObject(
  raw: unknown,
  nullableKeys: ReadonlySet<string> = new Set()
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (value === null && !nullableKeys.has(key)) continue;
    clean[key] = value;
  }
  return clean;
}

function sanitizeManualOrderPayload(raw: unknown): Record<string, unknown> {
  const payload = sanitizePlainObject(raw, MANUAL_ORDER_ROOT_NULLABLE_KEYS);
  if (Array.isArray(payload.items)) {
    payload.items = payload.items.map((item) => {
      const cleanItem = sanitizePlainObject(item, MANUAL_ORDER_ITEM_NULLABLE_KEYS);
      if (Array.isArray(cleanItem.sizes)) {
        cleanItem.sizes = cleanItem.sizes.map((size) => sanitizePlainObject(size));
      }
      if (Array.isArray(cleanItem.prints)) {
        cleanItem.prints = cleanItem.prints.map((print) =>
          sanitizePlainObject(print, MANUAL_ORDER_PRINT_NULLABLE_KEYS)
        );
      }
      return cleanItem;
    });
  }
  if (payload.paymentReceived !== undefined && payload.paymentReceived !== null) {
    payload.paymentReceived = sanitizePlainObject(
      payload.paymentReceived,
      MANUAL_PAYMENT_RECEIVED_NULLABLE_KEYS
    );
  }
  return payload;
}

function requireAdminAndNoStore(ctx: GraphQLContext) {
  const staff = requireGraphQLStaff(ctx);
  ctx.res.setHeader('Cache-Control', 'no-store');
  return staff;
}

export function createAdminOrderResolvers(service: AdminOrderService = adminOrderService) {
  return {
    Query: {
      adminOrders: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<{ items: AdminOrderCardDto[]; meta: PaginationMeta }> => {
        requireAdminAndNoStore(ctx);
        const rawFilter = sanitizePlainObject(args.filter);
        const filters = listAdminOrdersQuerySchema.parse(rawFilter);
        return service.listOrders(filters);
      },

      adminKanbanBoard: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<AdminKanbanBoardDto> => {
        requireAdminAndNoStore(ctx);
        return service.getKanbanBoard();
      },

      adminOrder: async (
        _parent: unknown,
        args: { uuid: string },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        return service.getOrderDetail(uuid);
      },

      adminPayments: async (
        _parent: unknown,
        args: {
          filter?: { status?: unknown; hasProof?: boolean | null; page?: unknown; limit?: unknown };
        },
        ctx: GraphQLContext
      ): Promise<{ items: AdminPaymentListItemDto[]; meta: PaginationMeta }> => {
        requireAdminAndNoStore(ctx);
        const rawFilter = sanitizePlainObject(args.filter);
        if (typeof rawFilter.hasProof === 'boolean') {
          rawFilter.hasProof = rawFilter.hasProof ? 'true' : 'false';
        }
        const filters = listAdminPaymentsQuerySchema.parse(rawFilter);
        return service.listPayments(filters);
      },
    },

    Mutation: {
      createAdminManualOrder: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const payload = createManualOrderBodySchema.parse(sanitizeManualOrderPayload(args.input));
        return service.createManualOrder({
          adminUserId: admin.id,
          adminUserUuid: admin.userUuid,
          payload,
        });
      },

      updateAdminOrderStatus: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = transitionStatusBodySchema.parse(
          sanitizePlainObject(args.input, TRANSITION_NULLABLE_KEYS)
        );
        return service.transitionStatus({
          transactionUuid: uuid,
          toStatus: body.toStatus,
          notes: body.notes ?? null,
          adminUserId: admin.id,
        });
      },

      reviewAdminOrderDesign: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = reviewDesignBodySchema.parse(
          sanitizePlainObject(args.input, REVIEW_DESIGN_NULLABLE_KEYS)
        );
        return service.reviewDesign({
          transactionUuid: uuid,
          designStatus: body.designStatus,
          designReviewNotes: body.designReviewNotes ?? null,
          adminUserId: admin.id,
        });
      },

      cancelAdminOrder: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = cancelOrderBodySchema.parse(sanitizePlainObject(args.input));
        return service.cancelOrder({
          transactionUuid: uuid,
          reason: body.reason,
          refundedAmount: body.refundedAmount,
          adminUserId: admin.id,
        });
      },

      rejectAdminOrderCancelRequest: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = rejectCancelRequestBodySchema.parse(sanitizePlainObject(args.input));
        return service.rejectCancelRequest({
          transactionUuid: uuid,
          adminNote: body.adminNote,
          adminUserId: admin.id,
        });
      },

      completeAdminOrderRefund: async (
        _parent: unknown,
        args: { uuid: string; input?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = completeOrderRefundBodySchema.parse(
          sanitizePlainObject(args.input ?? {}, COMPLETE_REFUND_NULLABLE_KEYS)
        );
        return service.completeRefund({
          transactionUuid: uuid,
          refundReference: body.refundReference ?? null,
          adminNote: body.adminNote ?? null,
          adminUserId: admin.id,
        });
      },

      updateAdminOrderDiscount: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = updateDiscountBodySchema.parse(
          sanitizePlainObject(args.input, DISCOUNT_NULLABLE_KEYS)
        );
        return service.updateDiscount({
          transactionUuid: uuid,
          discountAmount: body.discountAmount,
          discountNote: body.discountNote ?? null,
          adminUserId: admin.id,
        });
      },

      updateAdminOrderAddress: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = updateAddressBodySchema.parse(
          sanitizePlainObject(args.input, ADDRESS_NULLABLE_KEYS)
        );
        return service.updateAddress({
          transactionUuid: uuid,
          patch: body,
          adminUserId: admin.id,
        });
      },

      updateAdminOrderNotes: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = updateNotesBodySchema.parse(
          sanitizePlainObject(args.input, NOTES_NULLABLE_KEYS)
        );
        return service.updateNotes({
          transactionUuid: uuid,
          adminNotes: body.adminNotes,
          estimatedFinishDate: body.estimatedFinishDate,
        });
      },

      updateAdminOrderShippingFee: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = updateShippingCostBodySchema.parse(
          sanitizePlainObject(args.input, SHIPPING_COST_NULLABLE_KEYS)
        );
        return service.updateShippingCost({
          transactionUuid: uuid,
          shippingCost: body.shippingCost,
          notes: body.notes ?? null,
          adminUserId: admin.id,
        });
      },

      updateAdminOrderTracking: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrderDetailDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { uuid } = adminOrderUuidParamSchema.parse({ uuid: args.uuid });
        const body = updateShipmentBodySchema.parse(
          sanitizePlainObject(args.input, SHIPMENT_NULLABLE_KEYS)
        );
        return service.updateShipment({
          transactionUuid: uuid,
          shippingCourier: body.shippingCourier,
          shippingService: body.shippingService ?? null,
          trackingReceiptNumber: body.trackingReceiptNumber,
          adminUserId: admin.id,
        });
      },

      deleteAdminOrderQcPhoto: async (
        _parent: unknown,
        args: { uuid: string; photoId: number },
        ctx: GraphQLContext
      ): Promise<{ deletedId: number }> => {
        requireAdminAndNoStore(ctx);
        const { uuid, photoId } = adminQcPhotoParamsSchema.parse({
          uuid: args.uuid,
          photoId: String(args.photoId),
        });
        return service.deleteQcPhoto({ transactionUuid: uuid, photoId });
      },

      verifyAdminPayment: async (
        _parent: unknown,
        args: { paymentUuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminPaymentListItemDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { paymentUuid } = adminPaymentUuidParamSchema.parse({
          paymentUuid: args.paymentUuid,
        });
        const body = verifyPaymentBodySchema.parse(
          sanitizePlainObject(args.input, VERIFY_PAYMENT_NULLABLE_KEYS)
        );
        return service.verifyOrRejectPayment({
          paymentUuid,
          approve: body.approve,
          rejectionReason: body.rejectionReason ?? null,
          adminUserId: admin.id,
        });
      },

      rejectAdminPayment: async (
        _parent: unknown,
        args: { paymentUuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminPaymentListItemDto> => {
        const admin = requireAdminAndNoStore(ctx);
        const { paymentUuid } = adminPaymentUuidParamSchema.parse({
          paymentUuid: args.paymentUuid,
        });
        const body = rejectPaymentBodySchema.parse(sanitizePlainObject(args.input));
        return service.verifyOrRejectPayment({
          paymentUuid,
          approve: false,
          rejectionReason: body.rejectionReason,
          adminUserId: admin.id,
        });
      },
    },
  };
}
