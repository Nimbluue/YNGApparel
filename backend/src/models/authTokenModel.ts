import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { query, withTransaction } from '../config/database.js';
import type { AuthDbUserRow } from '../types/auth.js';

export interface EmailVerificationOtpRow {
  id: number;
  user_id: number;
  email: string;
  otp_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date | string;
  consumed_at: Date | string | null;
  created_at: Date | string;
}

export interface PasswordResetTokenRow {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date | string;
  used_at: Date | string | null;
  created_at: Date | string;
}

export interface CreateEmailOtpInput {
  userId: number;
  email: string;
  otpHash: string;
  maxAttempts: number;
  expiresAt: Date;
}

export interface CreatePasswordResetTokenInput {
  userId: number;
  tokenHash: string;
  expiresAt: Date;
}

export interface AuthTokenRepository {
  getLatestOtpByEmail(emailLower: string): Promise<EmailVerificationOtpRow | null>;
  countRecentOtpsByEmail(emailLower: string, since: Date): Promise<number>;
  createOtp(input: CreateEmailOtpInput): Promise<EmailVerificationOtpRow>;
  findActiveOtpByEmail(emailLower: string): Promise<EmailVerificationOtpRow | null>;
  incrementOtpAttempts(otpId: number): Promise<EmailVerificationOtpRow | null>;
  consumeOtpAndVerifyUserAtomic(otpId: number, userId: number): Promise<AuthDbUserRow | null>;

  getLatestPasswordResetByUser(userId: number): Promise<PasswordResetTokenRow | null>;
  countRecentPasswordResetsByUser(userId: number, since: Date): Promise<number>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<PasswordResetTokenRow>;
  consumeResetTokenAndUpdatePasswordAtomic(input: {
    tokenHash: string;
    newPasswordHash: string;
  }): Promise<AuthDbUserRow | null>;
}

export interface AuthTokenModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
  withTransaction?: <T>(fn: (client: PoolClient) => Promise<T>) => Promise<T>;
}

const OTP_COLUMNS =
  'id, user_id, email, otp_hash, attempts, max_attempts, expires_at, consumed_at, created_at';
const RESET_TOKEN_COLUMNS = 'id, user_id, token_hash, expires_at, used_at, created_at';
const PUBLIC_AUTH_COLUMNS =
  'id, user_uuid, role, full_name, email, whatsapp, is_active, token_version, email_verified_at, google_sub, has_local_password';

/**
 * Repository OTP verifikasi registrasi dan token pemulihan kata sandi (`pg` raw query `$1, $2`).
 */
