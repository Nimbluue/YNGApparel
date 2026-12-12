import type {
  CustomerCancelOrderResponseDto,
  OrderDetailDto,
  OrderPaymentsResponseDto,
  OrderSummaryDto,
  PaginationMeta,
} from '@yng/shared';
import { z } from 'zod';
import {
  confirmOrderReceivedBodySchema,
  createOrderBodySchema,
  customerCancelOrderBodySchema,
  extractCustomerCancelRefundDetails,
  listOrdersQuerySchema,
  orderUuidParamSchema,
  resubmitOrderItemDesignBodySchema,
} from '../../controllers/orderController.js';
import { AppError } from '../../middleware/errorHandler.js';
import defaultOrderService, { type OrderService } from '../../services/orderService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

const idempotencyHeaderSchema = z.string().uuid('Header Idempotency-Key harus berupa UUID valid.');

export const orderTypeDefs = `#graphql
  enum OrderSource {
    WEBSITE
    WHATSAPP
    INSTAGRAM
    MANUAL
  }

  enum FulfillmentType {
    SHIP
    PICKUP
  }

  enum PaymentStage {
    DP
    SETTLEMENT
    FULL
    SHIPPING_FEE
  }

  enum PaymentStatus {
    PENDING
    VERIFIED
    REJECTED
  }

  enum ProductionStatus {
    NEW_ORDER
    PRINT_QUEUE
    PRESSING_QC
    AWAITING_SETTLEMENT
    SHIPPING
    COMPLETED
    CANCELLED
  }

  enum DesignStatus {
    PENDING
    NEED_REVISION
    APPROVED
  }

  enum CancelRequestStatus {
    NONE
    PENDING
    APPROVED
    REJECTED
  }

  enum CancellationEligibility {
    INSTANT
    REQUEST
    LOCKED
  }

  enum RefundStatus {
    NOT_REQUIRED
    PENDING_TRANSFER
    REFUNDED
  }

  enum ReceivedByRole {
    USER
    ADMIN
    SYSTEM
  }

  enum CustomerCancelAction {
    INSTANT_CANCELLED
    REQUEST_SUBMITTED
  }

  enum CourierCode {
    JNE
    JNT
    SICEPAT
    ANTERAJA
    POS
    NINJA
    IDEXPRESS
    LIONPARCEL
    GOJEK
    GRAB
    OTHER
  }

  type CourierInfo {
    code: CourierCode!
    name: String!
    trackingUrl: String
    supportsDeepLink: Boolean!
  }

  type OrderPayment {
    paymentUuid: String!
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

  type OrderItemSize {
    sizeCode: String!
    qty: SafeInt!
    lockedExtraCharge: Rupiah!
  }

  type OrderItemPrint {
    printSizeCode: String!
    printPosition: PrintPosition!
    designFileName: String
    hasDesignFile: Boolean!
    lockedSpotPrice: Rupiah!
  }

  type OrderItem {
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
    prints: [OrderItemPrint!]!
  }

  type OrderQcPhoto {
    photoUrl: String!
    createdAt: String!
  }

  type OrderStatusHistory {
    fromStatus: String
    toStatus: String!
    notes: String
    createdAt: String!
  }

  type OrderCancelRequest {
    status: CancelRequestStatus!
    reason: String
    refundInfo: String
    refundRequired: Boolean!
    refundAmount: Rupiah!
    refundStatus: RefundStatus!
    refundBankName: String
    refundAccountNumber: String
    refundAccountHolder: String
    hasRefundProof: Boolean!
    refundProofUrl: String
    refundReference: String
    refundedAt: String
    requestedAt: String
    resolvedAt: String
    adminNote: String
  }

  type CancellationInfo {
    mode: CancellationEligibility!
    canCancel: Boolean!
    requiresRefundDetails: Boolean!
    estimatedRefundAmount: Rupiah!
  }

  type PaginationMeta {
    page: Int!
    limit: Int!
    total: Int!
    totalPages: Int!
  }

  type OrderSummary {
    transactionUuid: String!
    orderCode: String!
    fulfillmentType: FulfillmentType!
    shippingMethod: ShippingMethod!
    courierCode: String
    shippingService: String
    shippingEtd: String
    totalWeightGram: Int!
    shippingFee: Rupiah!
    totalQty: SafeInt!
    primaryItemName: String
    primaryItemImageUrl: String
    itemCount: Int!
    paymentScheme: PaymentScheme!
    dpPercentSnapshot: Int
    grandTotal: Rupiah!
    dpRequiredAmount: Rupiah!
    remainingBalance: Rupiah!
    productionStatus: ProductionStatus!
    designStatus: DesignStatus!
    initialPaymentStatus: PaymentStatus
    initialPaymentHasProof: Boolean!
    cancelRequestStatus: CancelRequestStatus!
    cancelRequest: OrderCancelRequest!
    cancellationEligibility: CancellationEligibility!
    shippedAt: String
    receivedAt: String
    receivedByRole: ReceivedByRole
    canConfirmReceived: Boolean!
    autoCompleteAt: String
    paymentDueAt: String
    createdAt: String!
  }

  type OrderReviewSummary {
    uuid: String!
    garmentModelId: SafeInt!
    modelSlug: String!
    modelName: String!
    rating: Int!
    comment: String!
    photoUrl: String
    isHidden: Boolean!
    createdAt: String!
  }

  type OrderReviewableModel {
    modelId: SafeInt!
    modelSlug: String!
    modelName: String!
    modelImageUrl: String
    alreadyReviewed: Boolean!
  }

  type EstimatedLeadTime {
    minWorkdays: Int!
    maxWorkdays: Int!
    estimatedCompletionMinAt: String
    estimatedCompletionMaxAt: String
  }

  type MyOrdersResponse {
    items: [OrderSummary!]!
    meta: PaginationMeta!
  }

  type OrderDetail {
    transactionUuid: String!
    orderCode: String!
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
    dpMinQtySnapshot: Int!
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
    productionStatus: ProductionStatus!
    designStatus: DesignStatus!
    designReviewNotes: String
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
    paymentDeadlineAt: String
    estimatedLeadTime: EstimatedLeadTime!
    canResubmitDesign: Boolean!
    cancelledReason: String
    cancelledAt: String
    completedAt: String
    cancelRequest: OrderCancelRequest!
    cancellationEligibility: CancellationEligibility!
    cancellationInfo: CancellationInfo!
    createdAt: String!
    updatedAt: String!
    items: [OrderItem!]!
    payments: [OrderPayment!]!
    paymentAccounts: [PublicPaymentAccount!]!
    qcPhotos: [OrderQcPhoto!]!
    statusHistory: [OrderStatusHistory!]!
    reviews: [OrderReviewSummary!]!
    reviewableModels: [OrderReviewableModel!]!
  }

  type OrderPaymentsResponse {
    transactionUuid: String!
    orderCode: String!
    productionStatus: ProductionStatus!
    paymentScheme: PaymentScheme!
    dpPercentSnapshot: Int
    grandTotal: Rupiah!
    remainingBalance: Rupiah!
    paymentDueAt: String
    payments: [OrderPayment!]!
    paymentAccounts: [PublicPaymentAccount!]!
  }

  type CancelOrderResult {
    action: CustomerCancelAction!
    order: OrderDetail!
  }

  input CreateOrderShippingAddressInput {
    recipientName: String!
    recipientWhatsapp: String!
    provinceName: String!
    cityName: String!
    districtName: String!
    postalCode: String!
    fullAddress: String!
    provinceId: String
    regencyId: String
    districtId: String
  }

  input CreateOrderInput {
    cartItemUuids: [String!]!
    fulfillmentType: FulfillmentType
    shippingMethod: ShippingMethod
    courierCode: String
    serviceCode: String
    shippingService: String
    addressUuid: String
    address: CreateOrderShippingAddressInput
    provinceId: String
    regencyId: String
    districtId: String
    pickupName: String
    pickupWhatsapp: String
    paymentScheme: PaymentScheme!
    idempotencyKey: String
    extras: [ExtraSelectionInput!]
  }

  input CancelOrderInput {
    reason: String!
    refundInfo: String
    refundBankName: String
    refundAccountNumber: String
    refundAccountHolder: String
  }

  input ConfirmOrderReceivedInput {
    deliveryNote: String
  }

  input ResubmitOrderItemDesignInput {
    itemIndex: Int!
    printIndex: Int
    filePath: String!
    fileName: String
    customerNote: String
  }

  extend type Query {
    myOrders(page: Int, limit: Int): MyOrdersResponse!
    myOrder(uuid: String!): OrderDetail!
    orderPayments(uuid: String!): OrderPaymentsResponse!
  }

  extend type Mutation {
    createOrder(input: CreateOrderInput!): OrderDetail!
    cancelOrder(uuid: String!, input: CancelOrderInput!): CancelOrderResult!
    confirmOrderReceived(uuid: String!, input: ConfirmOrderReceivedInput): OrderDetail!
    resubmitOrderItemDesign(uuid: String!, input: ResubmitOrderItemDesignInput!): OrderDetail!
  }
`;

