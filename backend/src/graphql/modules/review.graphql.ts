import {
  USER_ROLE,
  type AdminProductReviewDto,
  type ModelReviewsResponseDto,
  type OrderReviewSummaryDto,
  type PaginationMeta,
} from '@yng/shared';
import {
  adminReviewsFilterSchema,
  createOrderReviewBodySchema,
  modelReviewsQuerySchema,
  moderateAdminReviewBodySchema,
  reviewUuidParamSchema,
} from '../../controllers/reviewController.js';
import defaultReviewService, { type ReviewService } from '../../services/reviewService.js';
import { requireGraphQLAuth, requireGraphQLRole, type GraphQLContext } from '../context.js';

export const reviewTypeDefs = `#graphql
  type PublicProductReview {
    uuid: String!
    reviewerDisplayName: String!
    rating: Int!
    comment: String!
    photoUrl: String
    verifiedPurchase: Boolean!
    createdAt: String!
  }

  type RatingCountBucket {
    rating: Int!
    count: Int!
  }

  type ModelReviewsResponse {
    averageRating: Float!
    reviewCount: Int!
    ratingCounts: [RatingCountBucket!]!
    items: [PublicProductReview!]!
    pagination: PaginationMeta!
  }

  type AdminProductReview {
    uuid: String!
    orderCode: String!
    orderTransactionUuid: String!
    garmentModelId: SafeInt!
    modelName: String!
    modelSlug: String!
    customerName: String!
    rating: Int!
    comment: String!
    photoUrl: String
    isHidden: Boolean!
    hiddenReason: String
    moderatedAt: String
    createdAt: String!
  }

  type AdminReviewsResponse {
    items: [AdminProductReview!]!
    meta: PaginationMeta!
  }

  input CreateOrderReviewInput {
    orderUuid: String!
    garmentModelId: SafeInt!
    rating: Int!
    comment: String
    photoStoragePath: String
  }

  input AdminReviewsFilterInput {
    isHidden: Boolean
    rating: Int
    search: String
    page: Int
    limit: Int
  }

  input ModerateAdminReviewInput {
    isHidden: Boolean!
    reason: String
  }

  extend type Query {
    modelReviews(modelSlug: String!, page: Int, limit: Int): ModelReviewsResponse!
    adminReviews(filter: AdminReviewsFilterInput): AdminReviewsResponse!
  }

  extend type Mutation {
    createOrderReview(input: CreateOrderReviewInput!): OrderReviewSummary!
    moderateAdminReview(reviewUuid: String!, input: ModerateAdminReviewInput!): AdminProductReview!
  }
`;

function sanitizeReviewObject(rawInput: unknown): Record<string, unknown> {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {};
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawInput as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = v;
  }
  return clean;
}

export function createReviewResolvers(service: ReviewService = defaultReviewService) {
  return {
    Query: {
      modelReviews: async (
        _parent: unknown,
        args: { modelSlug: string; page?: number | null; limit?: number | null }
      ): Promise<ModelReviewsResponseDto> => {
        const parsed = modelReviewsQuerySchema.parse({
          modelSlug: args.modelSlug,
          ...(args.page !== undefined && args.page !== null ? { page: args.page } : {}),
          ...(args.limit !== undefined && args.limit !== null ? { limit: args.limit } : {}),
        });
        return service.listPublicModelReviews(parsed.modelSlug, {
          page: parsed.page,
          limit: parsed.limit,
        });
      },

      adminReviews: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<{ items: AdminProductReviewDto[]; meta: PaginationMeta }> => {
        requireGraphQLRole(ctx, USER_ROLE.ADMIN);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const filterObj = sanitizeReviewObject(args.filter ?? {});
        const parsed = adminReviewsFilterSchema.parse({
          ...(typeof filterObj.isHidden === 'boolean' ? { isHidden: filterObj.isHidden } : {}),
          ...(filterObj.rating !== undefined && filterObj.rating !== null
            ? { rating: filterObj.rating }
            : {}),
          ...(typeof filterObj.search === 'string' ? { search: filterObj.search } : {}),
          ...(filterObj.page !== undefined && filterObj.page !== null
            ? { page: filterObj.page }
            : {}),
          ...(filterObj.limit !== undefined && filterObj.limit !== null
            ? { limit: filterObj.limit }
            : {}),
        });
        return service.listAdminReviews({
          isHidden: parsed.isHidden ?? undefined,
          rating: parsed.rating ?? undefined,
          search: parsed.search,
          page: parsed.page,
          limit: parsed.limit,
        });
      },
    },

    Mutation: {
      createOrderReview: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<OrderReviewSummaryDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const payload = createOrderReviewBodySchema.parse(sanitizeReviewObject(args.input));
        return service.createReview({ userId: user.id, payload });
      },

      moderateAdminReview: async (
        _parent: unknown,
        args: { reviewUuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<AdminProductReviewDto> => {
        const admin = requireGraphQLRole(ctx, USER_ROLE.ADMIN);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { reviewUuid } = reviewUuidParamSchema.parse({ reviewUuid: args.reviewUuid });
        const body = moderateAdminReviewBodySchema.parse(sanitizeReviewObject(args.input));
        return service.moderateAdminReview({
          adminUserId: admin.id,
          reviewUuid,
          isHidden: body.isHidden,
          reason: body.reason ?? null,
        });
      },
    },
  };
}
