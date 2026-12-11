import type {
  NotificationItemDto,
  NotificationListResponseDto,
  RegisterPushSubscriptionInputDto,
  WebPushConfigDto,
} from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  list: (limit = 20, unreadOnly = false) =>
    ['notifications', 'list', { limit, unreadOnly }] as const,
  webPushConfig: ['notifications', 'webPushConfig'] as const,
};

const MY_NOTIFICATIONS_QUERY = `
  query MyNotifications($limit: Int, $unreadOnly: Boolean) {
    myNotifications(limit: $limit, unreadOnly: $unreadOnly) {
      unreadCount
      items {
        uuid
        type
        title
        message
        linkPath
        orderUuid
        isRead
        readAt
        createdAt
      }
    }
  }
`;

const WEB_PUSH_CONFIG_QUERY = `
  query WebPushConfig {
    webPushConfig {
      enabled
      publicKey
    }
  }
`;

const MARK_NOTIFICATION_READ_MUTATION = `
  mutation MarkNotificationRead($uuid: String!) {
    markNotificationRead(uuid: $uuid) {
      uuid
      type
      title
      message
      linkPath
      orderUuid
      isRead
      readAt
      createdAt
    }
  }
`;

const MARK_ALL_NOTIFICATIONS_READ_MUTATION = `
  mutation MarkAllNotificationsRead {
    markAllNotificationsRead
  }
`;

const REGISTER_PUSH_SUBSCRIPTION_MUTATION = `
  mutation RegisterPushSubscription($input: RegisterPushSubscriptionInput!) {
    registerPushSubscription(input: $input)
  }
`;

const UNREGISTER_PUSH_SUBSCRIPTION_MUTATION = `
  mutation UnregisterPushSubscription($endpoint: String!) {
    unregisterPushSubscription(endpoint: $endpoint)
  }
`;

export async function getMyNotifications(
  limit = 20,
  unreadOnly = false
): Promise<NotificationListResponseDto> {
  const data = await graphqlRequest<{ myNotifications: NotificationListResponseDto }>({
    operationName: 'MyNotifications',
    query: MY_NOTIFICATIONS_QUERY,
    variables: { limit, unreadOnly },
  });
  return data.myNotifications;
}

export async function getWebPushConfig(): Promise<WebPushConfigDto> {
  const data = await graphqlRequest<{ webPushConfig: WebPushConfigDto }>({
    operationName: 'WebPushConfig',
    query: WEB_PUSH_CONFIG_QUERY,
  });
  return data.webPushConfig;
}

export async function markNotificationRead(uuid: string): Promise<NotificationItemDto> {
  const data = await graphqlRequest<{ markNotificationRead: NotificationItemDto }>({
    operationName: 'MarkNotificationRead',
    query: MARK_NOTIFICATION_READ_MUTATION,
    variables: { uuid },
  });
  return data.markNotificationRead;
}

export async function markAllNotificationsRead(): Promise<number> {
  const data = await graphqlRequest<{ markAllNotificationsRead: number }>({
    operationName: 'MarkAllNotificationsRead',
    query: MARK_ALL_NOTIFICATIONS_READ_MUTATION,
  });
  return data.markAllNotificationsRead;
}

export async function registerPushSubscription(
  input: RegisterPushSubscriptionInputDto
): Promise<boolean> {
  const data = await graphqlRequest<
    { registerPushSubscription: boolean },
    { input: RegisterPushSubscriptionInputDto }
  >({
    operationName: 'RegisterPushSubscription',
    query: REGISTER_PUSH_SUBSCRIPTION_MUTATION,
    variables: { input },
  });
  return data.registerPushSubscription;
}

export async function unregisterPushSubscription(endpoint: string): Promise<boolean> {
  const data = await graphqlRequest<{ unregisterPushSubscription: boolean }, { endpoint: string }>({
    operationName: 'UnregisterPushSubscription',
    query: UNREGISTER_PUSH_SUBSCRIPTION_MUTATION,
    variables: { endpoint },
  });
  return data.unregisterPushSubscription;
}
