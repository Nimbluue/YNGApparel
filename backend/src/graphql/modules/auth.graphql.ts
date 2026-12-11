import type {
  AuthUserDto,
  PublicAuthConfigDto,
  RegisterResponseDto,
  RequestPasswordResetResponseDto,
  ResendRegistrationOtpResponseDto,
  ResetPasswordResponseDto,
} from '@yng/shared';
import {
  changePasswordBodySchema,
  googleLoginBodySchema,
  loginBodySchema,
  registerBodySchema,
  requestPasswordResetBodySchema,
  resendRegistrationOtpBodySchema,
  resetPasswordBodySchema,
  verifyRegistrationOtpBodySchema,
} from '../../controllers/authController.js';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  toAuthUserDto,
} from '../../middleware/auth.js';
import { authService, type AuthService } from '../../services/authService.js';
import defaultGoogleAuthService, {
  type GoogleAuthService,
} from '../../services/googleAuthService.js';
import defaultTurnstileService, { type TurnstileService } from '../../services/turnstileService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const authTypeDefs = `#graphql
  enum UserRole {
    SUPERADMIN
    ADMIN
    USER
  }

  type AuthUser {
    userUuid: String!
    fullName: String!
    email: String!
    whatsapp: String
    role: UserRole!
    hasLocalPassword: Boolean!
    googleLinked: Boolean!
  }

  type PublicAuthConfig {
    googleEnabled: Boolean!
    googleClientId: String
    turnstileEnabled: Boolean!
    turnstileSiteKey: String
  }

  type AuthPayload {
    user: AuthUser!
    message: String!
  }

  type RegisterPayload {
    requiresVerification: Boolean!
    email: String!
    cooldownSeconds: Int!
    expiresInSeconds: Int!
    message: String!
    user: AuthUser!
  }

  type ResendOtpPayload {
    message: String!
    email: String!
    cooldownSeconds: Int!
    expiresInSeconds: Int!
  }

  type MessagePayload {
    message: String!
  }

  input RegisterInput {
    fullName: String!
    email: String!
    whatsapp: String!
    password: String!
    acceptedTerms: Boolean
    turnstileToken: String
  }

  input LoginInput {
    email: String!
    password: String!
    turnstileToken: String
  }

  input GoogleLoginInput {
    idToken: String!
    acceptedTerms: Boolean
    guestSessionId: String
  }

  input ChangePasswordInput {
    currentPassword: String!
    newPassword: String!
  }

  input VerifyRegistrationOtpInput {
    email: String!
    otp: String!
  }

  input ResendRegistrationOtpInput {
    email: String!
    turnstileToken: String
  }

  input RequestPasswordResetInput {
    email: String!
    turnstileToken: String
  }

  input ResetPasswordInput {
    token: String!
    newPassword: String!
  }

  extend type Query {
    me: AuthUser
    publicAuthConfig: PublicAuthConfig!
  }

  extend type Mutation {
    register(input: RegisterInput!): RegisterPayload!
    verifyRegistrationOtp(input: VerifyRegistrationOtpInput!): AuthPayload!
    resendRegistrationOtp(input: ResendRegistrationOtpInput!): ResendOtpPayload!
    login(input: LoginInput!): AuthPayload!
    loginWithGoogle(input: GoogleLoginInput!): AuthPayload!
    logout: Boolean!
    changePassword(input: ChangePasswordInput!): AuthPayload!
    requestPasswordReset(input: RequestPasswordResetInput!): MessagePayload!
    resetPassword(input: ResetPasswordInput!): MessagePayload!
  }
`;

export interface AuthGraphQLPayload {
  user: AuthUserDto;
  message: string;
}

export function createAuthResolvers(
  service: AuthService = authService,
  googleAuth: GoogleAuthService = defaultGoogleAuthService,
  turnstile: TurnstileService = defaultTurnstileService
) {
  return {
    Query: {
      me: (_parent: unknown, _args: unknown, ctx: GraphQLContext): AuthUserDto | null => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        return ctx.user ? toAuthUserDto(ctx.user) : null;
      },

      publicAuthConfig: (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): PublicAuthConfigDto => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const googleCfg = googleAuth.getPublicConfig();
        const turnstileCfg = turnstile.getPublicConfig();
        return {
          googleEnabled: googleCfg.enabled,
          googleClientId: googleCfg.clientId,
          turnstileEnabled: turnstileCfg.enabled,
          turnstileSiteKey: turnstileCfg.siteKey,
        };
      },
    },

    Mutation: {
      register: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<RegisterResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = registerBodySchema.parse(args.input);
        await turnstile.verifyToken(input.turnstileToken, ctx.req.ip);
        const result = await service.register(input);

        return {
          requiresVerification: result.requiresVerification,
          email: result.email,
          cooldownSeconds: result.cooldownSeconds,
          expiresInSeconds: result.expiresInSeconds,
          user: toAuthUserDto(result.user),
          message: 'Kode verifikasi OTP 6 digit telah dikirim ke email Anda.',
        };
      },

      verifyRegistrationOtp: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthGraphQLPayload> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = verifyRegistrationOtpBodySchema.parse(args.input);
        const verifiedUser = await service.verifyRegistrationOtp(input);

        const token = signAuthToken({
          userUuid: verifiedUser.userUuid,
          role: verifiedUser.role,
          tokenVersion: verifiedUser.tokenVersion,
        });
        setAuthCookie(ctx.res, token);

        return {
          user: toAuthUserDto(verifiedUser),
          message: 'Email berhasil diverifikasi. Selamat datang di YNG Apparel.',
        };
      },

      resendRegistrationOtp: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<ResendRegistrationOtpResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = resendRegistrationOtpBodySchema.parse(args.input);
        await turnstile.verifyToken(input.turnstileToken, ctx.req.ip);
        return service.resendRegistrationOtp(input);
      },

      login: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthGraphQLPayload> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = loginBodySchema.parse(args.input);
        await turnstile.verifyToken(input.turnstileToken, ctx.req.ip);
        const user = await service.login(input);

        const token = signAuthToken({
          userUuid: user.userUuid,
          role: user.role,
          tokenVersion: user.tokenVersion,
        });
        setAuthCookie(ctx.res, token);

        return {
          user: toAuthUserDto(user),
          message: 'Login berhasil.',
        };
      },

      loginWithGoogle: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthGraphQLPayload> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = googleLoginBodySchema.parse(args.input);
        const user = await service.loginWithGoogle(input);

        const token = signAuthToken({
          userUuid: user.userUuid,
          role: user.role,
          tokenVersion: user.tokenVersion,
        });
        setAuthCookie(ctx.res, token);

        return {
          user: toAuthUserDto(user),
          message: 'Berhasil masuk dengan Google.',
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
        ctx.res.setHeader('Cache-Control', 'no-store');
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

        return {
          user: toAuthUserDto(updated),
          message: 'Password berhasil diperbarui. Semua sesi lain telah dicabut.',
        };
      },

      requestPasswordReset: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<RequestPasswordResetResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = requestPasswordResetBodySchema.parse(args.input);
        await turnstile.verifyToken(input.turnstileToken, ctx.req.ip);
        return service.requestPasswordReset(input);
      },

      resetPassword: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<ResetPasswordResponseDto> => {
        ctx.res.setHeader('Cache-Control', 'no-store');
        const input = resetPasswordBodySchema.parse(args.input);
        const result = await service.resetPassword(input);
        clearAuthCookie(ctx.res);
        return result;
      },
    },
  };
}
