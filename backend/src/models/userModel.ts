import { USER_ROLE } from '@yng/shared';
import { query } from '../config/database.js';
import type { AuthDbUserRow, AuthDbUserWithPasswordRow } from '../types/auth.js';

export interface CreateCustomerUserInput {
  fullName: string;
  email: string;
  whatsapp: string;
  passwordHash: string;
}

export interface CreateGoogleCustomerUserInput {
  fullName: string;
  email: string;
  googleSub: string;
  passwordHash: string;
}

export interface UpdateUnverifiedCustomerInput {
  fullName: string;
  whatsapp: string;
  passwordHash: string;
}

export interface UserRepository {
  findByEmail(emailLower: string): Promise<AuthDbUserWithPasswordRow | null>;
  findByGoogleSub(googleSub: string): Promise<AuthDbUserWithPasswordRow | null>;
  findById(id: number): Promise<AuthDbUserWithPasswordRow | null>;
  findByUuid(userUuid: string): Promise<AuthDbUserRow | null>;
  createCustomer(input: CreateCustomerUserInput): Promise<AuthDbUserRow>;
  createGoogleCustomer(input: CreateGoogleCustomerUserInput): Promise<AuthDbUserRow>;
  linkGoogleAccount(id: number, googleSub: string): Promise<AuthDbUserRow | null>;
  updateUnverifiedCustomer(
    id: number,
    input: UpdateUnverifiedCustomerInput
  ): Promise<AuthDbUserRow | null>;
  markEmailVerified(id: number): Promise<AuthDbUserRow | null>;
  updateLastLoginAt(id: number): Promise<void>;
  updatePasswordAndBumpTokenVersion(
    id: number,
    newPasswordHash: string
  ): Promise<AuthDbUserRow | null>;
}

const PUBLIC_AUTH_COLUMNS =
  'id, user_uuid, role, full_name, email, whatsapp, is_active, token_version, email_verified_at, google_sub, has_local_password, terms_accepted_at, privacy_accepted_at';
const AUTH_WITH_PASSWORD_COLUMNS = `${PUBLIC_AUTH_COLUMNS}, password_hash, last_login_at`;

export const userModel: UserRepository = {
  async findByEmail(emailLower: string): Promise<AuthDbUserWithPasswordRow | null> {
    const result = await query<AuthDbUserWithPasswordRow>(
      `SELECT ${AUTH_WITH_PASSWORD_COLUMNS}
       FROM users
       WHERE lower(email) = $1
       LIMIT 1`,
      [emailLower]
    );
    return result.rows[0] ?? null;
  },

  async findByGoogleSub(googleSub: string): Promise<AuthDbUserWithPasswordRow | null> {
    const result = await query<AuthDbUserWithPasswordRow>(
      `SELECT ${AUTH_WITH_PASSWORD_COLUMNS}
       FROM users
       WHERE google_sub = $1
       LIMIT 1`,
      [googleSub]
    );
    return result.rows[0] ?? null;
  },

  async findById(id: number): Promise<AuthDbUserWithPasswordRow | null> {
    const result = await query<AuthDbUserWithPasswordRow>(
      `SELECT ${AUTH_WITH_PASSWORD_COLUMNS}
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async findByUuid(userUuid: string): Promise<AuthDbUserRow | null> {
    const result = await query<AuthDbUserRow>(
      `SELECT ${PUBLIC_AUTH_COLUMNS}
       FROM users
       WHERE user_uuid = $1
       LIMIT 1`,
      [userUuid]
    );
    return result.rows[0] ?? null;
  },

  async createCustomer(input: CreateCustomerUserInput): Promise<AuthDbUserRow> {
    // Registrasi publik selalu menetapkan role USER dan menunggu verifikasi OTP email.
    const result = await query<AuthDbUserRow>(
      `INSERT INTO users (
         role, full_name, email, whatsapp, password_hash,
         email_verified_at, has_local_password, terms_accepted_at, privacy_accepted_at
       )
       VALUES ($1, $2, $3, $4, $5, NULL, TRUE, NOW(), NOW())
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [USER_ROLE.USER, input.fullName, input.email, input.whatsapp, input.passwordHash]
    );
    return result.rows[0];
  },

  async createGoogleCustomer(input: CreateGoogleCustomerUserInput): Promise<AuthDbUserRow> {
    const result = await query<AuthDbUserRow>(
      `INSERT INTO users (
         role, full_name, email, whatsapp, password_hash,
         email_verified_at, google_sub, google_linked_at, has_local_password,
         terms_accepted_at, privacy_accepted_at, last_login_at
       )
       VALUES ($1, $2, $3, NULL, $4, NOW(), $5, NOW(), FALSE, NOW(), NOW(), NOW())
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [USER_ROLE.USER, input.fullName, input.email, input.passwordHash, input.googleSub]
    );
    return result.rows[0];
  },

  async linkGoogleAccount(id: number, googleSub: string): Promise<AuthDbUserRow | null> {
    const result = await query<AuthDbUserRow>(
      `UPDATE users
       SET google_sub = $1,
           google_linked_at = COALESCE(google_linked_at, NOW()),
           email_verified_at = COALESCE(email_verified_at, NOW()),
           terms_accepted_at = COALESCE(terms_accepted_at, NOW()),
           privacy_accepted_at = COALESCE(privacy_accepted_at, NOW()),
           last_login_at = NOW(),
           updated_at = NOW()
       WHERE id = $2
         AND is_active = TRUE
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [googleSub, id]
    );
    return result.rows[0] ?? null;
  },

  async updateUnverifiedCustomer(
    id: number,
    input: UpdateUnverifiedCustomerInput
  ): Promise<AuthDbUserRow | null> {
    const result = await query<AuthDbUserRow>(
      `UPDATE users
       SET full_name = $1,
           whatsapp = $2,
           password_hash = $3,
           has_local_password = TRUE,
           terms_accepted_at = NOW(),
           privacy_accepted_at = NOW(),
           updated_at = NOW()
       WHERE id = $4
         AND role = $5
         AND is_active = TRUE
         AND email_verified_at IS NULL
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [input.fullName, input.whatsapp, input.passwordHash, id, USER_ROLE.USER]
    );
    return result.rows[0] ?? null;
  },

  async markEmailVerified(id: number): Promise<AuthDbUserRow | null> {
    const result = await query<AuthDbUserRow>(
      `UPDATE users
       SET email_verified_at = COALESCE(email_verified_at, NOW()),
           last_login_at = NOW()
       WHERE id = $1
         AND is_active = TRUE
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async updateLastLoginAt(id: number): Promise<void> {
    await query(
      `UPDATE users
       SET last_login_at = NOW()
       WHERE id = $1`,
      [id]
    );
  },

  async updatePasswordAndBumpTokenVersion(
    id: number,
    newPasswordHash: string
  ): Promise<AuthDbUserRow | null> {
    const result = await query<AuthDbUserRow>(
      `UPDATE users
       SET password_hash = $1,
           has_local_password = TRUE,
           token_version = token_version + 1
       WHERE id = $2
         AND is_active = TRUE
       RETURNING ${PUBLIC_AUTH_COLUMNS}`,
      [newPasswordHash, id]
    );
    return result.rows[0] ?? null;
  },
};

export default userModel;
