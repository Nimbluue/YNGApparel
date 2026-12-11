import {
  sanitizeInternalRedirectPath,
  type NotificationItemDto,
  type NotificationListResponseDto,
  type NotificationType,
} from '@yng/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import defaultNotificationModel, {
  type NotificationRepository,
  type NotificationRow,
} from '../models/notificationModel.js';
import defaultWebPushService, { type WebPushDispatcher } from './webPushService.js';

export interface NotifyUserPayload {
  userId: number;
  type: NotificationType;
  title: string;
  message: string;
  linkPath: string;
  orderUuid?: string | null;
}

export interface NotifyAdminsPayload {
  type: NotificationType;
  title: string;
  message: string;
  linkPath: string;
  orderUuid?: string | null;
}

export interface NotificationServiceDeps {
  notificationRepo?: NotificationRepository;
  webPush?: WebPushDispatcher;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return toIsoString(value);
}

function mapNotificationRowToDto(row: NotificationRow): NotificationItemDto {
  return {
    uuid: row.uuid,
    type: row.type,
    title: row.title,
    message: row.message,
    linkPath: row.link_path,
    orderUuid: row.order_uuid ?? null,
    isRead: Boolean(row.is_read),
    readAt: toNullableIsoString(row.read_at),
    createdAt: toIsoString(row.created_at),
  };
}

function normalizeNotificationText(input: {
  title: string;
  message: string;
  linkPath: string;
  orderUuid?: string | null;
}): { title: string; message: string; linkPath: string; orderUuid: string | null } {
  const title = input.title.trim().slice(0, 160) || 'Notifikasi';
  const message = input.message.trim().slice(0, 1000) || title;
  const safePath = sanitizeInternalRedirectPath(input.linkPath.trim()) ?? '/';
  return {
    title,
    message,
    linkPath: safePath.slice(0, 255),
    orderUuid: input.orderUuid ?? null,
  };
}

/**
 * Menjalankan pemanggilan helper notifikasi secara fire-and-forget & non-blocking
 * (menangkap baik lemparan sinkron maupun rejection asinkron agar transaksi utama tidak pernah gagal).
 */
export function runNotificationSafely(
  fn: () => Promise<unknown> | unknown,
  context = 'NotificationHook'
): void {
  try {
    const result = fn();
    if (
      result !== null &&
      result !== undefined &&
      typeof (result as PromiseLike<unknown>).then === 'function'
    ) {
      void Promise.resolve(result).catch((err: unknown) => {
        console.warn(`[${context}] Gagal mengirim notifikasi:`, err);
      });
    }
  } catch (err: unknown) {
    console.warn(`[${context}] Gagal memicu notifikasi:`, err);
  }
}

export function createNotificationService(deps: NotificationServiceDeps = {}) {
  const repo = deps.notificationRepo ?? defaultNotificationModel;
  const webPush = deps.webPush ?? defaultWebPushService;

  function isLiveDbUnavailable(): boolean {
    return !deps.notificationRepo && (!env.databaseUrl || process.env.SKIP_DOTENV === 'true');
  }

  return {
    async notifyUser(input: NotifyUserPayload): Promise<NotificationItemDto | null> {
      if (!Number.isInteger(input.userId) || input.userId <= 0) {
        return null;
      }
      if (isLiveDbUnavailable()) {
        return null;
      }

      try {
        const clean = normalizeNotificationText(input);
        const row = await repo.insertOne({
          userId: input.userId,
          type: input.type,
          ...clean,
        });
        runNotificationSafely(
          () =>
            webPush.sendPushToUsers([input.userId], {
              title: clean.title,
              body: clean.message,
              url: clean.linkPath,
              tag: row.uuid,
            }),
          'WebPush.notifyUser'
        );
        return mapNotificationRowToDto(row);
      } catch (err: unknown) {
        console.warn('[NotificationService] Gagal menyimpan notifikasi user:', err);
        return null;
      }
    },

    async notifyAdmins(input: NotifyAdminsPayload): Promise<NotificationItemDto[]> {
      if (isLiveDbUnavailable()) {
        return [];
      }

      try {
        const adminIds = await repo.findActiveAdminUserIds();
        if (adminIds.length === 0) {
          return [];
        }
        const clean = normalizeNotificationText(input);
        const rows = await repo.insertManyForUsers({
          userIds: adminIds,
          type: input.type,
          ...clean,
        });
        runNotificationSafely(
          () =>
            Promise.allSettled(
              rows.map((row) =>
                webPush.sendPushToUsers([row.user_id], {
                  title: clean.title,
                  body: clean.message,
                  url: clean.linkPath,
                  tag: row.uuid,
                })
              )
            ),
          'WebPush.notifyAdmins'
        );
        return rows.map(mapNotificationRowToDto);
      } catch (err: unknown) {
        console.warn('[NotificationService] Gagal menyimpan notifikasi admin:', err);
        return [];
      }
    },

    async listMyNotifications(
      userId: number,
      options: { limit?: number; unreadOnly?: boolean } = {}
    ): Promise<NotificationListResponseDto> {
      const limit = Math.min(50, Math.max(1, Math.round(options.limit ?? 20)));
      const unreadOnly = Boolean(options.unreadOnly);
      const { rows, unreadCount } = await repo.listByUser(userId, { limit, unreadOnly });
      return {
        items: rows.map(mapNotificationRowToDto),
        unreadCount,
      };
    },

    async markNotificationRead(
      userId: number,
      notificationUuid: string
    ): Promise<NotificationItemDto> {
      const updated = await repo.markReadByUuid(userId, notificationUuid);
      if (!updated) {
        throw new AppError('Notifikasi tidak ditemukan.', 404);
      }
      return mapNotificationRowToDto(updated);
    },

    async markAllNotificationsRead(userId: number): Promise<number> {
      return repo.markAllReadByUser(userId);
    },
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
export type NotificationPublisher = Pick<NotificationService, 'notifyUser' | 'notifyAdmins'>;

export const NOOP_NOTIFICATION_SERVICE: NotificationPublisher = {
  async notifyUser() {
    return null;
  },
  async notifyAdmins() {
    return [];
  },
};

export const notificationService = createNotificationService();

export default notificationService;
