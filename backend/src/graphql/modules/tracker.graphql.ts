import type { TrackerCancelOrderResponseDto, TrackerOrderDto } from '@yng/shared';
import { extractCustomerCancelRefundDetails } from '../../controllers/orderController.js';
import {
  trackCancelIdentifierParamSchema,
  trackCancelOrderBodySchema,
  trackLookupBodySchema,
  trackUuidParamSchema,
} from '../../controllers/trackerController.js';
import defaultTrackerService, { type TrackerService } from '../../services/trackerService.js';
import type { GraphQLContext } from '../context.js';

export const trackerTypeDefs = `#graphql
  enum TrackerStageKey {
    NEW_ORDER
    PRINT_QUEUE
    PRESSING_QC
    AWAITING_SETTLEMENT
    SHIPPING
  }

  enum TrackerStageState {
    completed
    current
    upcoming
    skipped
    cancelled
  }

  type TrackerProductionStage {
    step: Int!
    key: TrackerStageKey!
    label: String!
    state: TrackerStageState!
  }

  type TrackerOrder {
    transactionUuid: String!
    orderCode: String!
    source: OrderSource!
    customerNameMasked: String!
    customerWhatsappMasked: String!
    fulfillmentType: FulfillmentType!
    shippingMethod: ShippingMethod!
    cityName: String
    provinceName: String
    addressSummaryMasked: String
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
    paymentDueAt: String
    paymentDeadlineAt: String
    estimatedLeadTime: EstimatedLeadTime!
    cancelledReason: String
    cancelledAt: String
    completedAt: String
    cancelRequest: OrderCancelRequest!
    cancellationEligibility: CancellationEligibility!
    cancellationInfo: CancellationInfo!
    createdAt: String!
    updatedAt: String!
    stages: [TrackerProductionStage!]!
    items: [OrderItem!]!
    payments: [OrderPayment!]!
    paymentAccounts: [PublicPaymentAccount!]!
    qcPhotos: [OrderQcPhoto!]!
    statusHistory: [OrderStatusHistory!]!
  }

  input TrackOrderLookupInput {
    code: String
    orderCode: String
    whatsappLast4: String!
  }

  input TrackedCancelOrderInput {
    reason: String!
    refundInfo: String
    refundBankName: String
    refundAccountNumber: String
    refundAccountHolder: String
    code: String
    whatsappLast4: String
    phoneLast4: String
  }

  type TrackedCancelOrderResult {
    action: CustomerCancelAction!
    order: TrackerOrder!
  }

  extend type Query {
    trackOrderLookup(input: TrackOrderLookupInput!): TrackerOrder!
    trackOrder(uuid: String!): TrackerOrder!
  }

  extend type Mutation {
    cancelTrackedOrder(identifier: String!, input: TrackedCancelOrderInput!): TrackedCancelOrderResult!
  }
`;

function normalizeLookupInput(rawInput: unknown) {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return rawInput;
  }
  const raw = rawInput as Record<string, unknown>;
  return {
    code: raw.code ?? raw.orderCode,
    whatsappLast4: raw.whatsappLast4,
  };
}

function normalizeTrackedCancelInput(rawInput: unknown) {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return rawInput;
  }
  const raw = { ...(rawInput as Record<string, unknown>) };
  if (raw.code === null) delete raw.code;
  if (raw.whatsappLast4 === null) delete raw.whatsappLast4;
  if (raw.phoneLast4 === null) delete raw.phoneLast4;
  return raw;
}

export function createTrackerResolvers(service: TrackerService = defaultTrackerService) {
  return {
    Query: {
      trackOrderLookup: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<TrackerOrderDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const parsed = trackLookupBodySchema.parse(normalizeLookupInput(args.input));
        return service.lookupByCodeAndWhatsapp(parsed.code, parsed.whatsappLast4);
      },

      trackOrder: async (
        _parent: unknown,
        args: { uuid: string },
        ctx: GraphQLContext
      ): Promise<TrackerOrderDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { uuid } = trackUuidParamSchema.parse({ uuid: args.uuid });
        return service.getByMagicLinkUuid(uuid);
      },
    },

    Mutation: {
      cancelTrackedOrder: async (
        _parent: unknown,
        args: { identifier: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<TrackerCancelOrderResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { identifier } = trackCancelIdentifierParamSchema.parse({
          identifier: args.identifier,
        });
        const body = trackCancelOrderBodySchema.parse(normalizeTrackedCancelInput(args.input));

        return service.cancelOrderViaTracker({
          identifier,
          reason: body.reason,
          refundInfo: body.refundInfo ?? null,
          refundDetails: extractCustomerCancelRefundDetails(body),
          code: body.code ?? null,
          whatsappLast4: body.whatsappLast4 ?? body.phoneLast4 ?? null,
        });
      },
    },
  };
}
