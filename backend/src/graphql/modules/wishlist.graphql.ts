import type { WishlistItemDto } from '@yng/shared';
import {
  addWishlistBodySchema,
  mergeWishlistBodySchema,
  wishlistSlugParamSchema,
} from '../../controllers/wishlistController.js';
import defaultWishlistService, { type WishlistService } from '../../services/wishlistService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const wishlistTypeDefs = `#graphql
  type WishlistFabricSummary {
    id: SafeInt!
    code: String!
    name: String!
    additionalPrice: Rupiah!
  }

  type WishlistItem {
    garmentModelId: SafeInt!
    slug: String!
    name: String!
    description: String
    basePrice: Rupiah!
    imageUrl: String
    fabrics: [WishlistFabricSummary!]!
    createdAt: String!
  }

  type WishlistListResponse {
    items: [WishlistItem!]!
  }

  extend type Query {
    myWishlist: WishlistListResponse!
  }

  extend type Mutation {
    addWishlistItem(modelSlug: String, garmentModelId: SafeInt): WishlistListResponse!
    removeWishlistItem(modelSlug: String!): WishlistListResponse!
    mergeWishlist(modelSlugs: [String!]!): WishlistListResponse!
  }
`;

export interface WishlistListGraphQLResponse {
  items: WishlistItemDto[];
}

export function createWishlistResolvers(service: WishlistService = defaultWishlistService) {
  return {
    Query: {
      myWishlist: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<WishlistListGraphQLResponse> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        return { items: await service.listWishlist(user.id) };
      },
    },

    Mutation: {
      addWishlistItem: async (
        _parent: unknown,
        args: { modelSlug?: string | null; garmentModelId?: number | null },
        ctx: GraphQLContext
      ): Promise<WishlistListGraphQLResponse> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const payload = addWishlistBodySchema.parse({
          ...(args.modelSlug !== undefined && args.modelSlug !== null
            ? { modelSlug: args.modelSlug }
            : {}),
          ...(args.garmentModelId !== undefined && args.garmentModelId !== null
            ? { garmentModelId: args.garmentModelId }
            : {}),
        });
        return { items: await service.addToWishlist(user.id, payload) };
      },

      removeWishlistItem: async (
        _parent: unknown,
        args: { modelSlug: string },
        ctx: GraphQLContext
      ): Promise<WishlistListGraphQLResponse> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { modelSlug } = wishlistSlugParamSchema.parse({ modelSlug: args.modelSlug });
        return { items: await service.removeFromWishlist(user.id, modelSlug) };
      },

      mergeWishlist: async (
        _parent: unknown,
        args: { modelSlugs: string[] },
        ctx: GraphQLContext
      ): Promise<WishlistListGraphQLResponse> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const payload = mergeWishlistBodySchema.parse({
          modelSlugs: Array.isArray(args.modelSlugs) ? [...args.modelSlugs] : args.modelSlugs,
        });
        return { items: await service.mergeWishlist(user.id, payload) };
      },
    },
  };
}
