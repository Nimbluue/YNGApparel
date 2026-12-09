import type { NotificationItemDto, NotificationListResponseDto } from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  list: (limit = 20, unreadOnly = false) =>
    ['notifications', 'list', { limit, unreadOnly }] as const,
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
