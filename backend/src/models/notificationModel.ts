import { USER_ROLE, type NotificationType } from '@yng/shared';
import type { QueryResult, QueryResultRow } from 'pg';
import { query } from '../config/database.js';

export interface NotificationRow {
  id: number;
  uuid: string;
  user_id: number;
  type: NotificationType;
  title: string;
  message: string;
  link_path: string;
  order_uuid: string | null;
  is_read: boolean;
  read_at: Date | string | null;
  created_at: Date | string;
}

export interface InsertNotificationInput {
  userId: number;
  type: NotificationType;
  title: string;
  message: string;
  linkPath: string;
  orderUuid: string | null;
}

export interface InsertNotificationsBatchInput {
  userIds: readonly number[];
  type: NotificationType;
  title: string;
  message: string;
  linkPath: string;
  orderUuid: string | null;
}

export interface NotificationRepository {
  insertOne(input: InsertNotificationInput): Promise<NotificationRow>;
  insertManyForUsers(input: InsertNotificationsBatchInput): Promise<NotificationRow[]>;
  findActiveAdminUserIds(): Promise<number[]>;
  listByUser(
    userId: number,
    options: { limit: number; unreadOnly: boolean }
  ): Promise<{ rows: NotificationRow[]; unreadCount: number }>;
  markReadByUuid(userId: number, notificationUuid: string): Promise<NotificationRow | null>;
  markAllReadByUser(userId: number): Promise<number>;
}

export interface NotificationModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
}

const NOTIFICATION_COLUMNS =
  'id, uuid, user_id, type, title, message, link_path, order_uuid, is_read, read_at, created_at';

/**
 * Membangun repository notifikasi in-app & browser berbasis PostgreSQL `pg` raw query (`$1, $2`).
 */
export function createNotificationModel(deps: NotificationModelDeps = {}): NotificationRepository {
  const dbQuery = deps.query ?? query;

  return {
    async insertOne(input) {
      const res = await dbQuery<NotificationRow>(
        `INSERT INTO notifications (user_id, type, title, message, link_path, order_uuid)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${NOTIFICATION_COLUMNS}`,
        [input.userId, input.type, input.title, input.message, input.linkPath, input.orderUuid]
      );
      return res.rows[0]!;
    },

    async insertManyForUsers(input) {
      const uniqueIds = [...new Set(input.userIds.map((id) => Number(id)).filter((id) => id > 0))];
      if (uniqueIds.length === 0) {
        return [];
      }

      const res = await dbQuery<NotificationRow>(
        `INSERT INTO notifications (user_id, type, title, message, link_path, order_uuid)
         SELECT uid, $2, $3, $4, $5, $6
         FROM UNNEST($1::bigint[]) AS uid
         RETURNING ${NOTIFICATION_COLUMNS}`,
        [uniqueIds, input.type, input.title, input.message, input.linkPath, input.orderUuid]
      );
      return res.rows;
    },

    async findActiveAdminUserIds() {
      const res = await dbQuery<{ id: number }>(
        `SELECT id
         FROM users
         WHERE role IN ($1, $2)
           AND is_active = TRUE
         ORDER BY id ASC`,
        [USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN]
      );
      return res.rows.map((row) => Number(row.id));
    },

    async listByUser(userId, options) {
      const whereUnread = options.unreadOnly ? 'AND is_read = FALSE' : '';
      const [itemsRes, unreadRes] = await Promise.all([
        dbQuery<NotificationRow>(
          `SELECT ${NOTIFICATION_COLUMNS}
           FROM notifications
           WHERE user_id = $1
             ${whereUnread}
           ORDER BY created_at DESC, id DESC
           LIMIT $2`,
          [userId, options.limit]
        ),
        dbQuery<{ unread_count: number }>(
          `SELECT COUNT(*)::int AS unread_count
           FROM notifications
           WHERE user_id = $1
             AND is_read = FALSE`,
          [userId]
        ),
      ]);

      return {
        rows: itemsRes.rows,
        unreadCount: Number(unreadRes.rows[0]?.unread_count ?? 0),
      };
    },

    async markReadByUuid(userId, notificationUuid) {
      const res = await dbQuery<NotificationRow>(
        `UPDATE notifications
         SET is_read = TRUE,
             read_at = COALESCE(read_at, NOW())
         WHERE uuid = $1
           AND user_id = $2
         RETURNING ${NOTIFICATION_COLUMNS}`,
        [notificationUuid, userId]
      );
      return res.rows[0] ?? null;
    },

    async markAllReadByUser(userId) {
      const res = await dbQuery(
        `UPDATE notifications
         SET is_read = TRUE,
             read_at = NOW()
         WHERE user_id = $1
           AND is_read = FALSE`,
        [userId]
      );
      return res.rowCount ?? 0;
    },
  };
}

export const notificationModel: NotificationRepository = createNotificationModel();

export default notificationModel;
