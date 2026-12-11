import type { QueryResult, QueryResultRow } from 'pg';
import { query } from '../config/database.js';

export interface AdminAuditLogRow {
  id: number;
  uuid: string;
  actor_user_id: number | null;
  actor_email: string;
  actor_name?: string | null;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: Date | string;
}

export interface InsertAdminAuditLogInput {
  actorUserId: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface ListAdminAuditLogsFilter {
  action?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface AuditLogRepository {
  insert(input: InsertAdminAuditLogInput): Promise<AdminAuditLogRow>;
  list(filter: ListAdminAuditLogsFilter): Promise<{ rows: AdminAuditLogRow[]; total: number }>;
}

export interface AuditLogModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Membangun repository tabel `admin_audit_logs` berbasis PostgreSQL `pg` raw query (`$1, $2`).
 */
export function createAuditLogModel(deps: AuditLogModelDeps = {}): AuditLogRepository {
  const dbQuery = deps.query ?? query;

  return {
    async insert(input) {
      const metadataJson = JSON.stringify(input.metadata ?? {});
      const res = await dbQuery<AdminAuditLogRow>(
        `INSERT INTO admin_audit_logs (
           actor_user_id,
           actor_email,
           actor_role,
           action,
           target_type,
           target_id,
           summary,
           metadata,
           ip_address
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         RETURNING
           id,
           uuid,
           actor_user_id,
           actor_email,
           actor_role,
           action,
           target_type,
           target_id,
           summary,
           metadata,
           ip_address,
           created_at`,
        [
          input.actorUserId,
          input.actorEmail,
          input.actorRole,
          input.action,
          input.targetType,
          input.targetId ?? null,
          input.summary,
          metadataJson,
          input.ipAddress ?? null,
        ]
      );
      return res.rows[0]!;
    },

    async list(filter) {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (filter.action?.trim()) {
        params.push(filter.action.trim());
        conditions.push(`l.action = $${params.length}`);
      }

      if (filter.search?.trim()) {
        const pattern = `%${escapeLikePattern(filter.search.trim())}%`;
        params.push(pattern);
        const idx = params.length;
        conditions.push(
          `(l.summary ILIKE $${idx} ESCAPE '\\' OR l.actor_email ILIKE $${idx} ESCAPE '\\' OR COALESCE(l.target_id, '') ILIKE $${idx} ESCAPE '\\' OR COALESCE(u.full_name, '') ILIKE $${idx} ESCAPE '\\')`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const offset = Math.max(0, (filter.page - 1) * filter.limit);

      const countRes = await dbQuery<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM admin_audit_logs l
         LEFT JOIN users u ON u.id = l.actor_user_id
         ${whereClause}`,
        params
      );

      const listParams = [...params, filter.limit, offset];
      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;

      const listRes = await dbQuery<AdminAuditLogRow>(
        `SELECT
           l.id,
           l.uuid,
           l.actor_user_id,
           l.actor_email,
           u.full_name AS actor_name,
           l.actor_role,
           l.action,
           l.target_type,
           l.target_id,
           l.summary,
           l.metadata,
           l.ip_address,
           l.created_at
         FROM admin_audit_logs l
         LEFT JOIN users u ON u.id = l.actor_user_id
         ${whereClause}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT $${limitIdx}
         OFFSET $${offsetIdx}`,
        listParams
      );

      return {
        rows: listRes.rows,
        total: Number(countRes.rows[0]?.total ?? 0),
      };
    },
  };
}

export const auditLogModel: AuditLogRepository = createAuditLogModel();

export default auditLogModel;