function normalizeCreateOrderInput(rawInput: unknown): unknown {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return rawInput;
  }
  const record = { ...(rawInput as Record<string, unknown>) };
  if (Array.isArray(record.cartItemUuids)) {
    record.cartItemUuids = [...record.cartItemUuids];
  }
  if (record.address && typeof record.address === 'object' && !Array.isArray(record.address)) {
    record.address = { ...(record.address as Record<string, unknown>) };
  }
  if (record.extras === null) {
    delete record.extras;
  } else if (Array.isArray(record.extras)) {
    record.extras = record.extras.map((ex) =>
      ex && typeof ex === 'object' ? { ...(ex as Record<string, unknown>) } : ex
    );
  }
  return record;
}

export function createOrderResolvers(service: OrderService = defaultOrderService) {
  return {
    Query: {
      myOrders: async (
        _parent: unknown,
        args: { page?: number | null; limit?: number | null },
        ctx: GraphQLContext
      ): Promise<{ items: OrderSummaryDto[]; meta: PaginationMeta }> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { page, limit } = listOrdersQuerySchema.parse({
          ...(args.page !== undefined && args.page !== null ? { page: args.page } : {}),
          ...(args.limit !== undefined && args.limit !== null ? { limit: args.limit } : {}),
        });
        return service.listMyOrders({ userId: user.id, page, limit });
      },

      myOrder: async (
        _parent: unknown,
        args: { uuid: string },
        ctx: GraphQLContext
      ): Promise<OrderDetailDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = orderUuidParamSchema.parse({ uuid: args.uuid });
        return service.getMyOrderDetail(user.id, uuid);
      },

      orderPayments: async (
        _parent: unknown,
        args: { uuid: string },
        ctx: GraphQLContext
      ): Promise<OrderPaymentsResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = orderUuidParamSchema.parse({ uuid: args.uuid });
        return service.getOrderPayments(uuid);
      },
    },

    Mutation: {
      createOrder: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<OrderDetailDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');

        const rawIdempotencyKey = ctx.req.get('Idempotency-Key')?.trim() ?? '';
        let headerIdempotencyKey: string | null = null;
        if (rawIdempotencyKey.length > 0) {
          const parsedHeader = idempotencyHeaderSchema.safeParse(rawIdempotencyKey);
          if (!parsedHeader.success) {
            throw new AppError('Header Idempotency-Key harus berupa UUID yang valid.', 400);
          }
          headerIdempotencyKey = parsedHeader.data;
        }

        const payload = createOrderBodySchema.parse(normalizeCreateOrderInput(args.input));
        const bodyIdempotencyKey = payload.idempotencyKey ?? null;
        if (
          headerIdempotencyKey &&
          bodyIdempotencyKey &&
          headerIdempotencyKey !== bodyIdempotencyKey
        ) {
          throw new AppError('Header Idempotency-Key dan field idempotencyKey tidak cocok.', 400);
        }

        const idempotencyKey = headerIdempotencyKey ?? bodyIdempotencyKey ?? null;
        const result = await service.checkoutFromCart({
          userId: user.id,
          idempotencyKey,
          payload,
        });
        return result.order;
      },

      cancelOrder: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<CustomerCancelOrderResponseDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = orderUuidParamSchema.parse({ uuid: args.uuid });
        const rawInput =
          args.input && typeof args.input === 'object' && !Array.isArray(args.input)
            ? { ...(args.input as Record<string, unknown>) }
            : args.input;
        const body = customerCancelOrderBodySchema.parse(rawInput);

        return service.cancelMyOrder({
          userId: user.id,
          transactionUuid: uuid,
          reason: body.reason,
          refundInfo: body.refundInfo ?? null,
          refundDetails: extractCustomerCancelRefundDetails(body),
        });
      },

      confirmOrderReceived: async (
        _parent: unknown,
        args: { uuid: string; input?: unknown },
        ctx: GraphQLContext
      ): Promise<OrderDetailDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = orderUuidParamSchema.parse({ uuid: args.uuid });
        const rawInput =
          args.input && typeof args.input === 'object' && !Array.isArray(args.input)
            ? { ...(args.input as Record<string, unknown>) }
            : {};
        const body = confirmOrderReceivedBodySchema.parse(rawInput);

        return service.confirmOrderReceived({
          userId: user.id,
          transactionUuid: uuid,
          deliveryNote: body.deliveryNote ?? null,
        });
      },

      resubmitOrderItemDesign: async (
        _parent: unknown,
        args: { uuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<OrderDetailDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = orderUuidParamSchema.parse({ uuid: args.uuid });
        const rawInput =
          args.input && typeof args.input === 'object' && !Array.isArray(args.input)
            ? { ...(args.input as Record<string, unknown>) }
            : args.input;
        const body = resubmitOrderItemDesignBodySchema.parse(rawInput);

        return service.resubmitOrderItemDesign({
          userId: user.id,
          userUuid: user.userUuid,
          transactionUuid: uuid,
          payload: body,
        });
      },
    },
  };
}
