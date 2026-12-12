import type { PricingQuoteResponseDto } from '@yng/shared';
import { pricingQuoteBodySchema } from '../../controllers/pricingController.js';
import pricingService, { type PricingService } from '../../services/pricingService.js';

export const pricingTypeDefs = `#graphql
  enum PrintPosition {
    FRONT_CHEST
    FRONT_CENTER
    BACK_CENTER
    BACK_UPPER
    LEFT_SLEEVE
    RIGHT_SLEEVE
    COLLAR
    OTHER
  }

  enum PaymentScheme {
    FULL
    DP
  }

  input PricingQuoteSizeInput {
    sizeId: SafeInt!
    qty: SafeInt!
  }

  input PricingQuotePrintInput {
    printSizeId: SafeInt!
    printPosition: PrintPosition!
  }

  input ExtraSelectionInput {
    slug: String!
    qty: SafeInt!
    dieCutEyes: SafeInt
  }

  input PricingQuoteItemInput {
    modelId: SafeInt!
    fabricId: SafeInt!
    isCustomColor: Boolean
    fabricColorId: SafeInt
    colorName: String
    colorHex: String
    sizes: [PricingQuoteSizeInput!]!
    prints: [PricingQuotePrintInput!]
  }

  input PricingQuoteInput {
    items: [PricingQuoteItemInput!]!
    extras: [ExtraSelectionInput!]
  }

  type PricingQuoteSizeBreakdown {
    sizeId: SafeInt!
    sizeCode: String!
    qty: SafeInt!
    extraCharge: Rupiah!
    unitPrice: Rupiah!
    lineTotal: Rupiah!
    pricingTier: String
  }

  type PricingQuotePrintBreakdown {
    printSizeId: SafeInt!
    printSizeCode: String!
    printSizeName: String!
    printPosition: PrintPosition!
    pricePerSpot: Rupiah!
    includedInMatrix: Boolean
  }

  type OrderExtraLine {
    slug: String!
    name: String!
    groupType: String!
    unitLabel: String!
    qty: SafeInt!
    unitPrice: Rupiah!
    dieCutEyes: SafeInt!
    dieCutSurcharge: Rupiah!
    lineTotal: Rupiah!
    notes: String
  }

  type PricingQuoteItemBreakdown {
    itemIndex: Int!
    modelId: SafeInt!
    modelSlug: String!
    modelName: String!
    fabricId: SafeInt!
    fabricCode: String!
    fabricName: String!
    isCustomColor: Boolean!
    fabricColorId: SafeInt
    colorName: String!
    colorHex: String
    basePrice: Rupiah!
    fabricAdditionalPrice: Rupiah!
    printSpotsTotal: Rupiah!
    itemQty: SafeInt!
    lineSubtotal: Rupiah!
    sizes: [PricingQuoteSizeBreakdown!]!
    prints: [PricingQuotePrintBreakdown!]!
  }

  type PricingPaymentSchemeOption {
    scheme: PaymentScheme!
    label: String!
    available: Boolean!
    initialAmount: Rupiah!
    remainingAfterInitial: Rupiah!
    reason: String
  }

  type PricingQuoteResponse {
    items: [PricingQuoteItemBreakdown!]!
    itemsSubtotalAmount: Rupiah
    extras: [OrderExtraLine!]
    extrasTotalAmount: Rupiah
    subtotalAmount: Rupiah!
    totalQty: SafeInt!
    dpEligible: Boolean!
    dpMinQty: Int!
    dpPercent: Int!
    dpAmount: Rupiah!
    settlementAmount: Rupiah!
    availablePaymentSchemes: [PaymentScheme!]!
    paymentSchemeOptions: [PricingPaymentSchemeOption!]!
  }

  extend type Query {
    pricingQuote(input: PricingQuoteInput!): PricingQuoteResponse!
  }
`;

function normalizePricingInput(rawInput: unknown): unknown {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return rawInput;
  }

  const record = rawInput as { items?: unknown; extras?: unknown };
  if (!Array.isArray(record.items)) {
    return {
      ...record,
      ...(record.extras === null ? { extras: undefined } : {}),
    };
  }

  return {
    ...record,
    extras:
      record.extras === null
        ? undefined
        : Array.isArray(record.extras)
          ? record.extras.map((ex) =>
              ex && typeof ex === 'object' ? { ...(ex as Record<string, unknown>) } : ex
            )
          : record.extras,
    items: record.items.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return item;
      }
      const itemObj = item as Record<string, unknown>;
      return {
        ...itemObj,
        isCustomColor: itemObj.isCustomColor === null ? undefined : itemObj.isCustomColor,
        prints: itemObj.prints === null ? undefined : itemObj.prints,
        sizes: Array.isArray(itemObj.sizes)
          ? itemObj.sizes.map((size) =>
              size && typeof size === 'object' ? { ...(size as Record<string, unknown>) } : size
            )
          : itemObj.sizes,
      };
    }),
  };
}

export function createPricingResolvers(service: PricingService = pricingService) {
  return {
    Query: {
      pricingQuote: async (
        _parent: unknown,
        args: { input: unknown }
      ): Promise<PricingQuoteResponseDto> => {
        const normalized = normalizePricingInput(args.input);
        const validated = pricingQuoteBodySchema.parse(normalized);
        return service.calculateQuote(validated);
      },
    },
  };
}
