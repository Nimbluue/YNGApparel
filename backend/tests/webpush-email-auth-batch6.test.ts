import crypto from 'node:crypto';
import { NOTIFICATION_TYPE, USER_ROLE, type UserRole } from '@yng/shared';
import bcrypt from 'bcrypt';
import rateLimit from 'express-rate-limit';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AuthTokenRepository,
  EmailVerificationOtpRow,
  PasswordResetTokenRow,
} from '../src/models/authTokenModel.js';
import type { NotificationRepository, NotificationRow } from '../src/models/notificationModel.js';
import type {
  PushSubscriptionRepository,
  PushSubscriptionRow,
} from '../src/models/pushSubscriptionModel.js';
import type {
  CreateCustomerUserInput,
  UpdateUnverifiedCustomerInput,
  UserRepository,
} from '../src/models/userModel.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { createApp } = await import('../src/app.js');
const { BCRYPT_SALT_ROUNDS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createEmailService } = await import('../src/services/emailService.js');
const { createNotificationService } = await import('../src/services/notificationService.js');
const { createWebPushService } = await import('../src/services/webPushService.js');

interface StoredUser extends AuthDbUserWithPasswordRow {
  role: UserRole;
}

function getSetCookies(res: request.Response): string[] {
  const header = res.headers['set-cookie'];
  if (!header) return [];
  return Array.isArray(header) ? header : [String(header)];
}

