import crypto from 'node:crypto';
import { ADMIN_AUDIT_ACTION, USER_ROLE, type UserRole } from '@yng/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AuthTokenRepository } from '../src/models/authTokenModel.js';
import type { TeamMemberRow, TeamRepository } from '../src/models/teamModel.js';
import { createAdminTeamService } from '../src/services/adminTeamService.js';
import type { AuthenticatedUser } from '../src/types/auth.js';
import { parseSuperadminEnv } from '../src/utils/seedSuperadminHelpers.js';

interface FakeUser {
  id: number;
  user_uuid: string;
  role: UserRole;
  full_name: string;
  email: string;
  is_active: boolean;
  token_version: number;
}

interface RecordedAudit {
  action: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}

const OWNER_UUID = '00000000-0000-4000-8000-000000000001';
const SECOND_UUID = '00000000-0000-4000-8000-000000000002';
const STAFF_UUID = '00000000-0000-4000-8000-000000000003';

function toRow(u: FakeUser): TeamMemberRow {
  return {
    id: u.id,
    user_uuid: u.user_uuid,
    full_name: u.full_name,
    email: u.email,
    whatsapp: null,
    role: u.role,
    is_active: u.is_active,
    email_verified_at: '2026-01-01T00:00:00.000Z',
    invited_by_user_id: null,
    invited_by_email: null,
    invited_by_name: null,
    deactivated_at: null,
    last_login_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeActor(u: FakeUser): AuthenticatedUser {
  return {
    id: u.id,
    userUuid: u.user_uuid,
    fullName: u.full_name,
    email: u.email,
    whatsapp: null,
    role: u.role,
    tokenVersion: u.token_version,
  };
}

describe('Multi-superadmin (batch 13)', () => {
  let users: Map<string, FakeUser>;
  let audits: RecordedAudit[];
  let sentEmails: string[];
  let seq: number;

  function activeSupers(): FakeUser[] {
    return [...users.values()].filter((u) => u.role === USER_ROLE.SUPERADMIN && u.is_active);
  }

  function buildService() {
    const teamRepo: TeamRepository = {
      async listStaffMembers() {
        return [...users.values()].map(toRow);
      },
      async findStaffByUuid(uuid) {
        const u = users.get(uuid);
        return u ? toRow(u) : null;
      },
      async findUserByEmail(email) {
        for (const u of users.values()) {
          if (u.email === email) return { id: u.id, user_uuid: u.user_uuid, role: u.role };
        }
        return null;
      },
      async createInvitedStaff(input) {
        const u: FakeUser = {
          id: seq++,
          user_uuid: crypto.randomUUID(),
          role: input.role,
          full_name: input.fullName,
          email: input.email,
          is_active: true,
          token_version: 1,
        };
        users.set(u.user_uuid, u);
        return toRow(u);
      },
      async setStaffActiveStatusAtomic({ userUuid, isActive }) {
        const t = users.get(userUuid);
        if (!t) return { ok: false, reason: 'NOT_FOUND' };
        if (
          !isActive &&
          t.role === USER_ROLE.SUPERADMIN &&
          t.is_active &&
          activeSupers().length <= 1
        ) {
          return { ok: false, reason: 'LAST_SUPERADMIN' };
        }
        const changed = t.is_active !== isActive;
        t.is_active = isActive;
        if (changed && !isActive) t.token_version += 1;
        return { ok: true, member: toRow(t), changed };
      },
      async changeStaffRoleAtomic({ userUuid, role }) {
        const t = users.get(userUuid);
        if (!t) return { ok: false, reason: 'NOT_FOUND' };
        const previousRole = t.role;
        const changed = previousRole !== role;
        if (
          changed &&
          previousRole === USER_ROLE.SUPERADMIN &&
          t.is_active &&
          activeSupers().length <= 1
        ) {
          return { ok: false, reason: 'LAST_SUPERADMIN' };
        }
        if (changed) {
          t.role = role;
          t.token_version += 1;
        }
        return { ok: true, member: toRow(t), changed, previousRole };
      },
    };

    const authTokenRepo = {
      async createPasswordResetToken() {
        return undefined;
      },
    } as unknown as AuthTokenRepository;

    return createAdminTeamService({
      teamRepo,
      authTokenRepo,
      emailService: {
        async sendStaffInviteEmail(input: { to: string }) {
          sentEmails.push(input.to);
        },
      } as never,
      auditService: {
        async recordSafely(input: RecordedAudit) {
          audits.push(input);
          return null;
        },
      } as never,
      hashPassword: async () => 'hashed',
      saltRounds: 4,
    });
  }

  beforeEach(() => {
    users = new Map();
    audits = [];
    sentEmails = [];
    seq = 10;
    const mk = (id: number, uuid: string, role: UserRole, name: string): FakeUser => ({
      id,
      user_uuid: uuid,
      role,
      full_name: name,
      email: `${name.toLowerCase().replace(/\s+/g, '')}@yngapparel.web.id`,
      is_active: true,
      token_version: 1,
    });
    users.set(OWNER_UUID, mk(1, OWNER_UUID, USER_ROLE.SUPERADMIN, 'Owner Satu'));
    users.set(STAFF_UUID, mk(3, STAFF_UUID, USER_ROLE.ADMIN, 'Staf Produksi'));
  });

  it('mengundang staf dengan role SUPERADMIN dan mencatat audit', async () => {
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);

    const dto = await service.inviteStaffMember({
      actor,
      input: { fullName: 'Owner Dua', email: 'Owner2@YNGApparel.web.id', role: 'SUPERADMIN' },
    });

    expect(dto.role).toBe(USER_ROLE.SUPERADMIN);
    expect(sentEmails).toEqual(['owner2@yngapparel.web.id']);
    expect(audits).toHaveLength(1);
    expect(audits[0]!.action).toBe(ADMIN_AUDIT_ACTION.TEAM_STAFF_INVITED);
    expect(audits[0]!.metadata).toMatchObject({ assignedRole: USER_ROLE.SUPERADMIN });
  });

  it('role undangan default ADMIN dan menolak role tidak valid', async () => {
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);

    const dto = await service.inviteStaffMember({
      actor,
      input: { fullName: 'Staf Baru', email: 'baru@yngapparel.web.id' },
    });
    expect(dto.role).toBe(USER_ROLE.ADMIN);

    await expect(
      service.inviteStaffMember({
        actor,
        input: { fullName: 'Staf Baru', email: 'baru2@yngapparel.web.id', role: 'USER' },
      })
    ).rejects.toThrow();
  });

  it('mengubah role ADMIN -> SUPERADMIN, mencatat audit dan menaikkan token_version', async () => {
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);
    const before = users.get(STAFF_UUID)!.token_version;

    const dto = await service.changeMemberRole({
      actor,
      input: { userUuid: STAFF_UUID, role: 'SUPERADMIN' },
    });

    expect(dto.role).toBe(USER_ROLE.SUPERADMIN);
    expect(users.get(STAFF_UUID)!.token_version).toBe(before + 1);
    expect(audits).toHaveLength(1);
    expect(audits[0]!.action).toBe(ADMIN_AUDIT_ACTION.TEAM_ROLE_CHANGED);
    expect(audits[0]!.metadata).toMatchObject({ fromRole: 'ADMIN', toRole: 'SUPERADMIN' });
  });

  it('menolak (400) menurunkan SUPERADMIN aktif terakhir, termasuk diri sendiri', async () => {
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);

    const err = await service
      .changeMemberRole({ actor, input: { userUuid: OWNER_UUID, role: 'ADMIN' } })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).status).toBe(400);
    expect((err as AppError).code).toBe('LAST_SUPERADMIN_PROTECTED');
    expect(users.get(OWNER_UUID)!.role).toBe(USER_ROLE.SUPERADMIN);
    expect(audits).toHaveLength(0);
  });

  it('menolak (400) menonaktifkan SUPERADMIN aktif terakhir', async () => {
    const service = buildService();
    // Aktor lain (SUPERADMIN nonaktif tidak dihitung): jadikan staf pelaksana agar bukan diri sendiri.
    const actor = makeActor(users.get(STAFF_UUID)!);

    const err = await service
      .setTeamMemberStatus({ actor, input: { userUuid: OWNER_UUID, isActive: false } })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).status).toBe(400);
    expect((err as AppError).code).toBe('LAST_SUPERADMIN_PROTECTED');
    expect(users.get(OWNER_UUID)!.is_active).toBe(true);
  });

  it('mengizinkan penurunan role dan penonaktifan saat ada SUPERADMIN aktif lain', async () => {
    users.set(SECOND_UUID, {
      id: 2,
      user_uuid: SECOND_UUID,
      role: USER_ROLE.SUPERADMIN,
      full_name: 'Owner Dua',
      email: 'ownerdua@yngapparel.web.id',
      is_active: true,
      token_version: 1,
    });
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);

    const demoted = await service.changeMemberRole({
      actor,
      input: { userUuid: SECOND_UUID, role: 'ADMIN' },
    });
    expect(demoted.role).toBe(USER_ROLE.ADMIN);

    // Jadikan SUPERADMIN lagi lalu nonaktifkan: tetap diizinkan karena Owner Satu aktif.
    await service.changeMemberRole({ actor, input: { userUuid: SECOND_UUID, role: 'SUPERADMIN' } });
    const deactivated = await service.setTeamMemberStatus({
      actor,
      input: { userUuid: SECOND_UUID, isActive: false },
    });
    expect(deactivated.isActive).toBe(false);
  });

  it('role tidak berubah = tanpa audit; target tak ditemukan = 404', async () => {
    const service = buildService();
    const actor = makeActor(users.get(OWNER_UUID)!);

    await service.changeMemberRole({ actor, input: { userUuid: STAFF_UUID, role: 'ADMIN' } });
    expect(audits).toHaveLength(0);

    const err = await service
      .changeMemberRole({
        actor,
        input: { userUuid: '00000000-0000-4000-8000-0000000000ff', role: 'ADMIN' },
      })
      .catch((e: unknown) => e);
    expect((err as AppError).status).toBe(404);
  });

  describe('parseSuperadminEnv', () => {
    const base = {
      SUPERADMIN_EMAIL: 'Owner@YNGApparel.web.id',
      SUPERADMIN_PASSWORD: 'kata-sandi-yang-kuat-123',
      SUPERADMIN_NAME: 'Owner YNG',
    };

    it('menerima konfigurasi valid dan menormalisasi email/telepon', () => {
      const parsed = parseSuperadminEnv({ ...base, SUPERADMIN_PHONE: '081234567890' });
      expect(parsed.email).toBe('owner@yngapparel.web.id');
      expect(parsed.phone).toBe('6281234567890');
      expect(parsed.name).toBe('Owner YNG');
    });

    it('telepon opsional', () => {
      expect(parseSuperadminEnv(base).phone).toBeNull();
    });

    it('menolak email tidak valid', () => {
      expect(() => parseSuperadminEnv({ ...base, SUPERADMIN_EMAIL: 'bukan-email' })).toThrow(
        /SUPERADMIN_EMAIL/
      );
    });

    it('menolak password pendek dan terlalu panjang (>72 byte)', () => {
      expect(() => parseSuperadminEnv({ ...base, SUPERADMIN_PASSWORD: 'pendek' })).toThrow(
        /SUPERADMIN_PASSWORD/
      );
      expect(() => parseSuperadminEnv({ ...base, SUPERADMIN_PASSWORD: 'x'.repeat(73) })).toThrow(
        /72 byte/
      );
    });

    it('menolak variabel wajib yang hilang tanpa membocorkan password', () => {
      expect(() => parseSuperadminEnv({})).toThrow(/SUPERADMIN_/);
      try {
        parseSuperadminEnv({ ...base, SUPERADMIN_NAME: '' });
      } catch (e) {
        expect(String(e)).not.toContain(base.SUPERADMIN_PASSWORD);
      }
    });
  });
});
