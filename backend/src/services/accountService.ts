import {
  USER_ROLE,
  type AuthUserDto,
  type CreateUserAddressDto,
  type DeactivateAccountRequestDto,
  type UpdateProfileRequestDto,
  type UpdateUserAddressDto,
  type UserAddressDto,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import { PASSWORD_MAX_BYTES, USER_MAX_ADDRESSES } from '../config/constants.js';
import { toAuthenticatedUser, toAuthUserDto } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import accountModel, {
  type AccountRepository,
  type UserAddressRow,
} from '../models/accountModel.js';
import type { AuthenticatedUser } from '../types/auth.js';

export interface AccountServiceDeps {
  accountRepo: AccountRepository;
  comparePassword?: (plain: string, hash: string) => Promise<boolean>;
  maxAddresses?: number;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

// Jangan pernah mengekspos id internal (id, user_id) ke respons API publik/pelanggan.
function toUserAddressDto(row: UserAddressRow): UserAddressDto {
  return {
    addressUuid: row.address_uuid,
    label: row.label,
    recipientName: row.recipient_name,
    recipientWhatsapp: row.recipient_whatsapp,
    provinceName: row.province_name,
    cityName: row.city_name,
    districtName: row.district_name,
    postalCode: row.postal_code,
    fullAddress: row.full_address,
    isDefault: row.is_default,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

/**
 * Membuat service manajemen profil, nonaktifkan akun, dan alamat tersimpan milik user aktif.
 */
export function createAccountService(deps: AccountServiceDeps) {
  const { accountRepo, comparePassword = bcrypt.compare, maxAddresses = USER_MAX_ADDRESSES } = deps;

  return {
    async updateProfile(
      user: AuthenticatedUser,
      patch: UpdateProfileRequestDto
    ): Promise<AuthUserDto> {
      if (user.role === USER_ROLE.USER && !user.googleLinked && patch.whatsapp === null) {
        throw new AppError('Nomor WhatsApp wajib diisi untuk akun pelanggan.', 400);
      }

      const updated = await accountRepo.updateUserProfile(user.id, patch);
      if (!updated) {
        throw new AppError('Akun tidak ditemukan atau sudah dinonaktifkan.', 401);
      }

      return toAuthUserDto(toAuthenticatedUser(updated));
    },

    async deactivateMyAccount(
      user: AuthenticatedUser,
      input: DeactivateAccountRequestDto,
      options?: { wrongPasswordStatus?: 400 | 401 }
    ): Promise<void> {
      if (user.role === USER_ROLE.SUPERADMIN) {
        throw new AppError(
          'Akun pemilik (SUPERADMIN) tidak dapat dinonaktifkan secara mandiri agar akses manajemen toko tetap aman.',
          403,
          null,
          'SUPERADMIN_CANNOT_SELF_DEACTIVATE'
        );
      }

      if (user.role === USER_ROLE.ADMIN) {
        throw new AppError('Akun staf/admin tidak dapat dinonaktifkan melalui halaman akun.', 403);
      }

      const dbUser = await accountRepo.findUserWithPasswordById(user.id);
      if (!dbUser || !dbUser.is_active) {
        throw new AppError('Akun tidak ditemukan atau sudah dinonaktifkan.', 401);
      }

      const activeOrderCount = await accountRepo.countActiveOrdersByUser(user.id);
      if (activeOrderCount > 0) {
        throw new AppError(
          'Akun belum dapat dinonaktifkan karena Anda masih memiliki pesanan yang sedang berjalan atau menunggu pengembalian dana.',
          409,
          { activeOrderCount },
          'ACTIVE_ORDERS_EXIST'
        );
      }

      const hasLocalPassword = dbUser.has_local_password ?? true;
      if (hasLocalPassword) {
        const currentPassword =
          typeof input.currentPassword === 'string' ? input.currentPassword : '';
        if (!currentPassword) {
          throw new AppError(
            'Password saat ini wajib diisi untuk menonaktifkan akun.',
            400,
            null,
            'PASSWORD_REQUIRED'
          );
        }
        if (Buffer.byteLength(currentPassword, 'utf8') > PASSWORD_MAX_BYTES) {
          throw new AppError(`Password maksimal ${PASSWORD_MAX_BYTES} byte UTF-8.`, 400);
        }

        const isValid = await comparePassword(currentPassword, dbUser.password_hash);
        if (!isValid) {
          throw new AppError(
            'Password saat ini tidak sesuai.',
            options?.wrongPasswordStatus ?? 401,
            null,
            'INVALID_PASSWORD'
          );
        }
      } else {
        const confirmation = String(input.confirmationText ?? '')
          .trim()
          .toUpperCase();
        if (confirmation !== 'NONAKTIFKAN' && confirmation !== 'DEACTIVATE') {
          throw new AppError(
            'Ketik "NONAKTIFKAN" atau "DEACTIVATE" untuk mengonfirmasi penonaktifan akun Google Anda.',
            400,
            null,
            'DEACTIVATION_CONFIRMATION_REQUIRED'
          );
        }
      }

      const deactivated = await accountRepo.deactivateCustomerAccount(user.id);
      if (!deactivated) {
        throw new AppError('Akun gagal dinonaktifkan atau sudah nonaktif.', 400);
      }
    },

    async deactivateAccount(user: AuthenticatedUser, currentPassword: string): Promise<void> {
      return this.deactivateMyAccount(user, { currentPassword }, { wrongPasswordStatus: 400 });
    },

    async listAddresses(userId: number): Promise<UserAddressDto[]> {
      const rows = await accountRepo.listAddressesByUser(userId);
      return rows.map(toUserAddressDto);
    },

    async createAddress(userId: number, input: CreateUserAddressDto): Promise<UserAddressDto> {
      const created = await accountRepo.createAddressAtomic(userId, input, maxAddresses);
      return toUserAddressDto(created);
    },

    async updateAddress(
      userId: number,
      addressUuid: string,
      patch: UpdateUserAddressDto
    ): Promise<UserAddressDto> {
      const updated = await accountRepo.updateAddressAtomic(userId, addressUuid, patch);
      if (!updated) {
        throw new AppError('Alamat tidak ditemukan.', 404);
      }
      return toUserAddressDto(updated);
    },

    async deleteAddress(userId: number, addressUuid: string): Promise<void> {
      const deleted = await accountRepo.deleteAddressAtomic(userId, addressUuid);
      if (!deleted) {
        throw new AppError('Alamat tidak ditemukan.', 404);
      }
    },
  };
}

export type AccountService = ReturnType<typeof createAccountService>;

export const accountService = createAccountService({
  accountRepo: accountModel,
});

export default accountService;
