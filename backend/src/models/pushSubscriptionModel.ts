import type { QueryResult, QueryResultRow } from 'pg';
import { query } from '../config/database.js';

export interface PushSubscriptionRow {
  id: number;
  uuid: string;
  user_id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface UpsertPushSubscriptionInput {
  userId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
}

export interface PushSubscriptionRepository {
  upsertSubscription(input: UpsertPushSubscriptionInput): Promise<PushSubscriptionRow>;
  removeSubscription(userId: number, endpoint: string): Promise<boolean>;
  removeSubscriptionByEndpoint(endpoint: string): Promise<number>;
  listByUserIds(userIds: readonly number[]): Promise<PushSubscriptionRow[]>;
}

export interface PushSubscriptionModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
}

const PUSH_SUBSCRIPTION_COLUMNS =
  'id, uuid, user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at';

/**
 * Repository langganan W3C Web Push (VAPID) berbasis PostgreSQL `pg` raw query (`$1, $2`).
 */
export function createPushSubscriptionModel(
  deps: PushSubscriptionModelDeps = {}
): PushSubscriptionRepository {
  const dbQuery = deps.query ?? query;

  return {
    async upsertSubscription(input) {
      const res = await dbQuery<PushSubscriptionRow>(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, endpoint) DO UPDATE
           SET p256dh = EXCLUDED.p256dh,
               auth = EXCLUDED.auth,
               user_agent = EXCLUDED.user_agent,
               updated_at = NOW()
         RETURNING ${PUSH_SUBSCRIPTION_COLUMNS}`,
        [input.userId, input.endpoint, input.p256dh, input.auth, input.userAgent]
      );
      return res.rows[0]!;
    },

    async removeSubscription(userId, endpoint) {
      const res = await dbQuery(
        `DELETE FROM push_subscriptions
         WHERE user_id = $1
           AND endpoint = $2`,
        [userId, endpoint]
      );
      return (res.rowCount ?? 0) > 0;
    },

    async removeSubscriptionByEndpoint(endpoint) {
      const res = await dbQuery(
        `DELETE FROM push_subscriptions
         WHERE endpoint = $1`,
        [endpoint]
      );
      return res.rowCount ?? 0;
    },

    async listByUserIds(userIds) {
      const uniqueIds = [
        ...new Set(userIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
      ];
      if (uniqueIds.length === 0) {
        return [];
      }

      const res = await dbQuery<PushSubscriptionRow>(
        `SELECT ${PUSH_SUBSCRIPTION_COLUMNS}
         FROM push_subscriptions
         WHERE user_id = ANY($1::bigint[])
         ORDER BY id ASC`,
        [uniqueIds]
      );
      return res.rows;
    },
  };
}

export const pushSubscriptionModel: PushSubscriptionRepository = createPushSubscriptionModel();

export default pushSubscriptionModel;
