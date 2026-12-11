import type { AuthUserDto, UserRole } from '@yng/shared';

export interface AuthDbUserRow {
  id: number;
  user_uuid: string;
  role: UserRole;
  full_name: string;
  email: string;
  whatsapp: string | null;
  is_active: boolean;
  token_version: number;
  email_verified_at?: Date | string | null;
  google_sub?: string | null;
  google_linked_at?: Date | string | null;
  has_local_password?: boolean;
  terms_accepted_at?: Date | string | null;
  privacy_accepted_at?: Date | string | null;
}

export interface AuthDbUserWithPasswordRow extends AuthDbUserRow {
  password_hash: string;
  last_login_at: Date | string | null;
}

export interface AuthenticatedUser extends Omit<AuthUserDto, 'hasLocalPassword' | 'googleLinked'> {
  id: number;
  tokenVersion: number;
  hasLocalPassword?: boolean;
  googleLinked?: boolean;
}

export type FindUserByUuidFn = (userUuid: string) => Promise<AuthDbUserRow | null>;
