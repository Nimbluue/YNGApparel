import type { AuthUserDto } from '@yng/shared';
import {
  changePasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
} from '../../controllers/authController.js';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  toAuthUserDto,
} from '../../middleware/auth.js';
import { authService, type AuthService } from '../../services/authService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const authTypeDefs = `#graphql
  enum UserRole {
    ADMIN
    USER
  }

  type AuthUser {
    userUuid: String!
    fullName: String!
    email: String!
    whatsapp: String
    role: UserRole!
  }

  type AuthPayload {
    user: AuthUser!
    message: String!
  }

  input RegisterInput {
    fullName: String!
    email: String!
    whatsapp: String!
    password: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input ChangePasswordInput {
    currentPassword: String!
    newPassword: String!
  }

  extend type Query {
    me: AuthUser
  }

  extend type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    logout: Boolean!
    changePassword(input: ChangePasswordInput!): AuthPayload!
  }
`;

export interface AuthGraphQLPayload {
  user: AuthUserDto;
  message: string;
}

export function createAuthResolvers(service: AuthService = authService) {
  return {
    Query: {
      me: (_parent: unknown, _args: unknown, ctx: GraphQLContext): AuthUserDto | null => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        return ctx.user ? toAuthUserDto(ctx.user) : null;
      },
    },

    Mutation: {
      register: async (_parent: unknown, args: { input: unknown }): Promise<AuthGraphQLPayload> => {
        const input = registerBodySchema.parse(args.input);
        const created = await service.register(input);

        return {
          user: toAuthUserDto(created),
          message: 'Pendaftaran berhasil. Silakan masuk dengan akun Anda.',
        };
      },

      login: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthGraphQLPayload> => {
        const input = loginBodySchema.parse(args.input);
        const user = await service.login(input);

        const token = signAuthToken({
          userUuid: user.userUuid,
          role: user.role,
          tokenVersion: user.tokenVersion,
        });
        setAuthCookie(ctx.res, token);
        ctx.res.setHeader('Cache-Control', 'no-store');

        return {
          user: toAuthUserDto(user),
          message: 'Login berhasil.',
        };
      },

      logout: (_parent: unknown, _args: unknown, ctx: GraphQLContext): boolean => {
        clearAuthCookie(ctx.res);
        ctx.res.setHeader('Cache-Control', 'no-store');
        return true;
      },

      changePassword: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthGraphQLPayload> => {
        const currentUser = requireGraphQLAuth(ctx);
        const input = changePasswordBodySchema.parse(args.input);
        const updated = await service.changePassword({
          userId: currentUser.id,
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
        });

        const newToken = signAuthToken({
          userUuid: updated.userUuid,
          role: updated.role,
          tokenVersion: updated.tokenVersion,
        });
        setAuthCookie(ctx.res, newToken);
        ctx.res.setHeader('Cache-Control', 'no-store');

        return {
          user: toAuthUserDto(updated),
          message: 'Password berhasil diperbarui. Semua sesi lain telah dicabut.',
        };
      },
    },
  };
}