function extractCookieToken(setCookies: string[], cookieName: string): string | null {
  for (const cookie of setCookies) {
    const match = new RegExp(`^${cookieName}=([^;]+)`).exec(cookie);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
}

function createBatch6Harness() {
  const ADMIN_UUID = '00000000-0000-4000-8000-000000000601';
  const VERIFIED_USER_UUID = '11111111-1111-4111-8111-111111111602';

  let usersById = new Map<number, StoredUser>();
  let otps: EmailVerificationOtpRow[] = [];
  let resetTokens: PasswordResetTokenRow[] = [];
  let pushSubscriptions: PushSubscriptionRow[] = [];
  let notificationRows: NotificationRow[] = [];
  let seq = 1;
  let clockMs = Date.UTC(2026, 11, 11, 10, 0, 0);
  let otpCounter = 100000;
  let tokenCounter = 1;
  let verifiedPasswordHash = '';

  const sentOtps: Array<{ to: string; otp: string; fullName: string }> = [];
  const sentResets: Array<{ to: string; resetToken: string; fullName: string }> = [];

  function reset(initialVerifiedHash: string) {
    verifiedPasswordHash = initialVerifiedHash;
    seq = 1;
    clockMs = Date.UTC(2026, 11, 11, 10, 0, 0);
    otpCounter = 100000;
    tokenCounter = 1;
    otps = [];
    resetTokens = [];
    pushSubscriptions = [];
    notificationRows = [];
    sentOtps.length = 0;
    sentResets.length = 0;

    usersById = new Map<number, StoredUser>([
      [
        1,
        {
          id: 1,
          user_uuid: ADMIN_UUID,
          role: USER_ROLE.ADMIN,
          full_name: 'Admin Studio',
          email: 'admin@yngapparel.web.id',
          whatsapp: '6281200000601',
          password_hash: verifiedPasswordHash,
          is_active: true,
          token_version: 1,
          email_verified_at: '2026-01-01T00:00:00.000Z',
          last_login_at: null,
        },
      ],
      [
        2,
        {
          id: 2,
          user_uuid: VERIFIED_USER_UUID,
          role: USER_ROLE.USER,
          full_name: 'Budi Terverifikasi',
          email: 'budi@yngapparel.web.id',
          whatsapp: '6281200000602',
          password_hash: verifiedPasswordHash,
          is_active: true,
          token_version: 1,
          email_verified_at: '2026-01-01T00:00:00.000Z',
          last_login_at: null,
        },
      ],
    ]);
  }

  const userRepo: UserRepository = {
    async findByEmail(emailLower) {
      for (const user of usersById.values()) {
        if (user.email.toLowerCase() === emailLower.toLowerCase()) {
          return { ...user };
        }
      }
      return null;
    },
    async findByGoogleSub() {
      return null;
    },
    async findById(id) {
      const user = usersById.get(id);
      return user ? { ...user } : null;
    },
    async findByUuid(userUuid) {
      for (const user of usersById.values()) {
        if (user.user_uuid === userUuid) {
          return {
            id: user.id,
            user_uuid: user.user_uuid,
            role: user.role,
            full_name: user.full_name,
            email: user.email,
            whatsapp: user.whatsapp,
            is_active: user.is_active,
            token_version: user.token_version,
            email_verified_at: user.email_verified_at,
          };
        }
      }
      return null;
    },
    async createCustomer(input: CreateCustomerUserInput): Promise<AuthDbUserRow> {
      const created: StoredUser = {
        id: seq++ + 100,
        user_uuid: crypto.randomUUID(),
        role: USER_ROLE.USER,
        full_name: input.fullName,
        email: input.email.toLowerCase(),
        whatsapp: input.whatsapp,
        password_hash: input.passwordHash,
        is_active: true,
        token_version: 0,
        email_verified_at: null,
        last_login_at: null,
      };
      usersById.set(created.id, created);
      return {
        id: created.id,
        user_uuid: created.user_uuid,
        role: created.role,
        full_name: created.full_name,
        email: created.email,
        whatsapp: created.whatsapp,
        is_active: created.is_active,
        token_version: created.token_version,
        email_verified_at: created.email_verified_at,
      };
    },
    async createGoogleCustomer() {
      throw new Error('not needed');
    },
    async linkGoogleAccount() {
      return null;
    },
    async updateUnverifiedCustomer(id: number, input: UpdateUnverifiedCustomerInput) {
      const user = usersById.get(id);
      if (!user || !user.is_active || user.email_verified_at !== null) {
        return null;
      }
      user.full_name = input.fullName;
      user.whatsapp = input.whatsapp;
      user.password_hash = input.passwordHash;
      return {
        id: user.id,
        user_uuid: user.user_uuid,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        whatsapp: user.whatsapp,
        is_active: user.is_active,
        token_version: user.token_version,
        email_verified_at: user.email_verified_at,
      };
    },
    async markEmailVerified(id) {
      const user = usersById.get(id);
      if (!user || !user.is_active) return null;
      user.email_verified_at = user.email_verified_at ?? new Date(clockMs).toISOString();
      user.last_login_at = new Date(clockMs).toISOString();
      return { ...user };
    },
    async updateLastLoginAt(id) {
      const user = usersById.get(id);
      if (user) {
        user.last_login_at = new Date(clockMs).toISOString();
      }
    },
    async updatePasswordAndBumpTokenVersion(id, newPasswordHash) {
      const user = usersById.get(id);
      if (!user || !user.is_active) return null;
      user.password_hash = newPasswordHash;
      user.token_version += 1;
      return { ...user };
    },
  };

  const authTokenRepo: AuthTokenRepository = {
    async getLatestOtpByEmail(emailLower) {
      return otps.find((row) => row.email.toLowerCase() === emailLower.toLowerCase()) ?? null;
    },
    async countRecentOtpsByEmail(emailLower, since) {
      return otps.filter(
        (row) =>
          row.email.toLowerCase() === emailLower.toLowerCase() &&
          new Date(row.created_at).getTime() >= since.getTime()
      ).length;
    },
    async createOtp(input) {
      const nowIso = new Date(clockMs).toISOString();
      for (const row of otps) {
        if (row.user_id === input.userId && row.consumed_at === null) {
          row.consumed_at = nowIso;
        }
      }
      const created: EmailVerificationOtpRow = {
        id: seq++,
        user_id: input.userId,
        email: input.email.toLowerCase(),
        otp_hash: input.otpHash,
        attempts: 0,
        max_attempts: input.maxAttempts,
        expires_at: input.expiresAt.toISOString(),
        consumed_at: null,
        created_at: nowIso,
      };
      otps.unshift(created);
      return { ...created };
    },
    async findActiveOtpByEmail(emailLower) {
      return (
        otps.find(
          (row) => row.email.toLowerCase() === emailLower.toLowerCase() && row.consumed_at === null
        ) ?? null
      );
    },
    async incrementOtpAttempts(otpId) {
      const row = otps.find((item) => item.id === otpId && item.consumed_at === null);
      if (!row) return null;
      row.attempts += 1;
      if (row.attempts >= row.max_attempts) {
        row.consumed_at = new Date(clockMs).toISOString();
      }
      return { ...row };
    },
    async consumeOtpAndVerifyUserAtomic(otpId, userId) {
      const row = otps.find((item) => item.id === otpId && item.user_id === userId);
      if (!row || row.consumed_at !== null) return null;
      if (new Date(row.expires_at).getTime() <= clockMs) return null;
      row.consumed_at = new Date(clockMs).toISOString();
      const user = usersById.get(userId);
      if (!user || !user.is_active) return null;
      user.email_verified_at = user.email_verified_at ?? new Date(clockMs).toISOString();
      user.last_login_at = new Date(clockMs).toISOString();
      return { ...user };
    },
    async getLatestPasswordResetByUser(userId) {
      return resetTokens.find((row) => row.user_id === userId) ?? null;
    },
    async countRecentPasswordResetsByUser(userId, since) {
      return resetTokens.filter(
        (row) => row.user_id === userId && new Date(row.created_at).getTime() >= since.getTime()
      ).length;
    },
    async createPasswordResetToken(input) {
      const created: PasswordResetTokenRow = {
        id: seq++,
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt.toISOString(),
        used_at: null,
        created_at: new Date(clockMs).toISOString(),
      };
      resetTokens.unshift(created);
      return { ...created };
    },
    async consumeResetTokenAndUpdatePasswordAtomic({ tokenHash, newPasswordHash }) {
      const row = resetTokens.find((item) => item.token_hash === tokenHash);
      if (!row || row.used_at !== null) return null;
      if (new Date(row.expires_at).getTime() <= clockMs) return null;
      const user = usersById.get(row.user_id);
      if (!user || !user.is_active) return null;
      user.password_hash = newPasswordHash;
      user.token_version += 1;
      user.email_verified_at = user.email_verified_at ?? new Date(clockMs).toISOString();
      const usedIso = new Date(clockMs).toISOString();
      for (const item of resetTokens) {
        if (item.user_id === row.user_id && item.used_at === null) {
          item.used_at = usedIso;
        }
      }
      return { ...user };
    },
  };

  const pushRepo: PushSubscriptionRepository = {
    async upsertSubscription(input) {
      const existing = pushSubscriptions.find(
        (row) => row.user_id === input.userId && row.endpoint === input.endpoint
      );
      const nowIso = new Date(clockMs).toISOString();
      if (existing) {
        existing.p256dh = input.p256dh;
        existing.auth = input.auth;
        existing.user_agent = input.userAgent;
        existing.updated_at = nowIso;
        return { ...existing };
      }
      const created: PushSubscriptionRow = {
        id: seq++,
        uuid: crypto.randomUUID(),
        user_id: input.userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        user_agent: input.userAgent,
        created_at: nowIso,
        updated_at: nowIso,
      };
      pushSubscriptions.push(created);
      return { ...created };
    },
    async removeSubscription(userId, endpoint) {
      const before = pushSubscriptions.length;
      pushSubscriptions = pushSubscriptions.filter(
        (row) => !(row.user_id === userId && row.endpoint === endpoint)
      );
      return pushSubscriptions.length < before;
    },
    async removeSubscriptionByEndpoint(endpoint) {
      const before = pushSubscriptions.length;
      pushSubscriptions = pushSubscriptions.filter((row) => row.endpoint !== endpoint);
      return before - pushSubscriptions.length;
    },
    async listByUserIds(userIds) {
      const idSet = new Set(userIds);
      return pushSubscriptions.filter((row) => idSet.has(row.user_id));
    },
  };

  const notificationRepo: NotificationRepository = {
    async insertOne(input) {
      const row: NotificationRow = {
        id: seq++,
        uuid: crypto.randomUUID(),
        user_id: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        link_path: input.linkPath,
        order_uuid: input.orderUuid,
        is_read: false,
        read_at: null,
        created_at: new Date(clockMs).toISOString(),
      };
      notificationRows.push(row);
      return row;
    },
    async insertManyForUsers(input) {
      return input.userIds.map((uid) => {
        const row: NotificationRow = {
          id: seq++,
          uuid: crypto.randomUUID(),
          user_id: uid,
          type: input.type,
          title: input.title,
          message: input.message,
          link_path: input.linkPath,
          order_uuid: input.orderUuid,
          is_read: false,
          read_at: null,
          created_at: new Date(clockMs).toISOString(),
        };
        notificationRows.push(row);
        return row;
      });
    },
    async findActiveAdminUserIds() {
      return [1];
    },
    async listByUser(userId, options) {
      const all = notificationRows.filter((row) => row.user_id === userId);
      const unreadCount = all.filter((row) => !row.is_read).length;
      const rows = (options.unreadOnly ? all.filter((row) => !row.is_read) : all).slice(
        0,
        options.limit
      );
      return { rows, unreadCount };
    },
    async markReadByUuid() {
      return null;
    },
    async markAllReadByUser() {
      return 0;
    },
  };

  const sendPushSpy = vi.fn(
    async (sub: { endpoint: string }, _payload?: string | Buffer | null) => {
      if (sub.endpoint.includes('expired-410')) {
        const err = new Error('Gone') as Error & { statusCode: number };
        err.statusCode = 410;
        throw err;
      }
      return { statusCode: 201, body: '', headers: {} };
    }
  );

  const webPushService = createWebPushService({
    repo: pushRepo,
    config: {
      publicKey: 'BTestVapidPublicKey_1234567890abcdefghijklmnopqrstuvwxyz',
      privateKey: 'testVapidPrivateKey_1234567890',
      subject: 'mailto:admin@yngapparel.web.id',
    },
    sendNotification: sendPushSpy as unknown as typeof import('web-push').sendNotification,
  });

  const notificationService = createNotificationService({
    notificationRepo,
    webPush: webPushService,
  });

  const authService = createAuthService({
    userRepo,
    authTokenRepo,
    emailService: {
      async sendRegistrationOtpEmail(input) {
        sentOtps.push({ to: input.to, otp: input.otp, fullName: input.fullName });
        return { delivered: true, provider: 'console', messageId: 'mock-otp' };
      },
      async sendPasswordResetEmail(input) {
        sentResets.push({ to: input.to, resetToken: input.resetToken, fullName: input.fullName });
        return { delivered: true, provider: 'console', messageId: 'mock-reset' };
      },
    },
    now: () => new Date(clockMs),
    generateOtp: () => {
      otpCounter += 1;
      return String(otpCounter);
    },
    generateResetToken: () => {
      tokenCounter += 1;
      return `${String(tokenCounter).padStart(4, '0')}${'a'.repeat(60)}`;
    },
    saltRounds: 4,
  });

  return {
    ADMIN_UUID,
    VERIFIED_USER_UUID,
    userRepo,
    pushRepo,
    authService,
    webPushService,
    notificationService,
    sendPushSpy,
    sentOtps,
    sentResets,
    getPushSubscriptions: () => pushSubscriptions,
    getUsers: () => Array.from(usersById.values()),
    getOtps: () => otps,
    getResetTokens: () => resetTokens,
    advanceSeconds: (sec: number) => {
      clockMs += sec * 1000;
    },
    reset,
  };
}

describe('Batch 6 — Web Push (VAPID) + Transactional Email Auth (OTP 6 Digit & Reset Sandi)', () => {
  const h = createBatch6Harness();
  let app: ReturnType<typeof createApp>;
  let userCookie = '';

  beforeAll(async () => {
    const hash = await bcrypt.hash('Rahasia123!', BCRYPT_SALT_ROUNDS);
    h.reset(hash);

    userCookie = `${env.cookieName}=${signAuthToken({
      userUuid: h.VERIFIED_USER_UUID,
      role: USER_ROLE.USER,
      tokenVersion: 1,
    })}`;

    app = createApp({
      enableGeneralLimiter: false,
      authService: h.authService,
      notificationService: h.notificationService,
      webPushService: h.webPushService,
      findUserByUuid: h.userRepo.findByUuid,
      otpLimiter: (_req, _res, next) => next(),
      passwordResetLimiter: (_req, _res, next) => next(),
    });
    await app.ensureGraphQLStarted();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  beforeEach(async () => {
    const hash = await bcrypt.hash('Rahasia123!', 4);
    h.reset(hash);
    h.sendPushSpy.mockClear();
  });

  describe('1. W3C Web Push Subscriptions & Auto-Cleanup 410 Gone', () => {
    it('menolak Guest (401), menolak endpoint bukan https:// (400), menyimpan subscription sah (200 + no-store), & menghapus otomatis saat 410 Gone', async () => {
      // Guest ditolak 401 pada register & unregister
      const guestReg = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RegisterPushSubscriptionInput!) {
              registerPushSubscription(input: $input)
            }
          `,
          variables: {
            input: {
              endpoint: 'https://fcm.googleapis.com/fcm/send/guest-test',
              keys: { p256dh: 'BTestKey1234567890', auth: 'AuthSecret12345' },
            },
          },
        });
      expect(guestReg.status).toBe(200);
      expect(guestReg.body.errors[0].extensions.httpStatus).toBe(401);

      const guestUnreg = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($ep: String!) { unregisterPushSubscription(endpoint: $ep) }`,
          variables: { ep: 'https://fcm.googleapis.com/fcm/send/guest-test' },
        });
      expect(guestUnreg.status).toBe(200);
      expect(guestUnreg.body.errors[0].extensions.httpStatus).toBe(401);

      // Query webPushConfig mengembalikan kunci publik & no-store
      const cfgRes = await request(app)
        .post('/graphql')
        .send({ query: `{ webPushConfig { enabled publicKey } }` });
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.headers['cache-control']).toBe('no-store');
      expect(cfgRes.body.data.webPushConfig.enabled).toBe(true);
      expect(cfgRes.body.data.webPushConfig.publicKey).toContain('BTestVapidPublicKey');

      // Tolak endpoint tidak aman: http://, javascript:, dan IP internal / localhost
      for (const badEndpoint of [
        'http://push.example.com/sub',
        'javascript:alert(1)',
        'https://127.0.0.1/push',
        'https://169.254.169.254/latest',
        'https://localhost/push',
      ]) {
        const badRes = await request(app)
          .post('/graphql')
          .set('Cookie', [userCookie])
          .send({
            query: `
              mutation($input: RegisterPushSubscriptionInput!) {
                registerPushSubscription(input: $input)
              }
            `,
            variables: {
              input: {
                endpoint: badEndpoint,
                keys: { p256dh: 'BTestKey1234567890', auth: 'AuthSecret12345' },
              },
            },
          });
        expect(badRes.status).toBe(200);
        expect(badRes.body.errors[0].extensions.httpStatus).toBe(400);
      }

      // Simpan 2 subscription HTTPS sah (1 aktif, 1 expired-410)
      const activeEndpoint = 'https://fcm.googleapis.com/fcm/send/active-device-1';
      const staleEndpoint = 'https://fcm.googleapis.com/fcm/send/expired-410-device-2';

      for (const ep of [activeEndpoint, staleEndpoint]) {
        const okRes = await request(app)
          .post('/graphql')
          .set('Cookie', [userCookie])
          .send({
            query: `
              mutation($input: RegisterPushSubscriptionInput!) {
                registerPushSubscription(input: $input)
              }
            `,
            variables: {
              input: {
                endpoint: ep,
                keys: { p256dh: 'BTestKey1234567890', auth: 'AuthSecret12345' },
                userAgent: 'Vitest-Browser/1.0',
              },
            },
          });
        expect(okRes.status).toBe(200);
        expect(okRes.headers['cache-control']).toBe('no-store');
        expect(okRes.body.data.registerPushSubscription).toBe(true);
      }

      expect(h.getPushSubscriptions()).toHaveLength(2);

      // Kirim push lewat notificationService.notifyUser -> tag=notification.uuid, 410 otomatis dihapus
      const notif = await h.notificationService.notifyUser({
        userId: 2,
        type: NOTIFICATION_TYPE.ORDER_CREATED,
        title: 'Pesanan Dibuat',
        message: 'Pesanan Anda sedang diperiksa.',
        linkPath: '/pesanan/123',
      });
      expect(notif).not.toBeNull();

      // Tunggu fire-and-forget microtask selesai
      await new Promise((resolve) => setTimeout(resolve, 25));

      expect(h.sendPushSpy).toHaveBeenCalledTimes(2);
      const sentPayload = JSON.parse(String(h.sendPushSpy.mock.calls[0]?.[1])) as {
        tag: string;
        url: string;
      };
      expect(sentPayload.tag).toBe(notif!.uuid);
      expect(sentPayload.url).toBe('/pesanan/123');
      // Subscription expired-410 otomatis terhapus dari store, menyisakan hanya 1 aktif
      expect(h.getPushSubscriptions()).toHaveLength(1);
      expect(h.getPushSubscriptions()[0]?.endpoint).toBe(activeEndpoint);

      // Unregister subscription aktif
      const unregRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userCookie])
        .send({
          query: `mutation($ep: String!) { unregisterPushSubscription(endpoint: $ep) }`,
          variables: { ep: activeEndpoint },
        });
      expect(unregRes.status).toBe(200);
      expect(unregRes.headers['cache-control']).toBe('no-store');
      expect(unregRes.body.data.unregisterPushSubscription).toBe(true);
      expect(h.getPushSubscriptions()).toHaveLength(0);
    });

    it('melewati pengiriman push dengan aman tanpa throw jika VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY kosong', async () => {
      await h.pushRepo.upsertSubscription({
        userId: 2,
        endpoint: 'https://fcm.googleapis.com/fcm/send/no-vapid',
        p256dh: 'BTestKey1234567890',
        auth: 'AuthSecret12345',
        userAgent: null,
      });

      const noopPush = createWebPushService({
        repo: h.pushRepo,
        config: { publicKey: '', privateKey: '', subject: '' },
      });

      expect(noopPush.getPublicConfig()).toEqual({ enabled: false, publicKey: null });
      const res = await noopPush.sendPushToUsers([2], {
        title: 'Tes',
        body: 'Aman',
        url: '/',
        tag: 't1',
      });
      expect(res).toEqual({ sent: 0, failed: 0, removed: 0 });
    });
  });

  describe('2. Email Service (Resend / Brevo / Console & Production Log Guard)', () => {
    it('mengirim via Resend & Brevo memakai fetch, menggunakan APP_PUBLIC_URL, dan tidak pernah mencetak OTP/token di production', async () => {
      const fetchCalls: Array<{ url: string; init: RequestInit }> = [];
      const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        fetchCalls.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify({ id: 'msg-1', messageId: 'brevo-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const resendSvc = createEmailService({
        fetchImpl: mockFetch as unknown as typeof fetch,
        config: {
          nodeEnv: 'production',
          isProduction: true,
          provider: 'resend',
          apiKey: 're_test_key',
          from: 'YNG Apparel <noreply@yngapparel.web.id>',
          appPublicUrl: 'https://yngapparel.web.id',
        },
      });

      await resendSvc.sendPasswordResetEmail({
        to: 'pelanggan@yngapparel.web.id',
        fullName: 'Siti <script>alert(1)</script>',
        resetToken: 'SECRET_RESET_TOKEN_999',
      });

      expect(fetchCalls[0]?.url).toBe('https://api.resend.com/emails');
      const resendBody = JSON.parse(String(fetchCalls[0]?.init.body)) as {
        html: string;
        text: string;
      };
      expect(resendBody.html).toContain(
        'https://yngapparel.web.id/reset-password?token=SECRET_RESET_TOKEN_999'
      );
      expect(resendBody.html).not.toContain('<script>alert(1)</script>');

      const brevoSvc = createEmailService({
        fetchImpl: mockFetch as unknown as typeof fetch,
        config: {
          nodeEnv: 'production',
          isProduction: true,
          provider: 'brevo',
          apiKey: 'xkeysib_test_key',
          from: 'YNG Apparel <noreply@yngapparel.web.id>',
          appPublicUrl: 'https://yng.fahdka.my.id',
        },
      });

      await brevoSvc.sendRegistrationOtpEmail({
        to: 'user@yngapparel.web.id',
        fullName: 'Andi',
        otp: '654321',
      });

      expect(fetchCalls[1]?.url).toBe('https://api.brevo.com/v3/smtp/email');
      expect((fetchCalls[1]?.init.headers as Record<string, string>)['api-key']).toBe(
        'xkeysib_test_key'
      );

      // Di production dengan config kosong, log tidak boleh membocorkan OTP maupun token
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
      const misconfiguredProd = createEmailService({
        config: {
          nodeEnv: 'production',
          isProduction: true,
          provider: 'console',
          apiKey: '',
        },
      });
      await expect(
        misconfiguredProd.sendRegistrationOtpEmail({
          to: 'user@yngapparel.web.id',
          fullName: 'Andi',
          otp: '998877',
        })
      ).rejects.toMatchObject({ status: 503 });
      const loggedOutput = [...errSpy.mock.calls, ...infoSpy.mock.calls].flat().join(' ');
      expect(loggedOutput).not.toContain('998877');
      errSpy.mockRestore();
      infoSpy.mockRestore();
    });
  });

  describe('3. Registrasi, Verifikasi OTP 6 Digit, Cooldown, & Guard Login', () => {
    it('menjalankan siklus penuh register -> tolak login EMAIL_NOT_VERIFIED -> 5x OTP salah terblokir -> resend cooldown 60s -> verifikasi OTP terbitkan cookie', async () => {
      // 1. Register tidak langsung mengeluarkan cookie login dan mengirim OTP 6 digit
      const regRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RegisterInput!) {
              register(input: $input) {
                requiresVerification
                email
                cooldownSeconds
                expiresInSeconds
                message
                user { userUuid email role }
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Citra Baru',
              email: 'Citra@Example.com',
              whatsapp: '081234567899',
              password: 'PasswordKuat123',
              acceptedTerms: true,
            },
          },
        });

      expect(regRes.status).toBe(200);
      expect(regRes.headers['cache-control']).toBe('no-store');
      expect(getSetCookies(regRes)).toHaveLength(0);
      expect(regRes.body.data.register).toMatchObject({
        requiresVerification: true,
        email: 'citra@example.com',
        cooldownSeconds: 60,
        expiresInSeconds: 600,
      });
      expect(h.sentOtps).toHaveLength(1);
      const firstOtp = h.sentOtps[0]!.otp;
      expect(firstOtp).toMatch(/^\d{6}$/);

      // 2. Login sebelum verifikasi ditolak 403 EMAIL_NOT_VERIFIED
      const unverifiedLogin = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: LoginInput!) { login(input: $input) { user { email } } }`,
          variables: { input: { email: 'citra@example.com', password: 'PasswordKuat123' } },
        });
      expect(unverifiedLogin.status).toBe(200);
      expect(unverifiedLogin.body.errors[0].extensions).toMatchObject({
        code: 'EMAIL_NOT_VERIFIED',
        httpStatus: 403,
      });

      // 3. 5x percobaan OTP salah menginkremen attempts dan menghanguskan OTP di percobaan ke-5
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const wrongOtpRes = await request(app)
          .post('/graphql')
          .send({
            query: `
              mutation($input: VerifyRegistrationOtpInput!) {
                verifyRegistrationOtp(input: $input) { user { email } }
              }
            `,
            variables: { input: { email: 'citra@example.com', otp: '000000' } },
          });
        expect(wrongOtpRes.body.errors[0].extensions.httpStatus).toBe(400);
        if (attempt < 5) {
          expect(wrongOtpRes.body.errors[0].extensions.code).toBe('OTP_INVALID');
        } else {
          expect(wrongOtpRes.body.errors[0].extensions.code).toBe('OTP_MAX_ATTEMPTS');
        }
      }
      expect(h.getOtps()[0]?.consumed_at).not.toBeNull();
      expect(h.getOtps()[0]?.attempts).toBe(5);

      // OTP pertama tidak bisa dipakai lagi setelah terblokir
      const blockedFirstOtpRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: VerifyRegistrationOtpInput!) {
              verifyRegistrationOtp(input: $input) { user { email } }
            }
          `,
          variables: { input: { email: 'citra@example.com', otp: firstOtp } },
        });
      expect(blockedFirstOtpRes.body.errors[0].extensions.httpStatus).toBe(400);

      // 4. Resend OTP sebelum 60 detik ditolak 429 cooldown
      const tooSoonResend = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResendRegistrationOtpInput!) {
              resendRegistrationOtp(input: $input) { message cooldownSeconds }
            }
          `,
          variables: { input: { email: 'citra@example.com' } },
        });
      expect(tooSoonResend.body.errors[0].extensions.httpStatus).toBe(429);

      // Maju waktu 61 detik -> resend berhasil mengirim OTP baru
      h.advanceSeconds(61);
      const okResend = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResendRegistrationOtpInput!) {
              resendRegistrationOtp(input: $input) { message cooldownSeconds expiresInSeconds }
            }
          `,
          variables: { input: { email: 'citra@example.com' } },
        });
      expect(okResend.status).toBe(200);
      expect(okResend.headers['cache-control']).toBe('no-store');
      expect(h.sentOtps).toHaveLength(2);
      const secondOtp = h.sentOtps[1]!.otp;

      // 5. Verifikasi OTP benar -> set email_verified_at & terbitkan session cookie httpOnly
      const verifyOk = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: VerifyRegistrationOtpInput!) {
              verifyRegistrationOtp(input: $input) {
                message
                user { userUuid fullName email role }
              }
            }
          `,
          variables: { input: { email: 'citra@example.com', otp: secondOtp } },
        });

      expect(verifyOk.status).toBe(200);
      expect(verifyOk.headers['cache-control']).toBe('no-store');
      expect(verifyOk.body.data.verifyRegistrationOtp.user.email).toBe('citra@example.com');

      const cookies = getSetCookies(verifyOk);
      const token = extractCookieToken(cookies, env.cookieName);
      expect(token).toBeTruthy();
      expect(cookies[0]).toMatch(/HttpOnly/i);

      const citra = h.getUsers().find((u) => u.email === 'citra@example.com');
      expect(citra?.email_verified_at).not.toBeNull();

      // Setelah terverifikasi, me terautentikasi & login berhasil
      const meRes = await request(app)
        .post('/graphql')
        .set('Cookie', `${env.cookieName}=${token}`)
        .send({ query: `{ me { email } }` });
      expect(meRes.body.data.me.email).toBe('citra@example.com');
    });
  });

  describe('4. Lupa Sandi, Reset Sandi (Single-Use), & Rate Limiter AST GraphQL', () => {
    it('requestPasswordReset anti user-enumeration dan resetPassword menghanguskan token setelah sekali pakai', async () => {
      const reqKnown = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RequestPasswordResetInput!) {
              requestPasswordReset(input: $input) { message }
            }
          `,
          variables: { input: { email: 'budi@yngapparel.web.id' } },
        });
      const reqUnknown = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RequestPasswordResetInput!) {
              requestPasswordReset(input: $input) { message }
            }
          `,
          variables: { input: { email: 'tidak-terdaftar@example.com' } },
        });

      expect(reqKnown.status).toBe(200);
      expect(reqKnown.headers['cache-control']).toBe('no-store');
      expect(reqUnknown.status).toBe(200);
      expect(reqKnown.body.data.requestPasswordReset.message).toBe(
        reqUnknown.body.data.requestPasswordReset.message
      );
      expect(h.sentResets).toHaveLength(1);
      const rawToken = h.sentResets[0]!.resetToken;

      // Token salah / kadaluwarsa ditolak 400
      const invalidReset = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResetPasswordInput!) {
              resetPassword(input: $input) { message }
            }
          `,
          variables: { input: { token: 'z'.repeat(64), newPassword: 'PasswordBaru#2026' } },
        });
      expect(invalidReset.body.errors[0].extensions.httpStatus).toBe(400);

      // Token valid memperbarui sandi dan mencabut sesi lama (token_version + 1)
      const validReset = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResetPasswordInput!) {
              resetPassword(input: $input) { message }
            }
          `,
          variables: { input: { token: rawToken, newPassword: 'PasswordBaru#2026' } },
        });
      expect(validReset.status).toBe(200);
      expect(validReset.headers['cache-control']).toBe('no-store');
      expect(validReset.body.data.resetPassword.message).toContain(
        'Kata sandi berhasil diperbarui'
      );

      // Token yang sama tidak bisa dipakai dua kali (single-use)
      const reuseReset = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResetPasswordInput!) {
              resetPassword(input: $input) { message }
            }
          `,
          variables: { input: { token: rawToken, newPassword: 'PasswordKetiga#2026' } },
        });
      expect(reuseReset.body.errors[0].extensions.httpStatus).toBe(400);

      // Login dengan sandi baru berhasil, sandi lama gagal
      const oldLogin = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: LoginInput!) { login(input: $input) { user { email } } }`,
          variables: { input: { email: 'budi@yngapparel.web.id', password: 'Rahasia123!' } },
        });
      expect(oldLogin.body.errors[0].extensions.httpStatus).toBe(401);

      const newLogin = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: LoginInput!) { login(input: $input) { user { email } } }`,
          variables: { input: { email: 'budi@yngapparel.web.id', password: 'PasswordBaru#2026' } },
        });
      expect(newLogin.status).toBe(200);
      expect(newLogin.body.data.login.user.email).toBe('budi@yngapparel.web.id');

      // Token yang melewati masa berlaku 15 menit (901 detik) juga ditolak 400
      h.advanceSeconds(90);
      const reqExpired = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RequestPasswordResetInput!) {
              requestPasswordReset(input: $input) { message }
            }
          `,
          variables: { input: { email: 'budi@yngapparel.web.id' } },
        });
      expect(reqExpired.status).toBe(200);
      expect(h.sentResets).toHaveLength(2);
      const expiredToken = h.sentResets[1]!.resetToken;

      h.advanceSeconds(901);
      const expiredReset = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: ResetPasswordInput!) {
              resetPassword(input: $input) { message }
            }
          `,
          variables: { input: { token: expiredToken, newPassword: 'PasswordKeempat#2026' } },
        });
      expect(expiredReset.body.errors[0].extensions.httpStatus).toBe(400);
    });

    it('rate limiter AST GraphQL melindungi requestPasswordReset dan verifyRegistrationOtp (termasuk spoofing operationName)', async () => {
      // Gunakan app terisolasi dengan rate limit max=2 agar independen dari hit sebelumnya
      const isolatedApp = createApp({
        enableGeneralLimiter: false,
        authService: h.authService,
        otpLimiter: rateLimit({
          windowMs: 60_000,
          max: 2,
          handler: (_req, res) =>
            res.status(429).json({
              errors: [
                {
                  message: 'Limit OTP tercapai.',
                  extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
                },
              ],
              data: null,
            }),
        }),
        passwordResetLimiter: rateLimit({
          windowMs: 60_000,
          max: 2,
          handler: (_req, res) =>
            res.status(429).json({
              errors: [
                {
                  message: 'Limit reset tercapai.',
                  extensions: { code: 'TOO_MANY_REQUESTS', httpStatus: 429 },
                },
              ],
              data: null,
            }),
        }),
      });
      await isolatedApp.ensureGraphQLStarted();

      try {
        // 2x requestPasswordReset lolos, ke-3 meski operationName disamarkan -> 429
        for (let i = 0; i < 2; i += 1) {
          const r = await request(isolatedApp).post('/graphql').send({
            operationName: 'InnocentName',
            query: `mutation InnocentName { requestPasswordReset(input: { email: "x@example.com" }) { message } }`,
          });
          expect(r.status).toBe(200);
        }

        const limitedReset = await request(isolatedApp).post('/graphql').send({
          operationName: 'CatalogQuery',
          query: `mutation CatalogQuery { requestPasswordReset(input: { email: "y@example.com" }) { message } }`,
        });
        expect(limitedReset.status).toBe(429);

        // 2x verifyRegistrationOtp lolos (ditolak 400 oleh resolver), ke-3 -> 429
        for (let i = 0; i < 2; i += 1) {
          const r = await request(isolatedApp).post('/graphql').send({
            query: `mutation { verifyRegistrationOtp(input: { email: "x@example.com", otp: "123456" }) { user { email } } }`,
          });
          expect(r.status).toBe(200);
        }

        const limitedOtp = await request(isolatedApp).post('/graphql').send({
          operationName: 'SafeOp',
          query: `mutation SafeOp { verifyRegistrationOtp(input: { email: "x@example.com", otp: "123456" }) { user { email } } }`,
        });
        expect(limitedOtp.status).toBe(429);

        // Penggabungan dua mutasi sensitif dalam satu request diblokir 400 oleh AST limiter
        const combined = await request(isolatedApp)
          .post('/graphql')
          .send({
            query: `
              mutation {
                a: requestPasswordReset(input: { email: "a@example.com" }) { message }
                b: verifyRegistrationOtp(input: { email: "a@example.com", otp: "123456" }) { user { email } }
              }
            `,
          });
        expect(combined.status).toBe(400);
      } finally {
        await isolatedApp.stopGraphQL();
      }
    });
  });
});
