import type {
  NotificationItemDto,
  NotificationListResponseDto,
  WebPushConfigDto,
} from '@yng/shared';
import { z } from 'zod';
import defaultNotificationService, {
  type NotificationService,
} from '../../services/notificationService.js';
import defaultWebPushService, { type WebPushService } from '../../services/webPushService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

const myNotificationsArgsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
    unreadOnly: z.boolean().optional().default(false),
  })
  .strict();

const notificationUuidSchema = z.string().uuid('Format UUID notifikasi tidak valid.');

const registerPushSubscriptionInputSchema = z
  .object({
    endpoint: z
      .string({
        required_error: 'Endpoint Web Push wajib diisi.',
        invalid_type_error: 'Endpoint Web Push harus berupa teks.',
      })
      .trim()
      .min(1, 'Endpoint Web Push wajib diisi.')
      .max(2048, 'Endpoint Web Push terlalu panjang.'),
    keys: z
      .object({
        p256dh: z
          .string({
            required_error: 'Kunci p256dh wajib diisi.',
            invalid_type_error: 'Kunci p256dh harus berupa teks.',
          })
          .trim()
          .min(8, 'Kunci p256dh tidak valid.')
          .max(512, 'Kunci p256dh terlalu panjang.'),
        auth: z
          .string({
            required_error: 'Kunci auth wajib diisi.',
            invalid_type_error: 'Kunci auth harus berupa teks.',
          })
          .trim()
          .min(8, 'Kunci auth tidak valid.')
          .max(512, 'Kunci auth terlalu panjang.'),
      })
      .strict(),
    userAgent: z.string().trim().max(255).nullable().optional(),
  })
  .strict();

const unregisterPushEndpointSchema = z
  .string({
    required_error: 'Endpoint Web Push wajib diisi.',
    invalid_type_error: 'Endpoint Web Push harus berupa teks.',
  })
  .trim()
  .min(1, 'Endpoint Web Push wajib diisi.')
  .max(2048, 'Endpoint Web Push terlalu panjang.');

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

  type WebPushConfig {
    enabled: Boolean!
    publicKey: String
  }

  input PushSubscriptionKeysInput {
    p256dh: String!
    auth: String!
  }

  input RegisterPushSubscriptionInput {
    endpoint: String!
    keys: PushSubscriptionKeysInput!
    userAgent: String
  }

  extend type Query {
    myNotifications(limit: Int, unreadOnly: Boolean): NotificationListResponse!
    webPushConfig: WebPushConfig!
  }

  extend type Mutation {
    markNotificationRead(uuid: String!): NotificationItem!
    markAllNotificationsRead: Int!
    registerPushSubscription(input: RegisterPushSubscriptionInput!): Boolean!
    unregisterPushSubscription(endpoint: String!): Boolean!
  }
`;

export function createNotificationResolvers(
  service: NotificationService = defaultNotificationService,
  webPush: WebPushService = defaultWebPushService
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

      webPushConfig: (_parent: unknown, _args: unknown, ctx: GraphQLContext): WebPushConfigDto => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        return webPush.getPublicConfig();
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

      registerPushSubscription: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const parsed = registerPushSubscriptionInputSchema.parse(args.input);
        const headerUa = ctx.req.get('user-agent') ?? null;
        return webPush.upsertSubscription(user.id, {
          endpoint: parsed.endpoint,
          keys: parsed.keys,
          userAgent: parsed.userAgent ?? headerUa,
        });
      },

      unregisterPushSubscription: async (
        _parent: unknown,
        args: { endpoint: string },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const endpoint = unregisterPushEndpointSchema.parse(args.endpoint);
        return webPush.removeSubscription(user.id, endpoint);
      },
    },
  };
}
