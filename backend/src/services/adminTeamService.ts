import crypto from 'node:crypto';
import {
  ADMIN_AUDIT_ACTION,
  TEAM_MEMBER_STATUS,
  USER_ROLE,
  type TeamMemberDto,
  type TeamMemberStatus,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import {
  BCRYPT_SALT_ROUNDS,
  PASSWORD_RESET_TOKEN_BYTES,
  STAFF_INVITE_COOLDOWN_SECONDS,
  STAFF_INVITE_TTL_SECONDS,
} from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import authTokenModel, { type AuthTokenRepository } from '../models/authTokenModel.js';
import defaultTeamModel, { type TeamMemberRow, type TeamRepository } from '../models/teamModel.js';
import type { AuthenticatedUser } from '../types/auth.js';
import { normalizeWhatsApp } from '../utils/phone.js';
import { hashPasswordResetToken } from './authService.js';
import defaultAuditLogService, { type AuditLogService } from './auditLogService.js';
import defaultEmailService, { type TeamEmailSender } from './emailService.js';

export const inviteStaffMemberInputSchema = z.object({
  fullName: z
    .string({
      required_error: 'Nama lengkap wajib diisi.',
      invalid_type_error: 'Nama lengkap harus berupa teks.',
    })
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(150, 'Nama lengkap maksimal 150 karakter.'),
  email: z
    .string({
      required_error: 'Email kerja wajib diisi.',
      invalid_type_error: 'Email kerja harus berupa teks.',
    })
    .trim()
    .min(1, 'Email kerja wajib diisi.')
    .max(150, 'Email kerja maksimal 150 karakter.')
    .email('Format email kerja tidak valid.')
    .transform((val) => val.toLowerCase()),
  phone: z
    .string({
      invalid_type_error: 'Nomor telepon harus berupa teks.',
    })
    .trim()
    .max(30, 'Nomor telepon maksimal 30 karakter.')
    .nullable()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null || val === '') {
        return null;
      }
      const normalized = normalizeWhatsApp(val);
      if (!normalized) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Format nomor telepon tidak valid. Gunakan awalan 08 atau 62 (9–17 digit).',
        });
        return z.NEVER;
      }
      return normalized;
    }),
  role: z
    .enum([USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN], {
      errorMap: () => ({ message: 'Role harus ADMIN atau SUPERADMIN.' }),
    })
    .optional()
    .default(USER_ROLE.ADMIN),
});

export const changeTeamMemberRoleInputSchema = z.object({
  userUuid: z
    .string({
      required_error: 'UUID anggota tim wajib diisi.',
      invalid_type_error: 'UUID anggota tim harus berupa teks.',
    })
    .trim()
    .uuid('Format UUID anggota tim tidak valid.'),
  role: z.enum([USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN], {
    errorMap: () => ({ message: 'Role harus ADMIN atau SUPERADMIN.' }),
  }),
});

export const setTeamMemberStatusInputSchema = z.object({
  userUuid: z
    .string({
      required_error: 'UUID anggota tim wajib diisi.',
      invalid_type_error: 'UUID anggota tim harus berupa teks.',
    })
    .trim()
    .uuid('Format UUID anggota tim tidak valid.'),
  isActive: z.boolean({
    required_error: 'Status aktif wajib diisi.',
    invalid_type_error: 'Status aktif harus berupa boolean.',
  }),
});

export const teamMemberUuidSchema = z
  .string({
    required_error: 'UUID anggota tim wajib diisi.',
    invalid_type_error: 'UUID anggota tim harus berupa teks.',
  })
  .trim()
  .uuid('Format UUID anggota tim tidak valid.');

export interface AdminTeamServiceDeps {
  teamRepo?: TeamRepository;
  authTokenRepo?: AuthTokenRepository;
  emailService?: TeamEmailSender;
  auditService?: Pick<AuditLogService, 'recordSafely'>;
  hashPassword?: (plain: string, saltRounds: number) => Promise<string>;
  saltRounds?: number;
  now?: () => Date;
  generateInviteToken?: () => string;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return toIsoString(value);
}

function resolveMemberStatus(
  row: Pick<TeamMemberRow, 'is_active' | 'email_verified_at'>
): TeamMemberStatus {
  if (!row.is_active) {
    return TEAM_MEMBER_STATUS.INACTIVE;
  }
  if (!row.email_verified_at) {
    return TEAM_MEMBER_STATUS.PENDING_ACTIVATION;
  }
  return TEAM_MEMBER_STATUS.ACTIVE;
}

function mapTeamMemberRowToDto(row: TeamMemberRow): TeamMemberDto {
  return {
    userUuid: row.user_uuid,
    fullName: row.full_name,
    email: row.email,
    phone: row.whatsapp ?? null,
    role: row.role,
    status: resolveMemberStatus(row),
    isActive: Boolean(row.is_active),
    emailVerifiedAt: toNullableIsoString(row.email_verified_at),
    invitedByEmail: row.invited_by_email ?? null,
    invitedByName: row.invited_by_name ?? null,
    deactivatedAt: toNullableIsoString(row.deactivated_at),
    lastLoginAt: toNullableIsoString(row.last_login_at),
    createdAt: toIsoString(row.created_at),
  };
}

