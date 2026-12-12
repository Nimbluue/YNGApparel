import { USER_ROLE, type UserRole } from '@yng/shared';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { query, withTransaction } from '../config/database.js';

export interface TeamMemberRow {
  id: number;
  user_uuid: string;
  full_name: string;
  email: string;
  whatsapp: string | null;
  role: UserRole;
  is_active: boolean;
  email_verified_at: Date | string | null;
  invited_by_user_id: number | null;
  invited_by_email: string | null;
  invited_by_name: string | null;
  deactivated_at: Date | string | null;
  last_login_at: Date | string | null;
  created_at: Date | string;
}

export type StaffRole = typeof USER_ROLE.ADMIN | typeof USER_ROLE.SUPERADMIN;

export interface CreateInvitedStaffInput {
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  invitedByUserId: number;
  role: StaffRole;
}

export type SetStaffStatusAtomicResult =
  | { ok: true; member: TeamMemberRow; changed: boolean }
  | { ok: false; reason: 'NOT_FOUND' | 'LAST_SUPERADMIN' };

export type ChangeStaffRoleAtomicResult =
  | { ok: true; member: TeamMemberRow; changed: boolean; previousRole: UserRole }
  | { ok: false; reason: 'NOT_FOUND' | 'LAST_SUPERADMIN' };

export interface TeamRepository {
  listStaffMembers(): Promise<TeamMemberRow[]>;
  findStaffByUuid(userUuid: string): Promise<TeamMemberRow | null>;
  findUserByEmail(
    emailLower: string
  ): Promise<{ id: number; user_uuid: string; role: UserRole } | null>;
  createInvitedStaff(input: CreateInvitedStaffInput): Promise<TeamMemberRow>;
  setStaffActiveStatusAtomic(input: {
    userUuid: string;
    isActive: boolean;
  }): Promise<SetStaffStatusAtomicResult>;
  changeStaffRoleAtomic(input: {
    userUuid: string;
    role: StaffRole;
  }): Promise<ChangeStaffRoleAtomicResult>;
}

export interface TeamModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
  withTransaction?: <T>(fn: (client: PoolClient) => Promise<T>) => Promise<T>;
}

const TEAM_SELECT_SQL = `
  SELECT
    u.id,
    u.user_uuid,
    u.full_name,
    u.email,
    u.whatsapp,
    u.role,
    u.is_active,
    u.email_verified_at,
    u.invited_by_user_id,
    inv.email AS invited_by_email,
    inv.full_name AS invited_by_name,
    u.deactivated_at,
    u.last_login_at,
    u.created_at
  FROM users u
  LEFT JOIN users inv ON inv.id = u.invited_by_user_id
`;

/**
 * Repository manajemen anggota tim (`SUPERADMIN` & `ADMIN`) berbasis PostgreSQL `pg` raw query (`$1, $2`).
 * Tidak pernah menyeleksi `password_hash`.
 */
