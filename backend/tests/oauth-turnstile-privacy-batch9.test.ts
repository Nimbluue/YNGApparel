import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRODUCTION_STATUS,
  REFUND_STATUS,
  USER_ROLE,
  type CreateUserAddressDto,
  type ProductionStatus,
  type RefundStatus,
  type UpdateProfileRequestDto,
  type UpdateUserAddressDto,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccountRepository, UserAddressRow } from '../src/models/accountModel.js';
import type {
  AuthTokenRepository,
  EmailVerificationOtpRow,
  PasswordResetTokenRow,
} from '../src/models/authTokenModel.js';
import type {
  CreateCustomerUserInput,
  CreateGoogleCustomerUserInput,
  UpdateUnverifiedCustomerInput,
  UserRepository,
} from '../src/models/userModel.js';
import type { AuthEmailSender } from '../src/services/emailService.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'batch9_test_secret_minimal_32_characters_long';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { BCRYPT_SALT_ROUNDS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { createGraphQLTestApp } = await import('../src/graphql/index.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { AppError } = await import('../src/middleware/errorHandler.js');
const { createAccountService } = await import('../src/services/accountService.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createGoogleAuthService } = await import('../src/services/googleAuthService.js');
const { createTurnstileService } = await import('../src/services/turnstileService.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_016_PATH = path.resolve(
  __dirname,
  '../db/migrations/016_google_oauth_privacy_and_deactivation.sql'
);

interface StoredUser extends AuthDbUserWithPasswordRow {
  deactivated_at: string | null;
}

interface StoredOrder {
  id: number;
  user_id: number;
  order_code: string;
  production_status: ProductionStatus;
  refund_status: RefundStatus;
}

function getSetCookies(res: { headers: Record<string, unknown> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
}

function extractCookiePair(setCookies: string[], cookieName: string): string {
  const match = setCookies.find((item) => item.startsWith(`${cookieName}=`));
  if (!match) return '';
  return match.split(';')[0] ?? '';
}

function createHarness(options?: {
  googleClientId?: string;
  turnstileSiteKey?: string;
  turnstileSecretKey?: string;
}) {
  let userIdSeq = 10;
  let clockMs = Date.parse('2026-12-12T03:00:00.000Z');
  const usersById = new Map<number, StoredUser>();
  const addressesByUuid = new Map<string, UserAddressRow>();
  const otps: EmailVerificationOtpRow[] = [];
  const resetTokens: PasswordResetTokenRow[] = [];
  const pushSubscriptions = new Map<number, string[]>();
  const orders: StoredOrder[] = [];
  const siteverifyCalls: Array<{ secret: string; response: string; remoteip: string | null }> = [];

  const passwordHash = bcrypt.hashSync('PasswordAman#123', BCRYPT_SALT_ROUNDS);

  const superadminUser: StoredUser = {
    id: 1,
    user_uuid: '11111111-1111-4111-8111-111111111111',
    role: USER_ROLE.SUPERADMIN,
    full_name: 'Owner YNG',
    email: 'owner@yngapparel.web.id',
    whatsapp: null,
    password_hash: passwordHash,
    is_active: true,
    token_version: 0,
    email_verified_at: '2026-01-01T00:00:00.000Z',
    google_sub: null,
    google_linked_at: null,
    has_local_password: true,
    terms_accepted_at: '2026-01-01T00:00:00.000Z',
    privacy_accepted_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    deactivated_at: null,
  };

  const regularUser: StoredUser = {
    id: 2,
    user_uuid: '22222222-2222-4222-8222-222222222222',
    role: USER_ROLE.USER,
    full_name: 'Andi Regular',
    email: 'andi@example.com',
    whatsapp: '6281211111111',
    password_hash: passwordHash,
    is_active: true,
    token_version: 0,
    email_verified_at: '2026-01-01T00:00:00.000Z',
    google_sub: null,
    google_linked_at: null,
    has_local_password: true,
    terms_accepted_at: '2026-01-01T00:00:00.000Z',
    privacy_accepted_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    deactivated_at: null,
  };

  const deactivatedUser: StoredUser = {
    id: 3,
    user_uuid: '33333333-3333-4333-8333-333333333333',
    role: USER_ROLE.USER,
    full_name: 'Budi Nonaktif',
    email: 'nonaktif@example.com',
    whatsapp: '6281222222222',
    password_hash: passwordHash,
    is_active: false,
    token_version: 2,
    email_verified_at: '2026-01-01T00:00:00.000Z',
    google_sub: 'google-sub-nonaktif',
    google_linked_at: '2026-01-01T00:00:00.000Z',
    has_local_password: false,
    terms_accepted_at: '2026-01-01T00:00:00.000Z',
    privacy_accepted_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    deactivated_at: '2026-02-01T00:00:00.000Z',
  };

  const userWithActiveOrder: StoredUser = {
    id: 4,
    user_uuid: '44444444-4444-4444-8444-444444444444',
    role: USER_ROLE.USER,
    full_name: 'Sari Order Aktif',
    email: 'sari@example.com',
    whatsapp: '6281233333333',
    password_hash: passwordHash,
    is_active: true,
    token_version: 0,
    email_verified_at: '2026-01-01T00:00:00.000Z',
    google_sub: null,
    google_linked_at: null,
    has_local_password: true,
    terms_accepted_at: '2026-01-01T00:00:00.000Z',
    privacy_accepted_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    deactivated_at: null,
  };

  for (const seed of [superadminUser, regularUser, deactivatedUser, userWithActiveOrder]) {
    usersById.set(seed.id, { ...seed });
  }

  pushSubscriptions.set(regularUser.id, ['https://push.example.test/sub-regular']);
  orders.push(
    {
      id: 1,
      user_id: regularUser.id,
      order_code: 'YNG-DONE01',
      production_status: PRODUCTION_STATUS.COMPLETED,
      refund_status: REFUND_STATUS.NOT_REQUIRED,
    },
    {
      id: 2,
      user_id: userWithActiveOrder.id,
      order_code: 'YNG-ACTV01',
      production_status: PRODUCTION_STATUS.PRINT_QUEUE,
      refund_status: REFUND_STATUS.NOT_REQUIRED,
    }
  );

  const toPublicRow = (u: StoredUser): AuthDbUserRow => ({
    id: u.id,
    user_uuid: u.user_uuid,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    whatsapp: u.whatsapp,
    is_active: u.is_active,
    token_version: u.token_version,
    email_verified_at: u.email_verified_at,
    google_sub: u.google_sub,
    google_linked_at: u.google_linked_at,
    has_local_password: u.has_local_password,
    terms_accepted_at: u.terms_accepted_at,
    privacy_accepted_at: u.privacy_accepted_at,
  });

  const userRepo: UserRepository = {
    async findByEmail(emailLower) {
      for (const u of usersById.values()) {
        if (u.email.toLowerCase() === emailLower.toLowerCase()) return { ...u };
      }
      return null;
    },
    async findByGoogleSub(googleSub) {
      for (const u of usersById.values()) {
        if (u.google_sub === googleSub) return { ...u };
      }
      return null;
    },
    async findById(id) {
      const u = usersById.get(id);
      return u ? { ...u } : null;
    },
    async findByUuid(userUuid) {
      for (const u of usersById.values()) {
        if (u.user_uuid === userUuid) return toPublicRow(u);
      }
      return null;
    },
    async createCustomer(input: CreateCustomerUserInput) {
      const nowIso = new Date(clockMs).toISOString();
      const created: StoredUser = {
        id: userIdSeq++,
        user_uuid: crypto.randomUUID(),
        role: USER_ROLE.USER,
        full_name: input.fullName,
        email: input.email.toLowerCase(),
        whatsapp: input.whatsapp,
        password_hash: input.passwordHash,
        is_active: true,
        token_version: 0,
        email_verified_at: null,
        google_sub: null,
        google_linked_at: null,
        has_local_password: true,
        terms_accepted_at: nowIso,
        privacy_accepted_at: nowIso,
        last_login_at: null,
        deactivated_at: null,
      };
      usersById.set(created.id, created);
      return toPublicRow(created);
    },
    async createGoogleCustomer(input: CreateGoogleCustomerUserInput) {
      const nowIso = new Date(clockMs).toISOString();
      const created: StoredUser = {
        id: userIdSeq++,
        user_uuid: crypto.randomUUID(),
        role: USER_ROLE.USER,
        full_name: input.fullName,
        email: input.email.toLowerCase(),
        whatsapp: null,
        password_hash: input.passwordHash,
        is_active: true,
        token_version: 0,
        email_verified_at: nowIso,
        google_sub: input.googleSub,
        google_linked_at: nowIso,
        has_local_password: false,
        terms_accepted_at: nowIso,
        privacy_accepted_at: nowIso,
        last_login_at: nowIso,
        deactivated_at: null,
      };
      usersById.set(created.id, created);
      return toPublicRow(created);
    },
    async linkGoogleAccount(id, googleSub) {
      const user = usersById.get(id);
      if (!user || !user.is_active) return null;
      const nowIso = new Date(clockMs).toISOString();
      user.google_sub = googleSub;
      user.google_linked_at = user.google_linked_at ?? nowIso;
      user.email_verified_at = user.email_verified_at ?? nowIso;
      user.terms_accepted_at = user.terms_accepted_at ?? nowIso;
      user.privacy_accepted_at = user.privacy_accepted_at ?? nowIso;
      user.last_login_at = nowIso;
      return toPublicRow(user);
    },
    async updateUnverifiedCustomer(id: number, input: UpdateUnverifiedCustomerInput) {
      const user = usersById.get(id);
      if (!user || !user.is_active || user.email_verified_at !== null) return null;
      const nowIso = new Date(clockMs).toISOString();
      user.full_name = input.fullName;
      user.whatsapp = input.whatsapp;
      user.password_hash = input.passwordHash;
      user.has_local_password = true;
      user.terms_accepted_at = nowIso;
      user.privacy_accepted_at = nowIso;
      return toPublicRow(user);
    },
    async markEmailVerified(id) {
      const user = usersById.get(id);
      if (!user || !user.is_active) return null;
      const nowIso = new Date(clockMs).toISOString();
      user.email_verified_at = user.email_verified_at ?? nowIso;
      user.last_login_at = nowIso;
      return toPublicRow(user);
    },
    async updateLastLoginAt(id) {
      const user = usersById.get(id);
      if (user) user.last_login_at = new Date(clockMs).toISOString();
    },
    async updatePasswordAndBumpTokenVersion(id, newPasswordHash) {
      const user = usersById.get(id);
      if (!user || !user.is_active) return null;
      user.password_hash = newPasswordHash;
      user.has_local_password = true;
      user.token_version += 1;
      return toPublicRow(user);
    },
  };

  let otpIdSeq = 1;
  let resetIdSeq = 1;
  const authTokenRepo: AuthTokenRepository = {
    async getLatestOtpByEmail(emailLower) {
      return otps.find((o) => o.email.toLowerCase() === emailLower.toLowerCase()) ?? null;
    },
    async countRecentOtpsByEmail() {
      return 0;
    },
    async createOtp(input) {
      const row: EmailVerificationOtpRow = {
        id: otpIdSeq++,
        user_id: input.userId,
        email: input.email,
        otp_hash: input.otpHash,
        attempts: 0,
        max_attempts: input.maxAttempts,
        expires_at: input.expiresAt.toISOString(),
        consumed_at: null,
        created_at: new Date(clockMs).toISOString(),
      };
      otps.unshift(row);
      return row;
    },
    async findActiveOtpByEmail(emailLower) {
      return (
        otps.find(
          (o) => o.email.toLowerCase() === emailLower.toLowerCase() && o.consumed_at === null
        ) ?? null
      );
    },
    async incrementOtpAttempts(otpId) {
      const row = otps.find((o) => o.id === otpId);
      if (!row) return null;
      row.attempts += 1;
      return row;
    },
    async consumeOtpAndVerifyUserAtomic(otpId, userId) {
      const row = otps.find((o) => o.id === otpId && o.user_id === userId);
      if (!row || row.consumed_at !== null) return null;
      row.consumed_at = new Date(clockMs).toISOString();
      return userRepo.markEmailVerified(userId);
    },
    async getLatestPasswordResetByUser(userId) {
      return resetTokens.find((t) => t.user_id === userId) ?? null;
    },
    async countRecentPasswordResetsByUser() {
      return 0;
    },
    async createPasswordResetToken(input) {
      const row: PasswordResetTokenRow = {
        id: resetIdSeq++,
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt.toISOString(),
        used_at: null,
        created_at: new Date(clockMs).toISOString(),
      };
      resetTokens.unshift(row);
      return row;
    },
    async consumeResetTokenAndUpdatePasswordAtomic() {
      return null;
    },
  };

  let addrSeq = 1;
  const accountRepo: AccountRepository = {
    async findUserWithPasswordById(userId) {
      const u = usersById.get(userId);
      return u ? { ...u } : null;
    },
    async updateUserProfile(userId, patch: UpdateProfileRequestDto) {
      const u = usersById.get(userId);
      if (!u || !u.is_active) return null;
      if (patch.fullName !== undefined) u.full_name = patch.fullName;
      if (patch.whatsapp !== undefined) u.whatsapp = patch.whatsapp;
      return toPublicRow(u);
    },
    async countActiveOrdersByUser(userId) {
      return orders.filter(
        (o) =>
          o.user_id === userId &&
          ((o.production_status !== PRODUCTION_STATUS.COMPLETED &&
            o.production_status !== PRODUCTION_STATUS.CANCELLED) ||
            o.refund_status === REFUND_STATUS.PENDING_TRANSFER)
      ).length;
    },
    async deactivateCustomerAccount(userId) {
      const u = usersById.get(userId);
      if (!u || u.role !== USER_ROLE.USER || !u.is_active) return false;
      const activeCount = await this.countActiveOrdersByUser(userId);
      if (activeCount > 0) {
        throw new AppError('Masih ada pesanan aktif.', 409, null, 'ACTIVE_ORDERS_EXIST');
      }
      u.is_active = false;
      u.deactivated_at = new Date(clockMs).toISOString();
      u.token_version += 1;
      pushSubscriptions.delete(userId);
      for (const token of resetTokens) {
        if (token.user_id === userId && token.used_at === null) {
          token.used_at = new Date(clockMs).toISOString();
        }
      }
      for (const otp of otps) {
        if (otp.user_id === userId && otp.consumed_at === null) {
          otp.consumed_at = new Date(clockMs).toISOString();
        }
      }
      return true;
    },
    async listAddressesByUser(userId) {
      return Array.from(addressesByUuid.values()).filter((a) => a.user_id === userId);
    },
    async createAddressAtomic(userId, input: CreateUserAddressDto) {
      const row: UserAddressRow = {
        id: addrSeq++,
        address_uuid: crypto.randomUUID(),
        user_id: userId,
        label: input.label,
        recipient_name: input.recipientName,
        recipient_whatsapp: input.recipientWhatsapp,
        province_name: input.provinceName,
        city_name: input.cityName,
        district_name: input.districtName,
        postal_code: input.postalCode,
        full_address: input.fullAddress,
        is_default: true,
        created_at: new Date(clockMs).toISOString(),
        updated_at: new Date(clockMs).toISOString(),
      };
      addressesByUuid.set(row.address_uuid, row);
      return row;
    },
    async updateAddressAtomic(_userId: number, _uuid: string, _patch: UpdateUserAddressDto) {
      return null;
    },
    async deleteAddressAtomic() {
      return false;
    },
  };

  const emailService: AuthEmailSender = {
    async sendRegistrationOtpEmail() {
      return { delivered: true, provider: 'console', messageId: 'mock-otp-msg' };
    },
    async sendPasswordResetEmail() {
      return { delivered: true, provider: 'console', messageId: 'mock-reset-msg' };
    },
  };

  const googleAuthService = createGoogleAuthService({
    clientId: options?.googleClientId ?? 'test-google-client-id.apps.googleusercontent.com',
    verifyIdTokenImpl: async (idToken) => {
      if (idToken === 'valid-new-google-token') {
        return {
          iss: 'https://accounts.google.com',
          aud: 'test-google-client-id.apps.googleusercontent.com',
          sub: 'google-sub-new-user-01',
          email: 'NewGoogleUser@Gmail.com',
          email_verified: true,
          name: 'Dina Google',
          iat: 1700000000,
          exp: 1900000000,
        };
      }
      if (idToken === 'valid-existing-email-token') {
        return {
          iss: 'https://accounts.google.com',
          aud: 'test-google-client-id.apps.googleusercontent.com',
          sub: 'google-sub-andi-linked',
          email: 'andi@example.com',
          email_verified: true,
          name: 'Andi Regular',
          iat: 1700000000,
          exp: 1900000000,
        };
      }
      if (idToken === 'valid-deactivated-token') {
        return {
          iss: 'https://accounts.google.com',
          aud: 'test-google-client-id.apps.googleusercontent.com',
          sub: 'google-sub-nonaktif',
          email: 'nonaktif@example.com',
          email_verified: true,
          name: 'Budi Nonaktif',
          iat: 1700000000,
          exp: 1900000000,
        };
      }
      if (idToken === 'unverified-email-google-token') {
        return {
          iss: 'https://accounts.google.com',
          aud: 'test-google-client-id.apps.googleusercontent.com',
          sub: 'google-sub-unverified',
          email: 'unverified@gmail.com',
          email_verified: false,
          name: 'Unverified User',
          iat: 1700000000,
          exp: 1900000000,
        };
      }
      throw new Error('Invalid Google ID Token');
    },
  });

  const turnstileService = createTurnstileService({
    siteKey: options?.turnstileSiteKey ?? '',
    secretKey: options?.turnstileSecretKey ?? '',
    fetchImpl: async (_url, init) => {
      const form = new URLSearchParams(String(init?.body ?? ''));
      const token = form.get('response') ?? '';
      siteverifyCalls.push({
        secret: form.get('secret') ?? '',
        response: token,
        remoteip: form.get('remoteip'),
      });
      if (token === 'valid-turnstile-token') {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    },
  });

  const authService = createAuthService({
    userRepo,
    authTokenRepo,
    emailService,
    googleAuthService,
    now: () => new Date(clockMs),
    otpSecret: 'batch9-otp-secret',
  });

  const accountService = createAccountService({ accountRepo });

  const findUserByUuid = async (uuid: string) => userRepo.findByUuid(uuid);

  return {
    usersById,
    orders,
    pushSubscriptions,
    resetTokens,
    siteverifyCalls,
    superadminUser,
    regularUser,
    userWithActiveOrder,
    authService,
    accountService,
    googleAuthService,
    turnstileService,
    findUserByUuid,
    advanceTime: (ms: number) => {
      clockMs += ms;
    },
  };
}

describe('Batch 9 — Google OAuth, Cloudflare Turnstile, Legal Consent, & Self-Service Account Deactivation', () => {
  describe('0. Audit Migrasi 016', () => {
    it('migrasi 016 memakai LF (tanpa CRLF), idempoten, dan memperbarui chk_users_user_wa', () => {
      const raw = fs.readFileSync(MIGRATION_016_PATH, 'utf8');
      expect(raw.includes('\r')).toBe(false);
      expect(raw).toContain('ADD COLUMN IF NOT EXISTS google_sub');
      expect(raw).toContain('ADD COLUMN IF NOT EXISTS google_linked_at');
      expect(raw).toContain('ADD COLUMN IF NOT EXISTS has_local_password');
      expect(raw).toContain('ADD COLUMN IF NOT EXISTS terms_accepted_at');
      expect(raw).toContain('ADD COLUMN IF NOT EXISTS privacy_accepted_at');
      expect(raw).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_google_sub');
      expect(raw).toContain(
        "CHECK (role IN ('ADMIN', 'SUPERADMIN') OR google_sub IS NOT NULL OR whatsapp IS NOT NULL)"
      );
    });
  });

  describe('1. publicAuthConfig, Google OAuth, Privacy Consent & Deaktivasi Akun', () => {
    let app: Awaited<ReturnType<typeof createGraphQLTestApp>>['app'];
    let stopApp: () => Promise<void>;
    let h: ReturnType<typeof createHarness>;

    beforeAll(async () => {
      h = createHarness({
        googleClientId: 'batch9-client.apps.googleusercontent.com',
        turnstileSiteKey: '1x00000000000000000000AA',
        turnstileSecretKey: '',
      });
      const mounted = await createGraphQLTestApp({
        authService: h.authService,
        accountService: h.accountService,
        googleAuthService: h.googleAuthService,
        turnstileService: h.turnstileService,
        findUserByUuid: h.findUserByUuid,
        loginLimiter: (_req, _res, next) => next(),
        registerLimiter: (_req, _res, next) => next(),
        passwordLimiter: (_req, _res, next) => next(),
        otpLimiter: (_req, _res, next) => next(),
        passwordResetLimiter: (_req, _res, next) => next(),
      });
      app = mounted.app;
      stopApp = mounted.stop;
    });

    afterAll(async () => {
      await stopApp();
    });

    it('publicAuthConfig mengembalikan konfigurasi publik tanpa secret & Cache-Control: no-store', async () => {
      const res = await request(app)
        .post('/graphql')
        .send({
          query: `
            query PublicAuthConfig {
              publicAuthConfig {
                googleEnabled
                googleClientId
                turnstileEnabled
                turnstileSiteKey
              }
            }
          `,
        });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data.publicAuthConfig).toEqual({
        googleEnabled: true,
        googleClientId: 'batch9-client.apps.googleusercontent.com',
        turnstileEnabled: false,
        turnstileSiteKey: null,
      });
      expect(JSON.stringify(res.body)).not.toContain('turnstileSecretKey');
    });

    it('register menolak acceptedTerms false/kosong (400 TERMS_NOT_ACCEPTED) dan menyimpan persetujuan bila true', async () => {
      const rejectedRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Register($input: RegisterInput!) {
              register(input: $input) {
                requiresVerification
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Tanpa Setuju',
              email: 'tanpa-setuju@example.com',
              whatsapp: '081234567890',
              password: 'PasswordKuat#123',
              acceptedTerms: false,
            },
          },
        });
      expect(rejectedRes.body.errors[0].extensions).toMatchObject({
        code: 'TERMS_NOT_ACCEPTED',
        httpStatus: 400,
      });

      const okRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation Register($input: RegisterInput!) {
              register(input: $input) {
                requiresVerification
                user {
                  email
                  hasLocalPassword
                  googleLinked
                }
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Setuju Privasi',
              email: 'setuju@example.com',
              whatsapp: '081234567890',
              password: 'PasswordKuat#123',
              acceptedTerms: true,
            },
          },
        });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.register.requiresVerification).toBe(true);
      expect(okRes.body.data.register.user).toMatchObject({
        email: 'setuju@example.com',
        hasLocalPassword: true,
        googleLinked: false,
      });

      const createdRow = Array.from(h.usersById.values()).find(
        (u) => u.email === 'setuju@example.com'
      );
      expect(createdRow?.terms_accepted_at).toBeTruthy();
      expect(createdRow?.privacy_accepted_at).toBeTruthy();
    });

    it('loginWithGoogle menolak token tidak sah/unverified (401), membuat akun Google baru (whatsapp=null), menautkan akun email eksisting, dan menolak akun nonaktif (403)', async () => {
      // 1. Token tidak sah -> 401
      const badTokenRes = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: GoogleLoginInput!) { loginWithGoogle(input: $input) { user { email } } }`,
          variables: { input: { idToken: 'invalid-google-token-xyz' } },
        });
      expect(badTokenRes.body.errors[0].extensions).toMatchObject({
        code: 'GOOGLE_TOKEN_INVALID',
        httpStatus: 401,
      });

      // 2. Email Google belum terverifikasi -> 401
      const unverifiedRes = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: GoogleLoginInput!) { loginWithGoogle(input: $input) { user { email } } }`,
          variables: { input: { idToken: 'unverified-email-google-token' } },
        });
      expect(unverifiedRes.body.errors[0].extensions).toMatchObject({
        code: 'GOOGLE_TOKEN_INVALID',
        httpStatus: 401,
      });

      // 3. Akun Google baru -> whatsapp NULL, email_verified_at terisi, hasLocalPassword=false, cookie diterbitkan
      const newGoogleRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: GoogleLoginInput!) {
              loginWithGoogle(input: $input) {
                message
                user {
                  userUuid
                  fullName
                  email
                  whatsapp
                  role
                  hasLocalPassword
                  googleLinked
                }
              }
            }
          `,
          variables: { input: { idToken: 'valid-new-google-token', acceptedTerms: true } },
        });
      expect(newGoogleRes.status).toBe(200);
      expect(newGoogleRes.headers['cache-control']).toBe('no-store');
      const googleCookie = extractCookiePair(getSetCookies(newGoogleRes), env.cookieName);
      expect(googleCookie).toContain(`${env.cookieName}=`);
      expect(newGoogleRes.body.data.loginWithGoogle.user).toMatchObject({
        fullName: 'Dina Google',
        email: 'newgoogleuser@gmail.com',
        whatsapp: null,
        role: 'USER',
        hasLocalPassword: false,
        googleLinked: true,
      });

      const createdGoogleRow = Array.from(h.usersById.values()).find(
        (u) => u.email === 'newgoogleuser@gmail.com'
      );
      expect(createdGoogleRow?.email_verified_at).toBeTruthy();
      expect(createdGoogleRow?.google_sub).toBe('google-sub-new-user-01');
      expect(createdGoogleRow?.has_local_password).toBe(false);
      expect(createdGoogleRow?.terms_accepted_at).toBeTruthy();
      expect(createdGoogleRow?.privacy_accepted_at).toBeTruthy();

      // 4. Tautkan akun email eksisting (Andi Regular)
      const linkedRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: GoogleLoginInput!) {
              loginWithGoogle(input: $input) {
                user { email hasLocalPassword googleLinked }
              }
            }
          `,
          variables: { input: { idToken: 'valid-existing-email-token' } },
        });
      expect(linkedRes.status).toBe(200);
      expect(linkedRes.body.data.loginWithGoogle.user).toMatchObject({
        email: 'andi@example.com',
        hasLocalPassword: true,
        googleLinked: true,
      });

      // 5. Akun nonaktif ditolak 403 ACCOUNT_DEACTIVATED
      const deactivatedRes = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: GoogleLoginInput!) { loginWithGoogle(input: $input) { user { email } } }`,
          variables: { input: { idToken: 'valid-deactivated-token' } },
        });
      expect(deactivatedRes.body.errors[0].extensions).toMatchObject({
        code: 'ACCOUNT_DEACTIVATED',
        httpStatus: 403,
      });
    });

    it('deactivateMyAccount menegakkan proteksi SUPERADMIN, active orders, verifikasi identitas, & menjaga orders utuh', async () => {
      const superadminCookie = `${env.cookieName}=${signAuthToken({
        userUuid: h.superadminUser.user_uuid,
        role: USER_ROLE.SUPERADMIN,
        tokenVersion: h.superadminUser.token_version,
      })}`;
      const activeOrderCookie = `${env.cookieName}=${signAuthToken({
        userUuid: h.userWithActiveOrder.user_uuid,
        role: USER_ROLE.USER,
        tokenVersion: h.userWithActiveOrder.token_version,
      })}`;
      const regularCookie = `${env.cookieName}=${signAuthToken({
        userUuid: h.regularUser.user_uuid,
        role: USER_ROLE.USER,
        tokenVersion: h.regularUser.token_version,
      })}`;

      // 1. SUPERADMIN ditolak 403 SUPERADMIN_CANNOT_SELF_DEACTIVATE
      const superRes = await request(app)
        .post('/graphql')
        .set('Cookie', superadminCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { currentPassword: 'PasswordAman#123' } },
        });
      expect(superRes.body.errors[0].extensions).toMatchObject({
        code: 'SUPERADMIN_CANNOT_SELF_DEACTIVATE',
        httpStatus: 403,
      });

      // 2. Pesanan aktif ditolak 409 ACTIVE_ORDERS_EXIST
      const activeOrderRes = await request(app)
        .post('/graphql')
        .set('Cookie', activeOrderCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { currentPassword: 'PasswordAman#123' } },
        });
      expect(activeOrderRes.body.errors[0].extensions).toMatchObject({
        code: 'ACTIVE_ORDERS_EXIST',
        httpStatus: 409,
      });

      // 3. Password salah ditolak 401 INVALID_PASSWORD
      const wrongPassRes = await request(app)
        .post('/graphql')
        .set('Cookie', regularCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { currentPassword: 'SalahPassword#999' } },
        });
      expect(wrongPassRes.body.errors[0].extensions).toMatchObject({
        code: 'INVALID_PASSWORD',
        httpStatus: 401,
      });

      // 4. Password benar berhasil menonaktifkan akun (order selesai tetap utuh, push subscription dihapus)
      const okDeactivateRes = await request(app)
        .post('/graphql')
        .set('Cookie', regularCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { currentPassword: 'PasswordAman#123' } },
        });
      expect(okDeactivateRes.status).toBe(200);
      expect(okDeactivateRes.headers['cache-control']).toBe('no-store');
      expect(okDeactivateRes.body.data.deactivateMyAccount).toBe(true);
      expect(getSetCookies(okDeactivateRes).some((c) => c.includes(`${env.cookieName}=;`))).toBe(
        true
      );

      const updatedRegular = h.usersById.get(h.regularUser.id);
      expect(updatedRegular?.is_active).toBe(false);
      expect(updatedRegular?.deactivated_at).toBeTruthy();
      expect(updatedRegular?.token_version).toBe(1);
      expect(h.pushSubscriptions.has(h.regularUser.id)).toBe(false);
      // Riwayat order selesai tetap utuh
      expect(h.orders.some((o) => o.user_id === h.regularUser.id)).toBe(true);

      // 5. Cookie lama langsung ditolak (me -> null / protected -> 401)
      const nextProtected = await request(app)
        .post('/graphql')
        .set('Cookie', regularCookie)
        .send({ query: `query { myAddresses { addressUuid } }` });
      expect(nextProtected.body.errors[0].extensions.httpStatus).toBe(401);

      // 6. Akun Google-only tanpa password lokal membutuhkan confirmationText NONAKTIFKAN/DEACTIVATE
      const googleLoginRes = await request(app)
        .post('/graphql')
        .send({
          query: `mutation($input: GoogleLoginInput!) { loginWithGoogle(input: $input) { user { userUuid } } }`,
          variables: { input: { idToken: 'valid-new-google-token', acceptedTerms: true } },
        });
      const googleUserCookie = extractCookiePair(getSetCookies(googleLoginRes), env.cookieName);

      const missingConfirmRes = await request(app)
        .post('/graphql')
        .set('Cookie', googleUserCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { confirmationText: 'SALAH' } },
        });
      expect(missingConfirmRes.body.errors[0].extensions).toMatchObject({
        code: 'DEACTIVATION_CONFIRMATION_REQUIRED',
        httpStatus: 400,
      });

      const okGoogleDeactivate = await request(app)
        .post('/graphql')
        .set('Cookie', googleUserCookie)
        .send({
          query: `mutation($input: DeactivateAccountInput!) { deactivateMyAccount(input: $input) }`,
          variables: { input: { confirmationText: 'NONAKTIFKAN' } },
        });
      expect(okGoogleDeactivate.status).toBe(200);
      expect(okGoogleDeactivate.body.data.deactivateMyAccount).toBe(true);
    });
  });

  describe('2. Cloudflare Turnstile Enforcement', () => {
    let app: Awaited<ReturnType<typeof createGraphQLTestApp>>['app'];
    let stopApp: () => Promise<void>;
    let h: ReturnType<typeof createHarness>;

    beforeAll(async () => {
      h = createHarness({
        googleClientId: 'batch9-client.apps.googleusercontent.com',
        turnstileSiteKey: '0x4AAAAAAATestSiteKey',
        turnstileSecretKey: '0x4AAAAAAASuperSecretTurnstileKey',
      });
      const mounted = await createGraphQLTestApp({
        authService: h.authService,
        accountService: h.accountService,
        googleAuthService: h.googleAuthService,
        turnstileService: h.turnstileService,
        findUserByUuid: h.findUserByUuid,
        loginLimiter: (_req, _res, next) => next(),
        registerLimiter: (_req, _res, next) => next(),
        passwordLimiter: (_req, _res, next) => next(),
        otpLimiter: (_req, _res, next) => next(),
        passwordResetLimiter: (_req, _res, next) => next(),
      });
      app = mounted.app;
      stopApp = mounted.stop;
    });

    afterAll(async () => {
      await stopApp();
    });

    it('publicAuthConfig menampilkan turnstileEnabled=true + siteKey tanpa pernah membocorkan secretKey', async () => {
      const res = await request(app)
        .post('/graphql')
        .send({
          query: `
            query {
              publicAuthConfig {
                googleEnabled
                googleClientId
                turnstileEnabled
                turnstileSiteKey
              }
            }
          `,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.publicAuthConfig).toEqual({
        googleEnabled: true,
        googleClientId: 'batch9-client.apps.googleusercontent.com',
        turnstileEnabled: true,
        turnstileSiteKey: '0x4AAAAAAATestSiteKey',
      });
      expect(JSON.stringify(res.body)).not.toContain('0x4AAAAAAASuperSecretTurnstileKey');
    });

    it('menolak register & requestPasswordReset tanpa token atau token gagal (400), meloloskan token valid, & tidak memblokir loginWithGoogle', async () => {
      // 1. Register tanpa token -> 400 TURNSTILE_REQUIRED
      const missingRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RegisterInput!) {
              register(input: $input) { requiresVerification }
            }
          `,
          variables: {
            input: {
              fullName: 'Bot User',
              email: 'bot@example.com',
              whatsapp: '081234567890',
              password: 'PasswordKuat#123',
              acceptedTerms: true,
            },
          },
        });
      expect(missingRes.body.errors[0].extensions).toMatchObject({
        code: 'TURNSTILE_REQUIRED',
        httpStatus: 400,
      });

      // 2. RequestPasswordReset dengan token gagal -> 400 TURNSTILE_FAILED
      const badTurnstileRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RequestPasswordResetInput!) {
              requestPasswordReset(input: $input) { message }
            }
          `,
          variables: {
            input: {
              email: 'andi@example.com',
              turnstileToken: 'expired-or-bot-token',
            },
          },
        });
      expect(badTurnstileRes.body.errors[0].extensions).toMatchObject({
        code: 'TURNSTILE_FAILED',
        httpStatus: 400,
      });

      // 3. Register dengan token valid -> 200 & memanggil siteverify
      const okRegisterRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RegisterInput!) {
              register(input: $input) {
                requiresVerification
                email
              }
            }
          `,
          variables: {
            input: {
              fullName: 'Manusia Asli',
              email: 'manusia@example.com',
              whatsapp: '081234567890',
              password: 'PasswordKuat#123',
              acceptedTerms: true,
              turnstileToken: 'valid-turnstile-token',
            },
          },
        });
      expect(okRegisterRes.status).toBe(200);
      expect(okRegisterRes.body.data.register).toMatchObject({
        requiresVerification: true,
        email: 'manusia@example.com',
      });
      expect(
        h.siteverifyCalls.some(
          (c) =>
            c.secret === '0x4AAAAAAASuperSecretTurnstileKey' &&
            c.response === 'valid-turnstile-token'
        )
      ).toBe(true);

      // 4. RequestPasswordReset dengan token valid -> 200
      const okResetRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: RequestPasswordResetInput!) {
              requestPasswordReset(input: $input) { message }
            }
          `,
          variables: {
            input: {
              email: 'andi@example.com',
              turnstileToken: 'valid-turnstile-token',
            },
          },
        });
      expect(okResetRes.status).toBe(200);
      expect(okResetRes.body.data.requestPasswordReset.message).toBeTruthy();

      // 5. loginWithGoogle tetap 1 klik tanpa Turnstile token
      const googleRes = await request(app)
        .post('/graphql')
        .send({
          query: `
            mutation($input: GoogleLoginInput!) {
              loginWithGoogle(input: $input) {
                user { email googleLinked }
              }
            }
          `,
          variables: {
            input: {
              idToken: 'valid-new-google-token',
              acceptedTerms: true,
            },
          },
        });
      expect(googleRes.status).toBe(200);
      expect(googleRes.body.data.loginWithGoogle.user).toMatchObject({
        email: 'newgoogleuser@gmail.com',
        googleLinked: true,
      });
    });
  });
});