function defaultGenerateToken(): string {
  return crypto.randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('hex');
}

/**
 * Service Manajemen Tim (`SUPERADMIN` & `ADMIN`) dengan undangan email,
 * proteksi anti-lockout, revokasi sesi seketika, dan pencatatan Audit Log.
 */
export function createAdminTeamService(deps: AdminTeamServiceDeps = {}) {
  const teamRepo = deps.teamRepo ?? defaultTeamModel;
  const authTokenRepo = deps.authTokenRepo ?? authTokenModel;
  const emailService = deps.emailService ?? defaultEmailService;
  const auditService = deps.auditService ?? defaultAuditLogService;
  const hashPassword = deps.hashPassword ?? bcrypt.hash;
  const saltRounds = deps.saltRounds ?? BCRYPT_SALT_ROUNDS;
  const now = deps.now ?? (() => new Date());
  const generateInviteToken = deps.generateInviteToken ?? defaultGenerateToken;

  async function issueAndSendInviteToken(params: {
    targetUserId: number;
    targetEmail: string;
    targetFullName: string;
    invitedByName: string;
  }): Promise<void> {
    const rawToken = generateInviteToken();
    const tokenHash = hashPasswordResetToken(rawToken);
    const expiresAt = new Date(now().getTime() + STAFF_INVITE_TTL_SECONDS * 1000);

    await authTokenRepo.createPasswordResetToken({
      userId: params.targetUserId,
      tokenHash,
      expiresAt,
    });

    await emailService.sendStaffInviteEmail({
      to: params.targetEmail,
      fullName: params.targetFullName,
      invitedByName: params.invitedByName,
      inviteToken: rawToken,
      expiresInHours: Math.round(STAFF_INVITE_TTL_SECONDS / 3600),
    });
  }

  return {
    async listTeamMembers(): Promise<TeamMemberDto[]> {
      const rows = await teamRepo.listStaffMembers();
      return rows.map(mapTeamMemberRowToDto);
    },

    async inviteStaffMember(params: {
      actor: AuthenticatedUser;
      input: unknown;
      ipAddress?: string | null;
    }): Promise<TeamMemberDto> {
      const parsed = inviteStaffMemberInputSchema.parse(params.input);

      const existing = await teamRepo.findUserByEmail(parsed.email);
      if (existing) {
        throw new AppError('Email tersebut sudah terdaftar di sistem.', 409, null, 'EMAIL_EXISTS');
      }

      // Hash sandi acak yang tidak bisa ditebak sampai karyawan mengatur sandinya sendiri via tautan email.
      const unreadableSecret = crypto.randomBytes(32).toString('hex');
      const passwordHash = await hashPassword(unreadableSecret, saltRounds);

      const created = await teamRepo.createInvitedStaff({
        fullName: parsed.fullName,
        email: parsed.email,
        phone: parsed.phone ?? null,
        passwordHash,
        invitedByUserId: params.actor.id,
        role: parsed.role,
      });

      await issueAndSendInviteToken({
        targetUserId: created.id,
        targetEmail: created.email,
        targetFullName: created.full_name,
        invitedByName: params.actor.fullName,
      });

      await auditService.recordSafely({
        actor: params.actor,
        action: ADMIN_AUDIT_ACTION.TEAM_STAFF_INVITED,
        targetType: 'USER',
        targetId: created.user_uuid,
        summary: `Mengundang staf baru ${created.full_name} (${created.email}) dengan role ${parsed.role}.`,
        metadata: {
          invitedEmail: created.email,
          assignedRole: parsed.role,
        },
        ipAddress: params.ipAddress ?? null,
      });

      return mapTeamMemberRowToDto(created);
    },

    async resendStaffInvite(params: {
      actor: AuthenticatedUser;
      userUuid: string;
      ipAddress?: string | null;
    }): Promise<TeamMemberDto> {
      const cleanUuid = teamMemberUuidSchema.parse(params.userUuid);
      const target = await teamRepo.findStaffByUuid(cleanUuid);
      if (!target) {
        throw new AppError('Anggota tim tidak ditemukan.', 404);
      }

      if (!target.is_active) {
        throw new AppError(
          'Akun staf sedang nonaktif. Aktifkan kembali terlebih dahulu sebelum mengirim undangan.',
          400
        );
      }

      if (target.email_verified_at) {
        throw new AppError(
          'Anggota tim ini sudah mengaktifkan akunnya.',
          400,
          null,
          'ALREADY_ACTIVATED'
        );
      }

      const latestToken = await authTokenRepo.getLatestPasswordResetByUser(target.id);
      if (latestToken) {
        const createdMs = new Date(latestToken.created_at).getTime();
        const elapsedSeconds = Math.floor((now().getTime() - createdMs) / 1000);
        if (Number.isFinite(elapsedSeconds) && elapsedSeconds < STAFF_INVITE_COOLDOWN_SECONDS) {
          const retryAfterSeconds = Math.max(1, STAFF_INVITE_COOLDOWN_SECONDS - elapsedSeconds);
          throw new AppError(
            `Mohon tunggu ${retryAfterSeconds} detik sebelum mengirim ulang undangan.`,
            429,
            { retryAfterSeconds },
            'INVITE_COOLDOWN'
          );
        }
      }

      await issueAndSendInviteToken({
        targetUserId: target.id,
        targetEmail: target.email,
        targetFullName: target.full_name,
        invitedByName: params.actor.fullName,
      });

      await auditService.recordSafely({
        actor: params.actor,
        action: ADMIN_AUDIT_ACTION.TEAM_INVITE_RESENT,
        targetType: 'USER',
        targetId: target.user_uuid,
        summary: `Mengirim ulang tautan aktivasi tim ke ${target.full_name} (${target.email}).`,
        metadata: {
          targetEmail: target.email,
        },
        ipAddress: params.ipAddress ?? null,
      });

      return mapTeamMemberRowToDto(target);
    },

    async setTeamMemberStatus(params: {
      actor: AuthenticatedUser;
      input: unknown;
      ipAddress?: string | null;
    }): Promise<TeamMemberDto> {
      const parsed = setTeamMemberStatusInputSchema.parse(params.input);

      if (!parsed.isActive && parsed.userUuid === params.actor.userUuid) {
        throw new AppError(
          'Anda tidak dapat menonaktifkan akun Anda sendiri.',
          400,
          null,
          'CANNOT_DEACTIVATE_SELF'
        );
      }

      const result = await teamRepo.setStaffActiveStatusAtomic({
        userUuid: parsed.userUuid,
        isActive: parsed.isActive,
      });

      if (!result.ok) {
        if (result.reason === 'NOT_FOUND') {
          throw new AppError('Anggota tim tidak ditemukan.', 404);
        }
        throw new AppError(
          'Tidak dapat menonaktifkan satu-satunya SUPERADMIN aktif di sistem.',
          400,
          null,
          'LAST_SUPERADMIN_PROTECTED'
        );
      }

      if (result.changed) {
        await auditService.recordSafely({
          actor: params.actor,
          action: parsed.isActive
            ? ADMIN_AUDIT_ACTION.TEAM_STAFF_REACTIVATED
            : ADMIN_AUDIT_ACTION.TEAM_STAFF_DEACTIVATED,
          targetType: 'USER',
          targetId: result.member.user_uuid,
          summary: parsed.isActive
            ? `Mengaktifkan kembali akses tim untuk ${result.member.full_name} (${result.member.email}).`
            : `Menonaktifkan akses tim untuk ${result.member.full_name} (${result.member.email}).`,
          metadata: {
            targetEmail: result.member.email,
            targetRole: result.member.role,
            isActive: parsed.isActive,
          },
          ipAddress: params.ipAddress ?? null,
        });
      }

      return mapTeamMemberRowToDto(result.member);
    },

    async changeMemberRole(params: {
      actor: AuthenticatedUser;
      input: unknown;
      ipAddress?: string | null;
    }): Promise<TeamMemberDto> {
      const parsed = changeTeamMemberRoleInputSchema.parse(params.input);

      const result = await teamRepo.changeStaffRoleAtomic({
        userUuid: parsed.userUuid,
        role: parsed.role,
      });

      if (!result.ok) {
        if (result.reason === 'NOT_FOUND') {
          throw new AppError('Anggota tim tidak ditemukan.', 404);
        }
        throw new AppError(
          'Tidak dapat menurunkan role satu-satunya SUPERADMIN aktif di sistem.',
          400,
          null,
          'LAST_SUPERADMIN_PROTECTED'
        );
      }

      if (result.changed) {
        await auditService.recordSafely({
          actor: params.actor,
          action: ADMIN_AUDIT_ACTION.TEAM_ROLE_CHANGED,
          targetType: 'USER',
          targetId: result.member.user_uuid,
          summary: `Mengubah role ${result.member.full_name} (${result.member.email}) dari ${result.previousRole} menjadi ${parsed.role}.`,
          metadata: {
            targetEmail: result.member.email,
            fromRole: result.previousRole,
            toRole: parsed.role,
            selfChange: result.member.user_uuid === params.actor.userUuid,
          },
          ipAddress: params.ipAddress ?? null,
        });
      }

      return mapTeamMemberRowToDto(result.member);
    },
  };
}

export type AdminTeamService = ReturnType<typeof createAdminTeamService>;

export const adminTeamService = createAdminTeamService();

export default adminTeamService;
