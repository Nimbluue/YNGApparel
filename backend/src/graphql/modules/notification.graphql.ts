import type { NotificationItemDto, NotificationListResponseDto } from '@yng/shared';
import { z } from 'zod';
import defaultNotificationService, {
  type NotificationService,
} from '../../services/notificationService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

const myNotificationsArgsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
    unreadOnly: z.boolean().optional().default(false),
  })
  .strict();

const notificationUuidSchema = z.string().uuid('Format UUID notifikasi tidak valid.');

export const notificationTypeDefs = `#graphql
  type NotificationItem {
    uuid: String!
    type: String!
    title: String!
    message: String!
    linkPath: String!
    orderUuid: String
    isRead: Boolean!
    readAt: String
    createdAt: String!
  }

  type NotificationListResponse {
    items: [NotificationItem!]!
    unreadCount: Int!
  }

  extend type Query {
    myNotifications(limit: Int, unreadOnly: Boolean): NotificationListResponse!
  }

  extend type Mutation {
    markNotificationRead(uuid: String!): NotificationItem!
    markAllNotificationsRead: Int!
  }
`;

export function createNotificationResolvers(
  service: NotificationService = defaultNotificationService
) {
  return {
    Query: {
      myNotifications: async (
        _parent: unknown,
        args: { limit?: number | null; unreadOnly?: boolean | null },
        ctx: GraphQLContext
      ): Promise<NotificationListResponseDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const parsed = myNotificationsArgsSchema.parse({
          ...(args.limit !== undefined && args.limit !== null ? { limit: args.limit } : {}),
          ...(args.unreadOnly !== undefined && args.unreadOnly !== null
            ? { unreadOnly: args.unreadOnly }
            : {}),
        });
        return service.listMyNotifications(user.id, {
          limit: parsed.limit,
          unreadOnly: parsed.unreadOnly,
        });
      },
    },

    Mutation: {
      markNotificationRead: async (
        _parent: unknown,
        args: { uuid: string },
        ctx: GraphQLContext
      ): Promise<NotificationItemDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const notificationUuid = notificationUuidSchema.parse(args.uuid);
        return service.markNotificationRead(user.id, notificationUuid);
      },

      markAllNotificationsRead: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<number> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        return service.markAllNotificationsRead(user.id);
      },
    },
  };
}
