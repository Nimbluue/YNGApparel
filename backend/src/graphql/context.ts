import { USER_ROLE, type UserRole } from '@yng/shared';
import type { Request, Response } from 'express';
import { defaultFindUserByUuid, resolveRequestUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthenticatedUser, FindUserByUuidFn } from '../types/auth.js';

export interface GraphQLContext {
  req: Request;
  res: Response;
  user: AuthenticatedUser | null;
}

/**
 * Membangun factory context Apollo Server yang menyelesaikan sesi user dari cookie `httpOnly`
 * menggunakan logika verifikasi yang sama persis dengan middleware REST (`is_active` + `token_version`).
 */
export function createGraphQLContextFactory(
  findUserByUuid: FindUserByUuidFn = defaultFindUserByUuid
) {
  return async ({ req, res }: { req: Request; res: Response }): Promise<GraphQLContext> => {
    const user = await resolveRequestUser(req, res, findUserByUuid);
    return {
      req,
      res,
      user,
    };
  };
}

/**
 * Guard resolver untuk memastikan permintaan berasal dari akun aktif yang terautentikasi.
 */
export function requireGraphQLAuth(ctx: GraphQLContext): AuthenticatedUser {
  if (!ctx.user) {
    throw new AppError('Autentikasi diperlukan. Silakan login terlebih dahulu.', 401);
  }
  return ctx.user;
}

/**
 * Guard resolver untuk memastikan akun terautentikasi memiliki salah satu role yang diizinkan.
 */
export function requireGraphQLRole(
  ctx: GraphQLContext,
  ...allowedRoles: UserRole[]
): AuthenticatedUser {
  const user = requireGraphQLAuth(ctx);
  if (!allowedRoles.includes(user.role)) {
    throw new AppError('Anda tidak memiliki izin untuk mengakses sumber daya ini.', 403);
  }
  return user;
}

/**
 * Guard resolver untuk staf operasional (`ADMIN` dan `SUPERADMIN`) yang aktif.
 */
export function requireGraphQLStaff(ctx: GraphQLContext): AuthenticatedUser {
  return requireGraphQLRole(ctx, USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN);
}

/**
 * Guard resolver khusus pemilik toko (`SUPERADMIN`) yang aktif.
 */
export function requireGraphQLSuperadmin(ctx: GraphQLContext): AuthenticatedUser {
  return requireGraphQLRole(ctx, USER_ROLE.SUPERADMIN);
}