export function createTeamModel(deps: TeamModelDeps = {}): TeamRepository {
  const dbQuery = deps.query ?? query;
  const runTransaction = deps.withTransaction ?? withTransaction;

  return {
    async listStaffMembers() {
      const res = await dbQuery<TeamMemberRow>(
        `${TEAM_SELECT_SQL}
         WHERE u.role IN ($1, $2)
         ORDER BY
           CASE WHEN u.role = $1 THEN 0 ELSE 1 END,
           u.created_at ASC,
           u.id ASC`,
        [USER_ROLE.SUPERADMIN, USER_ROLE.ADMIN]
      );
      return res.rows;
    },

    async findStaffByUuid(userUuid) {
      const res = await dbQuery<TeamMemberRow>(
        `${TEAM_SELECT_SQL}
         WHERE u.user_uuid = $1
           AND u.role IN ($2, $3)
         LIMIT 1`,
        [userUuid, USER_ROLE.SUPERADMIN, USER_ROLE.ADMIN]
      );
      return res.rows[0] ?? null;
    },

    async findUserByEmail(emailLower) {
      const res = await dbQuery<{ id: number; user_uuid: string; role: UserRole }>(
        `SELECT id, user_uuid, role
         FROM users
         WHERE lower(email) = $1
         LIMIT 1`,
        [emailLower]
      );
      return res.rows[0] ?? null;
    },

    async createInvitedStaff(input) {
      const inserted = await dbQuery<{ user_uuid: string }>(
        `INSERT INTO users (
           role,
           full_name,
           email,
           whatsapp,
           password_hash,
           is_active,
           invited_by_user_id,
           email_verified_at
         )
         VALUES ($1, $2, $3, $4, $5, TRUE, $6, NULL)
         RETURNING user_uuid`,
        [
          input.role,
          input.fullName,
          input.email,
          input.phone,
          input.passwordHash,
          input.invitedByUserId,
        ]
      );
      const createdUuid = inserted.rows[0]!.user_uuid;
      const joined = await this.findStaffByUuid(createdUuid);
      return joined!;
    },

    async setStaffActiveStatusAtomic({ userUuid, isActive }) {
      return runTransaction(async (client) => {
        const targetRes = await client.query<{
          id: number;
          role: UserRole;
          is_active: boolean;
        }>(
          `SELECT id, role, is_active
           FROM users
           WHERE user_uuid = $1
             AND role IN ($2, $3)
           FOR UPDATE`,
          [userUuid, USER_ROLE.SUPERADMIN, USER_ROLE.ADMIN]
        );

        const target = targetRes.rows[0];
        if (!target) {
          return { ok: false, reason: 'NOT_FOUND' };
        }

        const changed = target.is_active !== isActive;

        if (!isActive && target.role === USER_ROLE.SUPERADMIN && target.is_active) {
          const superadminsRes = await client.query<{ id: number }>(
            `SELECT id
             FROM users
             WHERE role = $1
               AND is_active = TRUE
             FOR UPDATE`,
            [USER_ROLE.SUPERADMIN]
          );
          if (superadminsRes.rows.length <= 1) {
            return { ok: false, reason: 'LAST_SUPERADMIN' };
          }
        }

        if (changed) {
          if (isActive) {
            await client.query(
              `UPDATE users
               SET is_active = TRUE,
                   deactivated_at = NULL,
                   updated_at = NOW()
               WHERE id = $1`,
              [target.id]
            );
          } else {
            await client.query(
              `UPDATE users
               SET is_active = FALSE,
                   deactivated_at = NOW(),
                   token_version = token_version + 1,
                   updated_at = NOW()
               WHERE id = $1`,
              [target.id]
            );

            // Hanguskan seluruh token undangan / pemulihan aktif milik staf yang dinonaktifkan.
            await client.query(
              `UPDATE password_reset_tokens
               SET used_at = NOW()
               WHERE user_id = $1
                 AND used_at IS NULL`,
              [target.id]
            );
          }
        }

        const refreshed = await client.query<TeamMemberRow>(
          `${TEAM_SELECT_SQL}
           WHERE u.id = $1
           LIMIT 1`,
          [target.id]
        );
        return {
          ok: true,
          member: refreshed.rows[0]!,
          changed,
        };
      });
    },

    async changeStaffRoleAtomic({ userUuid, role }) {
      return runTransaction(async (client) => {
        const targetRes = await client.query<{
          id: number;
          role: UserRole;
          is_active: boolean;
        }>(
          `SELECT id, role, is_active
           FROM users
           WHERE user_uuid = $1
             AND role IN ($2, $3)
           FOR UPDATE`,
          [userUuid, USER_ROLE.SUPERADMIN, USER_ROLE.ADMIN]
        );

        const target = targetRes.rows[0];
        if (!target) {
          return { ok: false, reason: 'NOT_FOUND' };
        }

        const previousRole = target.role;
        const changed = previousRole !== role;

        if (
          changed &&
          previousRole === USER_ROLE.SUPERADMIN &&
          role !== USER_ROLE.SUPERADMIN &&
          target.is_active
        ) {
          const superadminsRes = await client.query<{ id: number }>(
            `SELECT id
             FROM users
             WHERE role = $1
               AND is_active = TRUE
             FOR UPDATE`,
            [USER_ROLE.SUPERADMIN]
          );
          if (superadminsRes.rows.length <= 1) {
            return { ok: false, reason: 'LAST_SUPERADMIN' };
          }
        }

        if (changed) {
          // token_version dinaikkan agar sesi lama dicabut dan izin diperbarui.
          await client.query(
            `UPDATE users
             SET role = $1,
                 token_version = token_version + 1,
                 updated_at = NOW()
             WHERE id = $2`,
            [role, target.id]
          );
        }

        const refreshed = await client.query<TeamMemberRow>(
          `${TEAM_SELECT_SQL}
           WHERE u.id = $1
           LIMIT 1`,
          [target.id]
        );
        return { ok: true, member: refreshed.rows[0]!, changed, previousRole };
      });
    },
  };
}

export const teamModel: TeamRepository = createTeamModel();

export default teamModel;
