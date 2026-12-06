import type { ShippingCalculationResultDto } from '@yng/shared';
import { z } from 'zod';
import defaultShippingService, { type ShippingService } from '../../services/shippingService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const shippingRatesInputSchema = z
  .object({
    cartItemUuids: z
      .array(z.string().uuid('Format UUID item keranjang tidak valid.'))
      .max(20, 'Maksimal 20 item per perhitungan ongkir.')
      .optional(),
    addressUuid: z.string().uuid('Format UUID alamat tidak valid.').nullable().optional(),
    provinceId: z.string().trim().max(40).nullable().optional(),
    provinceName: z.string().trim().max(100).nullable().optional(),
    regencyId: z.string().trim().max(40).nullable().optional(),
    districtId: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

export const shippingTypeDefs = `#graphql
  enum ShippingMethod {
    COURIER
    PICKUP
  }

  enum ShippingRateSource {
    API
    ZONE_TABLE
    PICKUP
  }

  type ShippingRateOption {
    method: ShippingMethod!
    courierCode: String!
    courierName: String!
    serviceCode: String!
    serviceName: String!
    cost: Rupiah!
    etd: String!
    source: ShippingRateSource!
  }

  type ShippingCalculationResult {
    itemsWeightGram: Int!
    packagingWeightGram: Int!
    totalWeightGram: Int!
    chargeableWeightKg: Int!
    originLabel: String!
    pickupAddress: String
    pickupHours: String
    options: [ShippingRateOption!]!
  }

  input ShippingRatesInput {
    cartItemUuids: [String!]
    addressUuid: String
    provinceId: String
    provinceName: String
    regencyId: String
    districtId: String
  }

  extend type Query {
    shippingRates(input: ShippingRatesInput!): ShippingCalculationResult!
  }
`;

export function createShippingResolvers(service: ShippingService = defaultShippingService) {
  return {
    Query: {
      shippingRates: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<ShippingCalculationResultDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');

        const rawInput =
          args.input && typeof args.input === 'object' && !Array.isArray(args.input)
            ? { ...(args.input as Record<string, unknown>) }
            : args.input;
        const parsed = shippingRatesInputSchema.parse(rawInput);

        return service.getCartShippingRates(user.id, parsed);
      },
    },
  };
}