export function createAuthTokenModel(deps: AuthTokenModelDeps = {}): AuthTokenRepository {
  const dbQuery = deps.query ?? query;
  const runTransaction = deps.withTransaction ?? withTransaction;

  return {
    async getLatestOtpByEmail(emailLower) {
      const res = await dbQuery<EmailVerificationOtpRow>(
        `SELECT ${OTP_COLUMNS}
         FROM email_verification_otps
         WHERE LOWER(email) = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [emailLower]
      );
      return res.rows[0] ?? null;
    },

    async countRecentOtpsByEmail(emailLower, since) {
      const res = await dbQuery<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM email_verification_otps
         WHERE LOWER(email) = $1
           AND created_at >= $2`,
        [emailLower, since]
      );
      return Number(res.rows[0]?.total ?? 0);
    },

    async createOtp(input) {
      return runTransaction(async (client) => {
        await client.query(
          `UPDATE email_verification_otps
           SET consumed_at = NOW()
           WHERE user_id = $1
             AND consumed_at IS NULL`,
          [input.userId]
        );

        const res = await client.query<EmailVerificationOtpRow>(
          `INSERT INTO email_verification_otps (user_id, email, otp_hash, max_attempts, expires_at)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING ${OTP_COLUMNS}`,
          [input.userId, input.email, input.otpHash, input.maxAttempts, input.expiresAt]
        );
        return res.rows[0]!;
      });
    },

    async findActiveOtpByEmail(emailLower) {
      const res = await dbQuery<EmailVerificationOtpRow>(
        `SELECT ${OTP_COLUMNS}
         FROM email_verification_otps
         WHERE LOWER(email) = $1
           AND consumed_at IS NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [emailLower]
      );
      return res.rows[0] ?? null;
    },

    async incrementOtpAttempts(otpId) {
      const res = await dbQuery<EmailVerificationOtpRow>(
        `UPDATE email_verification_otps
         SET attempts = attempts + 1,
             consumed_at = CASE
               WHEN attempts + 1 >= max_attempts THEN NOW()
               ELSE consumed_at
             END
         WHERE id = $1
           AND consumed_at IS NULL
         RETURNING ${OTP_COLUMNS}`,
        [otpId]
      );
      return res.rows[0] ?? null;
    },

    async consumeOtpAndVerifyUserAtomic(otpId, userId) {
      return runTransaction(async (client) => {
        const otpRes = await client.query<EmailVerificationOtpRow>(
          `SELECT ${OTP_COLUMNS}
           FROM email_verification_otps
           WHERE id = $1
             AND user_id = $2
           FOR UPDATE`,
          [otpId, userId]
        );
        const otpRow = otpRes.rows[0];
        if (!otpRow || otpRow.consumed_at !== null) {
          return null;
        }

        const expiresMs = new Date(otpRow.expires_at).getTime();
        if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
          return null;
        }

        await client.query(
          `UPDATE email_verification_otps
           SET consumed_at = NOW()
           WHERE user_id = $1
             AND consumed_at IS NULL`,
          [userId]
        );

        const userRes = await client.query<AuthDbUserRow>(
          `UPDATE users
           SET email_verified_at = COALESCE(email_verified_at, NOW()),
               last_login_at = NOW()
           WHERE id = $1
             AND is_active = TRUE
           RETURNING ${PUBLIC_AUTH_COLUMNS}`,
          [userId]
        );
        return userRes.rows[0] ?? null;
      });
    },

    async getLatestPasswordResetByUser(userId) {
      const res = await dbQuery<PasswordResetTokenRow>(
        `SELECT ${RESET_TOKEN_COLUMNS}
         FROM password_reset_tokens
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [userId]
      );
      return res.rows[0] ?? null;
    },

    async countRecentPasswordResetsByUser(userId, since) {
      const res = await dbQuery<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM password_reset_tokens
         WHERE user_id = $1
           AND created_at >= $2`,
        [userId, since]
      );
      return Number(res.rows[0]?.total ?? 0);
    },

    async createPasswordResetToken(input) {
      const res = await dbQuery<PasswordResetTokenRow>(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)
         RETURNING ${RESET_TOKEN_COLUMNS}`,
        [input.userId, input.tokenHash, input.expiresAt]
      );
      return res.rows[0]!;
    },

    async consumeResetTokenAndUpdatePasswordAtomic({ tokenHash, newPasswordHash }) {
      return runTransaction(async (client) => {
        const tokenRes = await client.query<PasswordResetTokenRow>(
          `SELECT ${RESET_TOKEN_COLUMNS}
           FROM password_reset_tokens
           WHERE token_hash = $1
           FOR UPDATE`,
          [tokenHash]
        );
        const tokenRow = tokenRes.rows[0];
        if (!tokenRow || tokenRow.used_at !== null) {
          return null;
        }

        const expiresMs = new Date(tokenRow.expires_at).getTime();
        if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
          return null;
        }

        const userRes = await client.query<AuthDbUserRow>(
          `UPDATE users
           SET password_hash = $1,
               has_local_password = TRUE,
               token_version = token_version + 1,
               email_verified_at = COALESCE(email_verified_at, NOW())
           WHERE id = $2
             AND is_active = TRUE
           RETURNING ${PUBLIC_AUTH_COLUMNS}`,
          [newPasswordHash, tokenRow.user_id]
        );

        const updatedUser = userRes.rows[0];
        if (!updatedUser) {
          return null;
        }

        // Hanguskan seluruh token pemulihan aktif milik user tersebut (single-use)
        await client.query(
          `UPDATE password_reset_tokens
           SET used_at = NOW()
           WHERE user_id = $1
             AND used_at IS NULL`,
          [tokenRow.user_id]
        );

        return updatedUser;
      });
    },
  };
}

export const authTokenModel: AuthTokenRepository = createAuthTokenModel();

export default authTokenModel;
