import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_AUDIT_ACTION,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_SHIPPING_CONFIG,
  PAYMENT_METHOD,
  TEAM_MEMBER_STATUS,
  USER_ROLE,
  type AdminDashboardSummaryDto,
  type AdminKanbanBoardDto,
  type AdminOrderDetailDto,
  type AdminOrdersReportDto,
  type AdminSalesReportDto,
  type AdminTopCustomersReportDto,
  type AdminTopModelsReportDto,
  type AppSettingsResponseDto,
  type PaymentAccountDto,
} from '@yng/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type AppInstance } from '../src/app.js';
import { createNotificationModel } from '../src/models/notificationModel.js';
import type { AdminAuditLogRow, AuditLogRepository } from '../src/models/auditLogModel.js';
import type {
  AuthTokenRepository,
  EmailVerificationOtpRow,
  PasswordResetTokenRow,
} from '../src/models/authTokenModel.js';
import type { TeamMemberRow, TeamRepository } from '../src/models/teamModel.js';
import type { UserRepository } from '../src/models/userModel.js';
import type { AdminMasterService } from '../src/services/adminMasterService.js';
import type { AdminOrderService } from '../src/services/adminOrderService.js';
import type { AdminReportService } from '../src/services/adminReportService.js';
import type { ReviewService } from '../src/services/reviewService.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { env } = await import('../src/config/env.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { createAdminTeamService } = await import('../src/services/adminTeamService.js');
const { createAuditLogService } = await import('../src/services/auditLogService.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createEmailService } = await import('../src/services/emailService.js');

const SUPERADMIN_UUID = '00000000-0000-4000-8000-000000000001';
const ADMIN_STAFF_UUID = '00000000-0000-4000-8000-000000000002';
const CUSTOMER_UUID = '00000000-0000-4000-8000-000000000003';
const ORDER_UUID = '33333333-3333-4333-8333-333333333333';

interface InMemoryUserRecord extends AuthDbUserWithPasswordRow {
  invited_by_user_id: number | null;
  deactivated_at: Date | string | null;
  created_at: Date | string;
}

describe('Batch 8 — RBAC 3-Tier (SUPERADMIN, ADMIN, USER), Manajemen Tim, Immediate Revocation & Audit Log', () => {
  let app: AppInstance;

  let userSeq = 10;
  let tokenSeq = 1;
  let auditSeq = 1;
  let clockMs = Date.parse('2026-12-12T03:00:00.000Z');

  const usersById = new Map<number, InMemoryUserRecord>();
  const usersByUuid = new Map<string, InMemoryUserRecord>();
  const resetTokens: PasswordResetTokenRow[] = [];
  const auditLogs: AdminAuditLogRow[] = [];
  const sentEmails: Array<{ url: string; body: Record<string, unknown> }> = [];

  let settingsState: AppSettingsResponseDto;
  let paymentAccountState: PaymentAccountDto;

  function makeAuthCookie(user: InMemoryUserRecord): string {
    const token = signAuthToken({
      userUuid: user.user_uuid,
      role: user.role,
      tokenVersion: user.token_version,
    });
    return `${env.cookieName}=${token}`;
  }

  function toTeamRow(u: InMemoryUserRecord): TeamMemberRow {
    const inviter = u.invited_by_user_id ? (usersById.get(u.invited_by_user_id) ?? null) : null;
    return {
      id: u.id,
      user_uuid: u.user_uuid,
      full_name: u.full_name,
      email: u.email,
      whatsapp: u.whatsapp,
      role: u.role,
      is_active: u.is_active,
      email_verified_at: u.email_verified_at ?? null,
      invited_by_user_id: u.invited_by_user_id,
      invited_by_email: inviter?.email ?? null,
      invited_by_name: inviter?.full_name ?? null,
      deactivated_at: u.deactivated_at,
      last_login_at: u.last_login_at,
      created_at: u.created_at,
    };
  }

  function seedDefaultUsers() {
    usersById.clear();
    usersByUuid.clear();
    resetTokens.length = 0;
    auditLogs.length = 0;
    sentEmails.length = 0;
    userSeq = 10;
    tokenSeq = 1;
    auditSeq = 1;
    clockMs = Date.parse('2026-12-12T03:00:00.000Z');

    const superadmin: InMemoryUserRecord = {
      id: 1,
      user_uuid: SUPERADMIN_UUID,
      role: USER_ROLE.SUPERADMIN,
      full_name: 'Owner YNG Apparel',
      email: 'owner@yngapparel.web.id',
      whatsapp: '6281200000001',
      password_hash: 'hash_owner',
      is_active: true,
      token_version: 1,
      email_verified_at: '2026-01-01T00:00:00.000Z',
      invited_by_user_id: null,
      deactivated_at: null,
      last_login_at: '2026-12-11T10:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    };

    const staffAdmin: InMemoryUserRecord = {
      id: 2,
      user_uuid: ADMIN_STAFF_UUID,
      role: USER_ROLE.ADMIN,
      full_name: 'Staf Produksi Satu',
      email: 'staf@yngapparel.web.id',
      whatsapp: '6281200000002',
      password_hash: 'hash_staff',
      is_active: true,
      token_version: 1,
      email_verified_at: '2026-06-01T00:00:00.000Z',
      invited_by_user_id: 1,
      deactivated_at: null,
      last_login_at: '2026-12-11T11:00:00.000Z',
      created_at: '2026-06-01T00:00:00.000Z',
    };

    const customer: InMemoryUserRecord = {
      id: 3,
      user_uuid: CUSTOMER_UUID,
      role: USER_ROLE.USER,
      full_name: 'Pelanggan Umum',
      email: 'pelanggan@gmail.com',
      whatsapp: '6281200000003',
      password_hash: 'hash_customer',
      is_active: true,
      token_version: 1,
      email_verified_at: '2026-08-01T00:00:00.000Z',
      invited_by_user_id: null,
      deactivated_at: null,
      last_login_at: null,
      created_at: '2026-08-01T00:00:00.000Z',
    };

    for (const u of [superadmin, staffAdmin, customer]) {
      usersById.set(u.id, u);
      usersByUuid.set(u.user_uuid, u);
    }

    settingsState = {
      settings: {
        store_name: 'YNG Apparel',
        admin_whatsapp: '6281234567890',
        dp_percent: 50,
        dp_min_qty: 6,
        initial_payment_due_hours: 24,
        auto_complete_days: 7,
        dpi_ok_min: 150,
        dpi_warn_min: 100,
        max_design_file_mb: 20,
        signed_url_expiry_seconds: 300,
        temp_upload_ttl_hours: 24,
        production_estimate_text: '5-7 hari kerja',
      },
      items: [],
      homepageConfig: DEFAULT_HOMEPAGE_CONFIG,
      shippingConfig: DEFAULT_SHIPPING_CONFIG,
    };

    paymentAccountState = {
      id: 1,
      method: PAYMENT_METHOD.BANK_TRANSFER,
      providerName: 'BCA',
      accountNumber: '1234567890',
      accountHolder: 'YNG Studio',
      qrImagePath: null,
      qrImageUrl: null,
      instructions: null,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
  }

  beforeAll(async () => {
    const userRepo: UserRepository = {
      async findByEmail(emailLower) {
        for (const u of usersById.values()) {
          if (u.email.toLowerCase() === emailLower) return u;
        }
        return null;
      },
      async findByGoogleSub() {
        return null;
      },
      async findById(id) {
        return usersById.get(id) ?? null;
      },
      async findByUuid(uuid) {
        return usersByUuid.get(uuid) ?? null;
      },
      async createCustomer() {
        throw new Error('not needed');
      },
      async createGoogleCustomer() {
        throw new Error('not needed');
      },
      async linkGoogleAccount() {
        return null;
      },
      async updateUnverifiedCustomer() {
        return null;
      },
      async markEmailVerified(id) {
        const u = usersById.get(id);
        if (!u) return null;
        u.email_verified_at = new Date(clockMs).toISOString();
        return u;
      },
      async updateLastLoginAt(id) {
        const u = usersById.get(id);
        if (u) u.last_login_at = new Date(clockMs).toISOString();
      },
      async updatePasswordAndBumpTokenVersion(id, hash) {
        const u = usersById.get(id);
        if (!u) return null;
        u.password_hash = hash;
        u.token_version += 1;
        return u;
      },
    };

    const authTokenRepo: AuthTokenRepository = {
      async getLatestOtpByEmail(): Promise<EmailVerificationOtpRow | null> {
        return null;
      },
      async countRecentOtpsByEmail() {
        return 0;
      },
      async createOtp() {
        throw new Error('not needed');
      },
      async findActiveOtpByEmail() {
        return null;
      },
      async incrementOtpAttempts() {
        return null;
      },
      async consumeOtpAndVerifyUserAtomic() {
        return null;
      },
      async getLatestPasswordResetByUser(userId) {
        const list = resetTokens.filter((t) => t.user_id === userId).sort((a, b) => b.id - a.id);
        return list[0] ?? null;
      },
      async countRecentPasswordResetsByUser(userId, since) {
        const sinceMs = since.getTime();
        return resetTokens.filter(
          (t) => t.user_id === userId && new Date(t.created_at).getTime() >= sinceMs
        ).length;
      },
      async createPasswordResetToken(input) {
        const row: PasswordResetTokenRow = {
          id: tokenSeq++,
          user_id: input.userId,
          token_hash: input.tokenHash,
          expires_at: input.expiresAt.toISOString(),
          used_at: null,
          created_at: new Date(clockMs).toISOString(),
        };
        resetTokens.push(row);
        return row;
      },
      async consumeResetTokenAndUpdatePasswordAtomic({ tokenHash, newPasswordHash }) {
        const tokenRow = resetTokens.find((t) => t.token_hash === tokenHash);
        if (!tokenRow || tokenRow.used_at !== null) return null;
        if (new Date(tokenRow.expires_at).getTime() <= clockMs) return null;
        const user = usersById.get(tokenRow.user_id);
        if (!user || !user.is_active) return null;

        user.password_hash = newPasswordHash;
        user.token_version += 1;
        user.email_verified_at = user.email_verified_at ?? new Date(clockMs).toISOString();

        for (const t of resetTokens) {
          if (t.user_id === user.id && t.used_at === null) {
            t.used_at = new Date(clockMs).toISOString();
          }
        }
        return user as AuthDbUserRow;
      },
    };

    const auditRepo: AuditLogRepository = {
      async insert(input) {
        const actor = input.actorUserId ? usersById.get(input.actorUserId) : null;
        const row: AdminAuditLogRow = {
          id: auditSeq++,
          uuid: crypto.randomUUID(),
          actor_user_id: input.actorUserId,
          actor_email: input.actorEmail,
          actor_name: actor?.full_name ?? null,
          actor_role: input.actorRole,
          action: input.action,
          target_type: input.targetType,
          target_id: input.targetId ?? null,
          summary: input.summary,
          metadata: input.metadata ?? {},
          ip_address: input.ipAddress ?? null,
          created_at: new Date(clockMs).toISOString(),
        };
        auditLogs.unshift(row);
        return row;
      },
      async list(filter) {
        let filtered = [...auditLogs];
        if (filter.action) {
          filtered = filtered.filter((item) => item.action === filter.action);
        }
        if (filter.search) {
          const q = filter.search.toLowerCase();
          filtered = filtered.filter(
            (item) =>
              item.summary.toLowerCase().includes(q) ||
              item.actor_email.toLowerCase().includes(q) ||
              (item.target_id ?? '').toLowerCase().includes(q)
          );
        }
        const total = filtered.length;
        const offset = (filter.page - 1) * filter.limit;
        return {
          rows: filtered.slice(offset, offset + filter.limit),
          total,
        };
      },
    };

    const teamRepo: TeamRepository = {
      async listStaffMembers() {
        return [...usersById.values()]
          .filter((u) => u.role === USER_ROLE.SUPERADMIN || u.role === USER_ROLE.ADMIN)
          .sort((a, b) => {
            const rankA = a.role === USER_ROLE.SUPERADMIN ? 0 : 1;
            const rankB = b.role === USER_ROLE.SUPERADMIN ? 0 : 1;
            if (rankA !== rankB) return rankA - rankB;
            return a.id - b.id;
          })
          .map(toTeamRow);
      },
      async findStaffByUuid(userUuid) {
        const u = usersByUuid.get(userUuid);
        if (!u || (u.role !== USER_ROLE.SUPERADMIN && u.role !== USER_ROLE.ADMIN)) {
          return null;
        }
        return toTeamRow(u);
      },
      async findUserByEmail(emailLower) {
        for (const u of usersById.values()) {
          if (u.email.toLowerCase() === emailLower) {
            return { id: u.id, user_uuid: u.user_uuid, role: u.role };
          }
        }
        return null;
      },
      async createInvitedStaff(input) {
        const id = userSeq++;
        const record: InMemoryUserRecord = {
          id,
          user_uuid: crypto.randomUUID(),
          role: USER_ROLE.ADMIN,
          full_name: input.fullName,
          email: input.email,
          whatsapp: input.phone,
          password_hash: input.passwordHash,
          is_active: true,
          token_version: 1,
          email_verified_at: null,
          invited_by_user_id: input.invitedByUserId,
          deactivated_at: null,
          last_login_at: null,
          created_at: new Date(clockMs).toISOString(),
        };
        usersById.set(record.id, record);
        usersByUuid.set(record.user_uuid, record);
        return toTeamRow(record);
      },
      async changeStaffRoleAtomic({ userUuid, role }) {
        const target = usersByUuid.get(userUuid);
        if (!target || (target.role !== USER_ROLE.SUPERADMIN && target.role !== USER_ROLE.ADMIN)) {
          return { ok: false, reason: 'NOT_FOUND' };
        }
        const previousRole = target.role;
        const changed = previousRole !== role;
        if (changed && previousRole === USER_ROLE.SUPERADMIN && target.is_active) {
          const activeSupers = [...usersById.values()].filter(
            (u) => u.role === USER_ROLE.SUPERADMIN && u.is_active
          );
          if (activeSupers.length <= 1) {
            return { ok: false, reason: 'LAST_SUPERADMIN' };
          }
        }
        if (changed) {
          target.role = role;
          target.token_version += 1;
        }
        return { ok: true, member: toTeamRow(target), changed, previousRole };
      },
      async setStaffActiveStatusAtomic({ userUuid, isActive }) {
        const target = usersByUuid.get(userUuid);
        if (!target || (target.role !== USER_ROLE.SUPERADMIN && target.role !== USER_ROLE.ADMIN)) {
          return { ok: false, reason: 'NOT_FOUND' };
        }
        if (!isActive && target.role === USER_ROLE.SUPERADMIN && target.is_active) {
          const activeSupers = [...usersById.values()].filter(
            (u) => u.role === USER_ROLE.SUPERADMIN && u.is_active
          );
          if (activeSupers.length <= 1) {
            return { ok: false, reason: 'LAST_SUPERADMIN' };
          }
        }
        const changed = target.is_active !== isActive;
        if (changed) {
          target.is_active = isActive;
          if (isActive) {
            target.deactivated_at = null;
          } else {
            target.deactivated_at = new Date(clockMs).toISOString();
            target.token_version += 1;
            for (const t of resetTokens) {
              if (t.user_id === target.id && t.used_at === null) {
                t.used_at = new Date(clockMs).toISOString();
              }
            }
          }
        }
        return {
          ok: true,
          member: toTeamRow(target),
          changed,
        };
      },
    };

    const emailService = createEmailService({
      config: {
        nodeEnv: 'production',
        isProduction: true,
        provider: 'resend',
        apiKey: 're_test_mock_key',
        from: 'YNG Apparel <noreply@yngapparel.web.id>',
        appPublicUrl: 'https://yngapparel.web.id',
      },
      fetchImpl: (async (input, init) => {
        const url = String(input);
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        sentEmails.push({ url, body });
        return new Response(JSON.stringify({ id: `email_${sentEmails.length}` }), { status: 200 });
      }) as typeof fetch,
    });

    const auditLogService = createAuditLogService({ auditRepo });

    const authService = createAuthService({
      userRepo,
      authTokenRepo,
      emailService,
      saltRounds: 4,
      now: () => new Date(clockMs),
    });

    const adminTeamService = createAdminTeamService({
      teamRepo,
      authTokenRepo,
      emailService,
      auditService: auditLogService,
      saltRounds: 4,
      now: () => new Date(clockMs),
    });

    const mockMasterService = {
      listCategories: async () => [],
      listCollections: async () => [],
      listModels: async () => [],
      listFabrics: async () => [],
      listSizes: async () => [],
      listPrintSizes: async () => [],
      listPaymentAccounts: async () => [paymentAccountState],
      createPaymentAccount: async (input: Partial<PaymentAccountDto>) => {
        paymentAccountState = {
          ...paymentAccountState,
          id: 2,
          method: input.method ?? PAYMENT_METHOD.QRIS,
          providerName: input.providerName ?? 'QRIS Studio',
          accountHolder: input.accountHolder ?? 'YNG Studio',
          accountNumber: input.accountNumber ?? null,
        };
        return paymentAccountState;
      },
      updatePaymentAccount: async (_id: number, patch: Partial<PaymentAccountDto>) => {
        paymentAccountState = {
          ...paymentAccountState,
          ...patch,
        };
        return paymentAccountState;
      },
      deactivatePaymentAccount: async () => {
        paymentAccountState = { ...paymentAccountState, isActive: false };
        return paymentAccountState;
      },
      getSettings: async () => settingsState,
      updateSettings: async (patch: { store_name?: string }) => {
        if (patch.store_name) {
          settingsState = {
            ...settingsState,
            settings: { ...settingsState.settings, store_name: patch.store_name },
          };
        }
        return settingsState;
      },
    } as unknown as AdminMasterService;

    const mockOrderService = {
      listOrders: async () => ({
        items: [],
        meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
      }),
      getKanbanBoard: async (): Promise<AdminKanbanBoardDto> => ({
        columns: [],
        archivedCounts: { completed: 0, cancelled: 0 },
      }),
      getOrderDetail: async () => ({ transactionUuid: ORDER_UUID }) as AdminOrderDetailDto,
      listPayments: async () => ({
        items: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      }),
      generateOrderSpkPdf: async () => ({
        orderCode: 'YNG-TEST',
        pdfBuffer: Buffer.from('%PDF-1.4\n%test\n%%EOF'),
      }),
    } as unknown as AdminOrderService;

    const mockReportService = {
      getDashboardSummary: async (): Promise<AdminDashboardSummaryDto> => ({
        range: { startDate: null, endDate: null, allTime: true },
        kpi: {
          verifiedRevenue: 1_500_000,
          grossVerifiedPayments: 1_500_000,
          refundedAmount: 0,
          totalOrders: 2,
          activeOrders: 1,
          completedOrders: 1,
          cancelledOrders: 0,
          totalQty: 12,
          outstandingBalance: 0,
        },
        operational: {
          newOrdersCount: 1,
          pendingPaymentProofCount: 0,
          readyToProcessCount: 1,
          printQueueCount: 0,
          awaitingSettlementCount: 0,
          overdueOrdersCount: 0,
          incompleteAddressCount: 0,
        },
      }),
      getSalesReport: async () =>
        ({
          range: { startDate: null, endDate: null, allTime: true },
          groupBy: 'day',
          kpi: {
            verifiedRevenue: 1_500_000,
            grossVerifiedPayments: 1_500_000,
            refundedAmount: 0,
            totalOrders: 2,
            activeOrders: 1,
            completedOrders: 1,
            cancelledOrders: 0,
            totalQty: 12,
            outstandingBalance: 0,
          },
          series: [],
          byStatus: [],
          bySource: [],
        }) as AdminSalesReportDto,
      getOrdersReport: async () =>
        ({
          range: { startDate: null, endDate: null, allTime: true },
          kpi: {
            verifiedRevenue: 1_500_000,
            grossVerifiedPayments: 1_500_000,
            refundedAmount: 0,
            totalOrders: 2,
            activeOrders: 1,
            completedOrders: 1,
            cancelledOrders: 0,
            totalQty: 12,
            outstandingBalance: 0,
          },
          rows: [],
        }) as AdminOrdersReportDto,
      getTopModelsReport: async () =>
        ({
          range: { startDate: null, endDate: null, allTime: true },
          totalQty: 0,
          totalRevenue: 0,
          items: [],
        }) as AdminTopModelsReportDto,
      getTopCustomersReport: async () =>
        ({
          range: { startDate: null, endDate: null, allTime: true },
          items: [],
        }) as AdminTopCustomersReportDto,
      exportReportCsv: async () => ({
        filename: 'report-orders.csv',
        csv: 'orderCode,grandTotal\nYNG-TEST,100000\n',
      }),
    } as unknown as AdminReportService;

    const mockReviewService = {
      listAdminReviews: async () => ({
        items: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      }),
    } as unknown as ReviewService;

    app = createApp({
      nodeEnv: 'test',
      enableGeneralLimiter: false,
      findUserByUuid: async (uuid) => usersByUuid.get(uuid) ?? null,
      authService,
      adminTeamService,
      auditLogService,
      adminMasterService: mockMasterService,
      adminOrderService: mockOrderService,
      adminReportService: mockReportService,
      reviewService: mockReviewService,
    });
    await app.ensureGraphQLStarted();
  });

  beforeEach(() => {
    seedDefaultUsers();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  it('1. Matriks RBAC 3-Tier: USER (403 semua admin), ADMIN (200 operasional, 403 sensitif), SUPERADMIN (200 semua + no-store)', async () => {
    const superCookie = makeAuthCookie(usersById.get(1)!);
    const staffCookie = makeAuthCookie(usersById.get(2)!);
    const customerCookie = makeAuthCookie(usersById.get(3)!);

    // Operasional staf (orders, models, reviews, READ paymentAccounts): USER ditolak 403; ADMIN & SUPERADMIN diizinkan
    const staffOpsQueries = [
      'query { adminOrders { items { transactionUuid } } }',
      'query { adminModels { id } }',
      'query { adminReviews { items { uuid } } }',
      'query { adminPaymentAccounts { id providerName } }',
    ];

    for (const query of staffOpsQueries) {
      const custRes = await request(app)
        .post('/graphql')
        .set('Cookie', [customerCookie])
        .send({ query });
      expect(custRes.body.errors[0].extensions.httpStatus).toBe(403);

      const adminRes = await request(app)
        .post('/graphql')
        .set('Cookie', [staffCookie])
        .send({ query });
      expect(adminRes.body.errors).toBeUndefined();
      expect(adminRes.headers['cache-control']).toBe('no-store');

      const superRes = await request(app)
        .post('/graphql')
        .set('Cookie', [superCookie])
        .send({ query });
      expect(superRes.body.errors).toBeUndefined();
      expect(superRes.headers['cache-control']).toBe('no-store');
    }

    // Operasi khusus SUPERADMIN: ADMIN (karyawan) & USER wajib ditolak 403
    const superadminOnlyOps = [
      'query { teamMembers { userUuid email role } }',
      'query { adminAuditLogs { items { uuid action } meta { total } } }',
      'query { adminSettings { settings { store_name } } }',
      'query { adminDashboard { kpi { totalOrders } } }',
      'query { adminSalesReport { groupBy } }',
      'mutation { createAdminPaymentAccount(input: { method: QRIS, providerName: "Hack", accountHolder: "X" }) { id } }',
      'mutation { updateAdminPaymentAccount(id: 1, input: { accountHolder: "Hacker" }) { id } }',
      'mutation { deactivateAdminPaymentAccount(id: 1) { id } }',
      'mutation { updateAdminSettings(input: { store_name: "Diubah Staf" }) { settings { store_name } } }',
      'mutation { inviteStaffMember(input: { fullName: "A", email: "a@yngapparel.web.id" }) { userUuid } }',
      `mutation { setTeamMemberStatus(input: { userUuid: "${ADMIN_STAFF_UUID}", isActive: false }) { userUuid } }`,
    ];

    for (const op of superadminOnlyOps) {
      const custRes = await request(app)
        .post('/graphql')
        .set('Cookie', [customerCookie])
        .send({ query: op });
      expect(custRes.body.errors[0].extensions.httpStatus).toBe(403);

      const staffRes = await request(app)
        .post('/graphql')
        .set('Cookie', [staffCookie])
        .send({ query: op });
      expect(staffRes.body.errors[0].extensions.httpStatus).toBe(403);
    }

    // Endpoint biner REST: SPK PDF boleh untuk ADMIN & SUPERADMIN; Ekspor CSV laporan HANYA SUPERADMIN
    const spkStaff = await request(app)
      .get(`/api/admin/orders/${ORDER_UUID}/spk`)
      .set('Cookie', [staffCookie]);
    expect(spkStaff.status).toBe(200);
    expect(spkStaff.headers['cache-control']).toBe('no-store');

    const csvCustomer = await request(app)
      .get('/api/admin/reports/export')
      .set('Cookie', [customerCookie]);
    expect(csvCustomer.status).toBe(403);

    const csvStaff = await request(app)
      .get('/api/admin/reports/export')
      .set('Cookie', [staffCookie]);
    expect(csvStaff.status).toBe(403);

    const csvAliasStaff = await request(app)
      .get('/api/admin/reports/csv')
      .set('Cookie', [staffCookie]);
    expect(csvAliasStaff.status).toBe(403);

    const csvSuper = await request(app)
      .get('/api/admin/reports/export')
      .set('Cookie', [superCookie]);
    expect(csvSuper.status).toBe(200);
    expect(csvSuper.headers['content-type']).toContain('text/csv');
    expect(csvSuper.headers['cache-control']).toBe('no-store');
  });

  it('2. Manajemen Tim, Email Undangan (@yngapparel.web.id), Aktivasi resetPassword, & Audit Log lengkap', async () => {
    const superCookie = makeAuthCookie(usersById.get(1)!);

    // Undang karyawan baru (input telepon 08 dinormalisasi ke 62)
    const inviteRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `
          mutation Invite($input: InviteStaffMemberInput!) {
            inviteStaffMember(input: $input) {
              userUuid
              fullName
              email
              phone
              role
              status
              isActive
              emailVerifiedAt
              invitedByEmail
            }
          }
        `,
        variables: {
          input: {
            fullName: 'Raka Pratama',
            email: 'raka@yngapparel.web.id',
            phone: '081234567890',
          },
        },
      });

    expect(inviteRes.status).toBe(200);
    expect(inviteRes.headers['cache-control']).toBe('no-store');
    const invited = inviteRes.body.data.inviteStaffMember;
    expect(invited.role).toBe(USER_ROLE.ADMIN);
    expect(invited.phone).toBe('6281234567890');
    expect(invited.isActive).toBe(true);
    expect(invited.status).toBe(TEAM_MEMBER_STATUS.PENDING_ACTIVATION);
    expect(invited.emailVerifiedAt).toBeNull();
    expect(invited.invitedByEmail).toBe('owner@yngapparel.web.id');

    // Verifikasi email terkirim berisi tautan aktivasi ?token=...&invite=1
    expect(sentEmails).toHaveLength(1);
    const inviteBody = sentEmails[0]!.body;
    expect(inviteBody.from).toContain('noreply@yngapparel.web.id');
    expect(inviteBody.to).toEqual(['raka@yngapparel.web.id']);
    const htmlStr = String(inviteBody.html ?? '');
    const tokenMatch =
      /\/reset-password\?token=([a-f0-9]+)&amp;invite=1|\/reset-password\?token=([a-f0-9]+)&invite=1/.exec(
        htmlStr
      );
    const rawToken = tokenMatch?.[1] ?? tokenMatch?.[2];
    expect(rawToken).toBeTruthy();

    // Cooldown kirim ulang undangan (429 INVITE_COOLDOWN)
    const cooldownRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `mutation Resend($uuid: String!) { resendStaffInvite(userUuid: $uuid) { userUuid } }`,
        variables: { uuid: invited.userUuid },
      });
    expect(cooldownRes.body.errors[0].extensions.httpStatus).toBe(429);
    expect(cooldownRes.body.errors[0].extensions.code).toBe('INVITE_COOLDOWN');

    // Setelah cooldown berlalu, kirim ulang berhasil + tercatat audit
    clockMs += 65_000;
    const resendRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `mutation Resend($uuid: String!) { resendStaffInvite(userUuid: $uuid) { userUuid status } }`,
        variables: { uuid: invited.userUuid },
      });
    expect(resendRes.body.errors).toBeUndefined();
    expect(sentEmails).toHaveLength(2);
    const textStr2 = String(sentEmails[1]!.body.text ?? '');
    const match2 = /\/reset-password\?token=([a-f0-9]+)&invite=1/.exec(textStr2);
    const latestToken = match2?.[1] ?? '';
    expect(latestToken).toBeTruthy();

    // Karyawan menyelesaikan aktivasi lewat mutasi resetPassword -> akun ACTIVE dan bisa login sebagai ADMIN
    const activateRes = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation Reset($input: ResetPasswordInput!) {
            resetPassword(input: $input) { message }
          }
        `,
        variables: {
          input: { token: latestToken, newPassword: 'StaffPassword123!' },
        },
      });
    expect(activateRes.body.errors).toBeUndefined();

    const loginRes = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation Login($input: LoginInput!) {
            login(input: $input) {
              user { userUuid role email }
            }
          }
        `,
        variables: {
          input: { email: 'raka@yngapparel.web.id', password: 'StaffPassword123!' },
        },
      });
    expect(loginRes.body.errors).toBeUndefined();
    expect(loginRes.body.data.login.user.role).toBe(USER_ROLE.ADMIN);

    // Resend pada staf yang sudah aktif ditolak (400 ALREADY_ACTIVATED)
    const alreadyRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `mutation Resend($uuid: String!) { resendStaffInvite(userUuid: $uuid) { userUuid } }`,
        variables: { uuid: invited.userUuid },
      });
    expect(alreadyRes.body.errors[0].extensions.code).toBe('ALREADY_ACTIVATED');

    // Mutasi Rekening Bank & Pengaturan Sistem oleh SUPERADMIN juga tercatat ke Audit Log
    await request(app).post('/graphql').set('Cookie', [superCookie]).send({
      query: `mutation { updateAdminPaymentAccount(id: 1, input: { accountHolder: "PT YNG Apparel" }) { id } }`,
    });
    await request(app).post('/graphql').set('Cookie', [superCookie]).send({
      query: `mutation { updateAdminSettings(input: { store_name: "YNG Flagship" }) { settings { store_name } } }`,
    });

    // teamMembers hanya menampilkan SUPERADMIN & ADMIN (tidak membocorkan CUSTOMER)
    const teamListRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({ query: '{ teamMembers { email role status } }' });
    expect(teamListRes.body.data.teamMembers.map((m: { email: string }) => m.email)).not.toContain(
      'pelanggan@gmail.com'
    );
    const rakaMember = teamListRes.body.data.teamMembers.find(
      (m: { email: string }) => m.email === 'raka@yngapparel.web.id'
    );
    expect(rakaMember.status).toBe(TEAM_MEMBER_STATUS.ACTIVE);

    // Verifikasi semua event masuk adminAuditLogs
    const auditRes = await request(app).post('/graphql').set('Cookie', [superCookie]).send({
      query:
        '{ adminAuditLogs(filter: { page: 1, limit: 20 }) { items { action actorEmail targetId } meta { total } } }',
    });
    const actions = auditRes.body.data.adminAuditLogs.items.map(
      (item: { action: string }) => item.action
    );
    expect(actions).toContain(ADMIN_AUDIT_ACTION.TEAM_STAFF_INVITED);
    expect(actions).toContain(ADMIN_AUDIT_ACTION.TEAM_INVITE_RESENT);
    expect(actions).toContain(ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_UPDATED);
    expect(actions).toContain(ADMIN_AUDIT_ACTION.SETTINGS_UPDATED);
  });

  it('3. Immediate Session Revocation: menonaktifkan ADMIN langsung menggugurkan sesi/cookie pada request berikutnya', async () => {
    const superCookie = makeAuthCookie(usersById.get(1)!);
    const staffOldCookie = makeAuthCookie(usersById.get(2)!);

    // Sebelum dinonaktifkan, staf dapat mengakses adminOrders
    const beforeRes = await request(app)
      .post('/graphql')
      .set('Cookie', [staffOldCookie])
      .send({ query: 'query { adminOrders { items { transactionUuid } } }' });
    expect(beforeRes.body.errors).toBeUndefined();

    // SUPERADMIN menonaktifkan akun staf
    const deactivateRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `
          mutation SetStatus($input: SetTeamMemberStatusInput!) {
            setTeamMemberStatus(input: $input) { userUuid isActive status }
          }
        `,
        variables: { input: { userUuid: ADMIN_STAFF_UUID, isActive: false } },
      });
    expect(deactivateRes.body.errors).toBeUndefined();
    expect(deactivateRes.body.data.setTeamMemberStatus.isActive).toBe(false);
    expect(deactivateRes.body.data.setTeamMemberStatus.status).toBe(TEAM_MEMBER_STATUS.INACTIVE);

    // Seketika request berikutnya dengan JWT lama ditolak (401 + cookie dicabut)
    const afterGraphql = await request(app)
      .post('/graphql')
      .set('Cookie', [staffOldCookie])
      .send({ query: 'query { adminOrders { items { transactionUuid } } }' });
    expect(afterGraphql.body.errors[0].extensions.httpStatus).toBe(401);

    const afterBinary = await request(app)
      .get(`/api/admin/orders/${ORDER_UUID}/spk`)
      .set('Cookie', [staffOldCookie]);
    expect(afterBinary.status).toBe(401);

    // Bahkan jika diaktifkan kembali, cookie lama tetap tidak berlaku karena token_version naik
    const reactivateRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `
          mutation SetStatus($input: SetTeamMemberStatusInput!) {
            setTeamMemberStatus(input: $input) { userUuid isActive status }
          }
        `,
        variables: { input: { userUuid: ADMIN_STAFF_UUID, isActive: true } },
      });
    expect(reactivateRes.body.data.setTeamMemberStatus.isActive).toBe(true);

    const reuseOldTokenAfterReactivate = await request(app)
      .post('/graphql')
      .set('Cookie', [staffOldCookie])
      .send({ query: 'query { adminOrders { items { transactionUuid } } }' });
    expect(reuseOldTokenAfterReactivate.body.errors[0].extensions.httpStatus).toBe(401);
  });

  it('4. Anti-Lockout & Rate Limiter: tolak nonaktifkan diri sendiri / SUPERADMIN terakhir & blokir batching mutasi tim', async () => {
    const superCookie = makeAuthCookie(usersById.get(1)!);

    // Tolak menonaktifkan diri sendiri
    const selfRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `
          mutation SetStatus($input: SetTeamMemberStatusInput!) {
            setTeamMemberStatus(input: $input) { userUuid }
          }
        `,
        variables: { input: { userUuid: SUPERADMIN_UUID, isActive: false } },
      });
    expect(selfRes.body.errors[0].extensions.httpStatus).toBe(400);
    expect(selfRes.body.errors[0].extensions.code).toBe('CANNOT_DEACTIVATE_SELF');

    // Simulasi jika ada second superadmin memanggil penonaktifan terhadap superadmin aktif terakhir (set user #1 inactive only in query logic by testing another actor)
    const secondSuperId = 99;
    const secondSuperUuid = '00000000-0000-4000-8000-000000000099';
    const secondSuper: InMemoryUserRecord = {
      id: secondSuperId,
      user_uuid: secondSuperUuid,
      role: USER_ROLE.ADMIN, // temporarily non-superadmin actor only to isolate last active superadmin check -> upgrade to SUPERADMIN if two active? Instead, check service directly with 1 active SUPERADMIN!
      full_name: 'Audit Tester',
      email: 'second@yngapparel.web.id',
      whatsapp: null,
      password_hash: 'x',
      is_active: true,
      token_version: 1,
      email_verified_at: '2026-01-01T00:00:00.000Z',
      invited_by_user_id: null,
      deactivated_at: null,
      last_login_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
    };
    const svc = createAdminTeamService({
      teamRepo: {
        listStaffMembers: async () => [],
        findStaffByUuid: async () => null,
        findUserByEmail: async () => null,
        createInvitedStaff: async () => {
          throw new Error('unused');
        },
        setStaffActiveStatusAtomic: async () => ({ ok: false, reason: 'LAST_SUPERADMIN' }),
        changeStaffRoleAtomic: async () => ({ ok: false, reason: 'LAST_SUPERADMIN' }),
      },
    });
    await expect(
      svc.setTeamMemberStatus({
        actor: {
          id: secondSuper.id,
          userUuid: secondSuper.user_uuid,
          fullName: secondSuper.full_name,
          email: secondSuper.email,
          whatsapp: secondSuper.whatsapp,
          role: USER_ROLE.SUPERADMIN,
          tokenVersion: 1,
        },
        input: { userUuid: SUPERADMIN_UUID, isActive: false },
      })
    ).rejects.toMatchObject({ status: 400, code: 'LAST_SUPERADMIN_PROTECTED' });

    // Anti-batching multiple sensitive team mutations
    const batchTeamRes = await request(app)
      .post('/graphql')
      .set('Cookie', [superCookie])
      .send({
        query: `
          mutation {
            a: inviteStaffMember(input: { fullName: "X", email: "x@yng.id" }) { userUuid }
            b: resendStaffInvite(userUuid: "${ADMIN_STAFF_UUID}") { userUuid }
          }
        `,
      });
    expect(batchTeamRes.status).toBe(400);
    expect(batchTeamRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
  });

  it('5. Notifikasi admin mencakup ADMIN & SUPERADMIN aktif + integritas migrasi 015 LF & RLS', async () => {
    let capturedSql = '';
    let capturedParams: unknown[] = [];
    const notifModel = createNotificationModel({
      query: (async (sql: string, params: unknown[] = []) => {
        capturedSql = sql;
        capturedParams = params;
        return { rows: [{ id: 1 }, { id: 2 }], rowCount: 2 } as never;
      }) as never,
    });

    const ids = await notifModel.findActiveAdminUserIds();
    expect(ids).toEqual([1, 2]);
    expect(capturedSql).toContain('role IN ($1, $2)');
    expect(capturedSql).toContain('is_active = TRUE');
    expect(capturedParams).toEqual([USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN]);

    // Verifikasi integritas file SQL migrasi 015
    const migrationPath = fileURLToPath(
      new URL('../db/migrations/015_rbac_superadmin_and_audit_logs.sql', import.meta.url)
    );
    const sqlText = await fs.readFile(migrationPath, 'utf8');
    const sqlWithoutComments = sqlText.replace(/--.*$/gm, '');
    expect(sqlText.includes('\r\n')).toBe(false);
    expect(sqlWithoutComments).not.toMatch(/ADD\s+VALUE/i);
    expect(sqlText).toContain(
      "CREATE TYPE public.user_role_t AS ENUM ('SUPERADMIN', 'ADMIN', 'USER')"
    );
    expect(sqlText).toContain("WHERE role = 'SUPERADMIN'");
    expect(sqlText).toContain("SET role = 'SUPERADMIN'");
    expect(sqlText).toContain('CREATE TABLE IF NOT EXISTS public.admin_audit_logs');
    expect(sqlText).toContain('ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY');
  });
});
