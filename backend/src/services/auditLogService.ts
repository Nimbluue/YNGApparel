import type {
  AdminAuditAction,
  AdminAuditLogDto,
  AdminAuditLogListResponseDto,
  UserRole,
} from '@yng/shared';
import { z } from 'zod';
import { env } from '../config/env.js';
import defaultAuditLogModel, {
  type AdminAuditLogRow,
  type AuditLogRepository,
} from '../models/auditLogModel.js';
import type { AuthenticatedUser } from '../types/auth.js';

export const adminAuditLogFilterSchema = z.object({
  action: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface RecordAdminAuditInput {
  actor:
    | Pick<AuthenticatedUser, 'id' | 'email' | 'role'>
    | {
        id: number | null;
        email: string;
        role: UserRole | string;
      };
  action: AdminAuditAction | string;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface AuditLogServiceDeps {
  auditRepo?: AuditLogRepository;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapAuditRowToDto(row: AdminAuditLogRow): AdminAuditLogDto {
  const metadata =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? row.metadata
      : {};

  return {
    uuid: row.uuid,
    actorEmail: row.actor_email,
    actorName: row.actor_name ?? null,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id ?? null,
    summary: row.summary,
    metadata,
    ipAddress: row.ip_address ?? null,
    createdAt: toIsoString(row.created_at),
  };
}

function normalizeAuditInput(input: RecordAdminAuditInput) {
  const summary = input.summary.trim().slice(0, 1000) || String(input.action);
  const ip = input.ipAddress ? String(input.ipAddress).trim().slice(0, 64) : null;
  const targetId = input.targetId ? String(input.targetId).trim().slice(0, 120) : null;
  return {
    actorUserId: input.actor.id ?? null,
    actorEmail: String(input.actor.email || 'system')
      .trim()
      .slice(0, 255),
    actorRole: String(input.actor.role || 'SUPERADMIN')
      .trim()
      .slice(0, 32),
    action: String(input.action).trim().slice(0, 80),
    targetType: String(input.targetType).trim().slice(0, 60),
    targetId,
    summary,
    metadata: input.metadata ?? {},
    ipAddress: ip,
  };
}

/**
 * Service pencatatan & pembacaan rekam jejak aktivitas Superadmin / Tim Staf (`admin_audit_logs`).
 */
export function createAuditLogService(deps: AuditLogServiceDeps = {}) {
  const repo = deps.auditRepo ?? defaultAuditLogModel;

  function isLiveDbUnavailable(): boolean {
    return !deps.auditRepo && (!env.databaseUrl || process.env.SKIP_DOTENV === 'true');
  }

  return {
    async record(input: RecordAdminAuditInput): Promise<AdminAuditLogDto | null> {
      if (isLiveDbUnavailable()) {
        return null;
      }
      const clean = normalizeAuditInput(input);
      const row = await repo.insert(clean);
      return mapAuditRowToDto(row);
    },

    /**
     * Pencatatan non-blocking agar transaksi utama tidak gagal apabila audit write bermasalah.
     */
    async recordSafely(input: RecordAdminAuditInput): Promise<AdminAuditLogDto | null> {
      if (isLiveDbUnavailable()) {
        return null;
      }
      try {
        const clean = normalizeAuditInput(input);
        const row = await repo.insert(clean);
        return mapAuditRowToDto(row);
      } catch (err: unknown) {
        console.warn('[AuditLogService] Gagal menyimpan audit log:', err);
        return null;
      }
    },

    async listLogs(rawFilter: unknown = {}): Promise<AdminAuditLogListResponseDto> {
      const filter = adminAuditLogFilterSchema.parse(rawFilter ?? {});
      const { rows, total } = await repo.list({
        action: filter.action || undefined,
        search: filter.search || undefined,
        page: filter.page,
        limit: filter.limit,
      });

      const totalPages = Math.max(1, Math.ceil(total / filter.limit));
      return {
        items: rows.map(mapAuditRowToDto),
        meta: {
          page: filter.page,
          limit: filter.limit,
          total,
          totalPages,
        },
      };
    },
  };
}

export type AuditLogService = ReturnType<typeof createAuditLogService>;

export const NOOP_AUDIT_LOG_SERVICE: AuditLogService = {
  async record() {
    return null;
  },
  async recordSafely() {
    return null;
  },
  async listLogs() {
    return {
      items: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    };
  },
};

export const auditLogService = createAuditLogService();

export default auditLogService;
