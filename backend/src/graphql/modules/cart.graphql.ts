import type { CartItemDto, CartListResponseDto } from '@yng/shared';
import {
  cartItemUuidParamSchema,
  upsertCartItemBodySchema,
} from '../../controllers/cartController.js';
import defaultCartService, { type CartService } from '../../services/cartService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const cartTypeDefs = `#graphql
  input CartItemSizeInput {
    sizeId: SafeInt!
    qty: SafeInt!
  }

  input CartItemPrintInput {
    printSizeId: SafeInt!
    printPosition: PrintPosition!
    needsDesignHelp: Boolean
    fileRef: String
    fileName: String
  }

  input UpsertCartItemInput {
    modelId: SafeInt!
    fabricId: SafeInt!
    isCustomColor: Boolean
    fabricColorId: SafeInt
    colorName: String
    colorHex: String
    sizes: [CartItemSizeInput!]!
    prints: [CartItemPrintInput!]
    productionNotes: String
  }

  type CartItemSize {
    sizeId: SafeInt!
    qty: SafeInt!
  }

  type CartItemPrint {
    printSizeId: SafeInt!
    printPosition: PrintPosition!
    needsDesignHelp: Boolean!
    fileRef: String
    fileName: String
  }

  type CartItemConfig {
    isCustomColor: Boolean!
    fabricColorId: SafeInt
    colorName: String
    colorHex: String
    sizes: [CartItemSize!]!
    prints: [CartItemPrint!]!
    productionNotes: String
  }

  type CartItem {
    cartItemUuid: String!
    modelId: SafeInt!
    fabricId: SafeInt!
    configVersion: Int!
    config: CartItemConfig!
    isAvailable: Boolean!
    warnings: [String!]!
    itemQty: SafeInt!
    lineSubtotal: Rupiah!
    pricing: PricingQuoteItemBreakdown
    createdAt: String!
    updatedAt: String!
  }

  type CartSummary {
    totalItems: Int!
    maxItems: Int!
    availableItemCount: Int!
    unavailableItemCount: Int!
    totalQty: SafeInt!
    subtotalAmount: Rupiah!
    dpEligible: Boolean!
    dpMinQty: Int!
    dpPercent: Int!
    dpAmount: Rupiah!
    settlementAmount: Rupiah!
  }

  type CartListResponse {
    items: [CartItem!]!
    summary: CartSummary!
  }

  type DeleteCartItemResult {
    cartItemUuid: String!
  }

  extend type Query {
    myCart: CartListResponse!
  }

  extend type Mutation {
    addCartItem(input: UpsertCartItemInput!): CartItem!
    updateCartItem(cartItemUuid: String!, input: UpsertCartItemInput!): CartItem!
    deleteCartItem(cartItemUuid: String!): DeleteCartItemResult!
  }
`;

function normalizeCartInput(rawInput: unknown): unknown {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return rawInput;
  }

  const record = { ...(rawInput as Record<string, unknown>) };
  if (record.isCustomColor === null) {
    delete record.isCustomColor;
  }
  if (record.prints === null) {
    delete record.prints;
  } else if (Array.isArray(record.prints)) {
    record.prints = record.prints.map((spot) => {
      if (!spot || typeof spot !== 'object' || Array.isArray(spot)) return spot;
      const spotObj = { ...(spot as Record<string, unknown>) };
      if (spotObj.needsDesignHelp === null) {
        delete spotObj.needsDesignHelp;
      }
      return spotObj;
    });
  }

  if (Array.isArray(record.sizes)) {
    record.sizes = record.sizes.map((size) =>
      size && typeof size === 'object' ? { ...(size as Record<string, unknown>) } : size
    );
  }

  return record;
}

export function createCartResolvers(service: CartService = defaultCartService) {
  return {
    Query: {
      myCart: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<CartListResponseDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        return service.listCart(user.id);
      },
    },

    Mutation: {
      addCartItem: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<CartItemDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const payload = upsertCartItemBodySchema.parse(normalizeCartInput(args.input));
        return service.addCartItem(user.id, user.userUuid, payload);
      },

      updateCartItem: async (
        _parent: unknown,
        args: { cartItemUuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<CartItemDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { cartItemUuid } = cartItemUuidParamSchema.parse({ cartItemUuid: args.cartItemUuid });
        const payload = upsertCartItemBodySchema.parse(normalizeCartInput(args.input));
        return service.updateCartItem(user.id, user.userUuid, cartItemUuid, payload);
      },

      deleteCartItem: async (
        _parent: unknown,
        args: { cartItemUuid: string },
        ctx: GraphQLContext
      ): Promise<{ cartItemUuid: string }> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { cartItemUuid } = cartItemUuidParamSchema.parse({ cartItemUuid: args.cartItemUuid });
        return service.deleteCartItem(user.id, user.userUuid, cartItemUuid);
      },
    },
  };
}
