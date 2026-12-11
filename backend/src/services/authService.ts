import crypto from 'node:crypto';
import type {
  ChangePasswordRequestDto,
  GoogleLoginRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
  RequestPasswordResetRequestDto,
  RequestPasswordResetResponseDto,
  ResendRegistrationOtpRequestDto,
  ResendRegistrationOtpResponseDto,
  ResetPasswordRequestDto,
  ResetPasswordResponseDto,
  VerifyRegistrationOtpRequestDto,
} from '@yng/shared';
import bcrypt from 'bcrypt';
import {
  BCRYPT_SALT_ROUNDS,
  EMAIL_OTP_COOLDOWN_SECONDS,
  EMAIL_OTP_MAX_ATTEMPTS,
  EMAIL_OTP_MAX_PER_HOUR,
  EMAIL_OTP_TTL_SECONDS,
  PASSWORD_RESET_COOLDOWN_SECONDS,
  PASSWORD_RESET_MAX_PER_HOUR,
  PASSWORD_RESET_TOKEN_BYTES,
  PASSWORD_RESET_TTL_SECONDS,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { toAuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import authTokenModel, { type AuthTokenRepository } from '../models/authTokenModel.js';
import { userModel, type UserRepository } from '../models/userModel.js';
import type { AuthDbUserRow, AuthenticatedUser } from '../types/auth.js';
import defaultEmailService, { type AuthEmailSender } from './emailService.js';
import defaultGoogleAuthService, { type GoogleAuthService } from './googleAuthService.js';

export const GENERIC_LOGIN_ERROR = 'Email atau password salah.';
export const GENERIC_PASSWORD_RESET_MESSAGE =
  'Jika email tersebut terdaftar di YNG Apparel, tautan pemulihan kata sandi telah dikirim ke kotak masuk Anda.';
export const NEUTRAL_RESEND_OTP_MESSAGE =
  'Jika email belum terverifikasi, kode OTP baru telah dikirim ke alamat email Anda.';

// ASSUMPTION: hash dummy dihitung sekali saat modul dimuat dengan cost BCRYPT_SALT_ROUNDS (12)
// agar percobaan login untuk email yang tidak terdaftar tetap memakan waktu bcrypt yang setara.
export const DUMMY_PASSWORD_HASH: string = bcrypt.hashSync(
  '__yng_dummy_timing_protection__',
  BCRYPT_SALT_ROUNDS
);

export function hashEmailOtp(otp: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(otp.trim()).digest('hex');
}

export function verifyEmailOtpHash(otp: string, expectedHash: string, secret: string): boolean {
  const actualHash = hashEmailOtp(otp, secret);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(String(expectedHash || '').trim(), 'hex');
  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function hashPasswordResetToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

function defaultGenerateOtp(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
}

function defaultGenerateResetToken(): string {
  return crypto.randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('hex');
}

function isEmailVerified(user: Pick<AuthDbUserRow, 'email_verified_at'>): boolean {
  return user.email_verified_at !== null;
}

export interface RegisterAuthResult {
  requiresVerification: boolean;
  email: string;
  cooldownSeconds: number;
  expiresInSeconds: number;
  user: AuthenticatedUser;
}

export interface AuthServiceDeps {
  userRepo: UserRepository;
  authTokenRepo?: AuthTokenRepository;
  emailService?: AuthEmailSender;
  googleAuthService?: GoogleAuthService;
  hashPassword?: (plain: string, saltRounds: number) => Promise<string>;
  comparePassword?: (plain: string, hash: string) => Promise<boolean>;
  saltRounds?: number;
  now?: () => Date;
  generateOtp?: () => string;
  generateResetToken?: () => string;
  otpSecret?: string;
}

export interface AuthService {
  register(input: RegisterRequestDto): Promise<RegisterAuthResult>;
  verifyRegistrationOtp(input: VerifyRegistrationOtpRequestDto): Promise<AuthenticatedUser>;
  resendRegistrationOtp(
    input: ResendRegistrationOtpRequestDto
  ): Promise<ResendRegistrationOtpResponseDto>;
  login(input: LoginRequestDto): Promise<AuthenticatedUser>;
  loginWithGoogle(input: GoogleLoginRequestDto): Promise<AuthenticatedUser>;
  changePassword(input: ChangePasswordRequestDto & { userId: number }): Promise<AuthenticatedUser>;
  requestPasswordReset(
    input: RequestPasswordResetRequestDto
  ): Promise<RequestPasswordResetResponseDto>;
  resetPassword(input: ResetPasswordRequestDto): Promise<ResetPasswordResponseDto>;
}

/**
 * Membuat service autentikasi terpadu (USER & ADMIN) lengkap dengan verifikasi OTP 6 digit
 * dan pemulihan kata sandi berbasis token satu kali pakai.
 */
export function createAuthService(deps: AuthServiceDeps): AuthService {
  const {
    userRepo,
    authTokenRepo = authTokenModel,
    emailService = defaultEmailService,
    googleAuthService = defaultGoogleAuthService,
    hashPassword = bcrypt.hash,
    comparePassword = bcrypt.compare,
    saltRounds = BCRYPT_SALT_ROUNDS,
    now = () => new Date(),
    generateOtp = defaultGenerateOtp,
    generateResetToken = defaultGenerateResetToken,
  } = deps;

  function resolveOtpSecret(): string {
    return deps.otpSecret || env.jwtSecret || '__yng_fallback_otp_hmac_secret__';
  }

  async function enforceOtpSendQuota(emailLower: string): Promise<void> {
    const currentNow = now();
    const latest = await authTokenRepo.getLatestOtpByEmail(emailLower);
    if (latest) {
      const createdMs = new Date(latest.created_at).getTime();
      const elapsedSeconds = Math.floor((currentNow.getTime() - createdMs) / 1000);
      if (Number.isFinite(elapsedSeconds) && elapsedSeconds < EMAIL_OTP_COOLDOWN_SECONDS) {
        const retryAfterSeconds = Math.max(1, EMAIL_OTP_COOLDOWN_SECONDS - elapsedSeconds);
        throw new AppError(
          `Mohon tunggu ${retryAfterSeconds} detik sebelum meminta kode OTP baru.`,
          429,
          { retryAfterSeconds },
          'OTP_COOLDOWN'
        );
      }
    }

    const oneHourAgo = new Date(currentNow.getTime() - 60 * 60 * 1000);
    const recentCount = await authTokenRepo.countRecentOtpsByEmail(emailLower, oneHourAgo);
    if (recentCount >= EMAIL_OTP_MAX_PER_HOUR) {
      throw new AppError(
        'Batas permintaan kode OTP per jam telah tercapai. Silakan coba lagi nanti.',
        429,
        null,
        'OTP_RATE_LIMIT'
      );
    }
  }

  async function issueAndSendOtp(user: AuthDbUserRow): Promise<void> {
    const otp = generateOtp();
    const otpHash = hashEmailOtp(otp, resolveOtpSecret());
    const expiresAt = new Date(now().getTime() + EMAIL_OTP_TTL_SECONDS * 1000);

    await authTokenRepo.createOtp({
      userId: user.id,
      email: user.email.toLowerCase(),
      otpHash,
      maxAttempts: EMAIL_OTP_MAX_ATTEMPTS,
      expiresAt,
    });

    await emailService.sendRegistrationOtpEmail({
      to: user.email,
      fullName: user.full_name,
      otp,
      expiresInMinutes: Math.round(EMAIL_OTP_TTL_SECONDS / 60),
    });
  }

  return {
    async register(input: RegisterRequestDto): Promise<RegisterAuthResult> {
      if (input.acceptedTerms !== true) {
        throw new AppError(
          'Anda wajib menyetujui Syarat & Ketentuan serta Kebijakan Privasi sebelum mendaftar.',
          400,
          null,
          'TERMS_NOT_ACCEPTED'
        );
      }

      const emailLower = input.email.trim().toLowerCase();
      const existing = await userRepo.findByEmail(emailLower);

      if (existing) {
        if (!existing.is_active || isEmailVerified(existing)) {
          // ASSUMPTION: pengembalian 409 untuk email terverifikasi aman karena endpoint dilindungi authRegisterLimiter.
          throw new AppError('Email sudah terdaftar.', 409);
        }

        await enforceOtpSendQuota(emailLower);

        const passwordHash = await hashPassword(input.password, saltRounds);
        const updated = await userRepo.updateUnverifiedCustomer(existing.id, {
          fullName: input.fullName.trim(),
          whatsapp: input.whatsapp,
          passwordHash,
        });
        if (!updated) {
          throw new AppError('Email sudah terdaftar.', 409);
        }

        await issueAndSendOtp(updated);

        return {
          requiresVerification: true,
          email: emailLower,
          cooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
          expiresInSeconds: EMAIL_OTP_TTL_SECONDS,
          user: toAuthenticatedUser(updated),
        };
      }

      const passwordHash = await hashPassword(input.password, saltRounds);
      const created = await userRepo.createCustomer({
        fullName: input.fullName.trim(),
        email: emailLower,
        whatsapp: input.whatsapp,
        passwordHash,
      });

      await issueAndSendOtp(created);

      return {
        requiresVerification: true,
        email: emailLower,
        cooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
        expiresInSeconds: EMAIL_OTP_TTL_SECONDS,
        user: toAuthenticatedUser(created),
      };
    },

    async verifyRegistrationOtp(
      input: VerifyRegistrationOtpRequestDto
    ): Promise<AuthenticatedUser> {
      const emailLower = input.email.trim().toLowerCase();
      const dbUser = await userRepo.findByEmail(emailLower);

      if (!dbUser || !dbUser.is_active) {
        throw new AppError(
          'Kode OTP tidak valid atau sudah kedaluwarsa.',
          400,
          null,
          'OTP_INVALID'
        );
      }

      if (isEmailVerified(dbUser)) {
        throw new AppError(
          'Email akun ini sudah terverifikasi. Silakan masuk dengan password Anda.',
          400,
          null,
          'EMAIL_ALREADY_VERIFIED'
        );
      }

      const otpRow = await authTokenRepo.findActiveOtpByEmail(emailLower);
      if (!otpRow || otpRow.user_id !== dbUser.id) {
        throw new AppError(
          'Kode OTP tidak ditemukan atau sudah kedaluwarsa. Silakan kirim ulang kode baru.',
          400,
          null,
          'OTP_INVALID'
        );
      }

      const expiresMs = new Date(otpRow.expires_at).getTime();
      if (!Number.isFinite(expiresMs) || expiresMs <= now().getTime()) {
        throw new AppError(
          'Kode OTP telah kedaluwarsa. Silakan kirim ulang kode baru.',
          400,
          null,
          'OTP_EXPIRED'
        );
      }

      if (otpRow.attempts >= otpRow.max_attempts) {
        throw new AppError(
          'Batas percobaan kode OTP telah tercapai. Silakan kirim ulang kode baru.',
          400,
          { remainingAttempts: 0 },
          'OTP_MAX_ATTEMPTS'
        );
      }

      const isValidOtp = verifyEmailOtpHash(input.otp, otpRow.otp_hash, resolveOtpSecret());
      if (!isValidOtp) {
        const incremented = await authTokenRepo.incrementOtpAttempts(otpRow.id);
        const attemptsUsed = incremented?.attempts ?? otpRow.attempts + 1;
        const maxAttempts = incremented?.max_attempts ?? otpRow.max_attempts;
        const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);

        if (remainingAttempts <= 0) {
          throw new AppError(
            'Kode OTP salah dan batas percobaan (5 kali) telah tercapai. Silakan kirim ulang kode baru.',
            400,
            { remainingAttempts: 0 },
            'OTP_MAX_ATTEMPTS'
          );
        }

        throw new AppError(
          `Kode OTP tidak sesuai. Sisa percobaan: ${remainingAttempts} kali.`,
          400,
          { remainingAttempts },
          'OTP_INVALID'
        );
      }

      const verifiedUser = await authTokenRepo.consumeOtpAndVerifyUserAtomic(otpRow.id, dbUser.id);
      if (!verifiedUser) {
        throw new AppError(
          'Kode OTP tidak valid atau sudah kedaluwarsa. Silakan kirim ulang kode baru.',
          400,
          null,
          'OTP_INVALID'
        );
      }

      return toAuthenticatedUser(verifiedUser);
    },

    async resendRegistrationOtp(
      input: ResendRegistrationOtpRequestDto
    ): Promise<ResendRegistrationOtpResponseDto> {
      const emailLower = input.email.trim().toLowerCase();
      const dbUser = await userRepo.findByEmail(emailLower);

      if (!dbUser || !dbUser.is_active || isEmailVerified(dbUser)) {
        return {
          message: NEUTRAL_RESEND_OTP_MESSAGE,
          email: emailLower,
          cooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
          expiresInSeconds: EMAIL_OTP_TTL_SECONDS,
        };
      }

      await enforceOtpSendQuota(emailLower);
      await issueAndSendOtp(dbUser);

      return {
        message: NEUTRAL_RESEND_OTP_MESSAGE,
        email: emailLower,
        cooldownSeconds: EMAIL_OTP_COOLDOWN_SECONDS,
        expiresInSeconds: EMAIL_OTP_TTL_SECONDS,
      };
    },

    async login(input: LoginRequestDto): Promise<AuthenticatedUser> {
      const emailLower = input.email.trim().toLowerCase();
      const dbUser = await userRepo.findByEmail(emailLower);

      // Selalu jalankan bcrypt.compare (termasuk ke DUMMY_PASSWORD_HASH) agar timing respons seragam.
      const hashToCompare = dbUser ? dbUser.password_hash : DUMMY_PASSWORD_HASH;
      const isMatch = await comparePassword(input.password, hashToCompare);

      if (!dbUser || !dbUser.is_active || !isMatch) {
        throw new AppError(GENERIC_LOGIN_ERROR, 401);
      }

      if (!isEmailVerified(dbUser)) {
        throw new AppError(
          'Email Anda belum diverifikasi. Silakan masukkan kode OTP 6 digit yang dikirim ke email Anda.',
          403,
          {
            code: 'EMAIL_NOT_VERIFIED',
            email: dbUser.email,
          },
          'EMAIL_NOT_VERIFIED'
        );
      }

      await userRepo.updateLastLoginAt(dbUser.id);
      return toAuthenticatedUser(dbUser);
    },

    async loginWithGoogle(input: GoogleLoginRequestDto): Promise<AuthenticatedUser> {
      const profile = await googleAuthService.verifyIdToken(input.idToken);

      const existingBySub = await userRepo.findByGoogleSub(profile.sub);
      if (existingBySub) {
        if (!existingBySub.is_active) {
          throw new AppError(
            'Akun ini telah dinonaktifkan. Hubungi layanan pelanggan YNG Apparel bila Anda ingin mengaktifkan kembali akses.',
            403,
            null,
            'ACCOUNT_DEACTIVATED'
          );
        }
        await userRepo.updateLastLoginAt(existingBySub.id);
        return toAuthenticatedUser(existingBySub);
      }

      const existingByEmail = await userRepo.findByEmail(profile.email);
      if (existingByEmail) {
        if (!existingByEmail.is_active) {
          throw new AppError(
            'Akun ini telah dinonaktifkan. Hubungi layanan pelanggan YNG Apparel bila Anda ingin mengaktifkan kembali akses.',
            403,
            null,
            'ACCOUNT_DEACTIVATED'
          );
        }
        if (existingByEmail.google_sub && existingByEmail.google_sub !== profile.sub) {
          throw new AppError(
            'Email ini sudah terhubung dengan akun Google lain.',
            409,
            null,
            'GOOGLE_ACCOUNT_CONFLICT'
          );
        }
        const linked = await userRepo.linkGoogleAccount(existingByEmail.id, profile.sub);
        if (!linked) {
          throw new AppError('Akun ini telah dinonaktifkan.', 403, null, 'ACCOUNT_DEACTIVATED');
        }
        return toAuthenticatedUser(linked);
      }

      if (input.acceptedTerms === false) {
        throw new AppError(
          'Anda wajib menyetujui Syarat & Ketentuan serta Kebijakan Privasi sebelum melanjutkan.',
          400,
          null,
          'TERMS_NOT_ACCEPTED'
        );
      }

      // Akun Google-only mendapat hash bcrypt acak kriptografis agar password_hash NOT NULL tetap aman
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await hashPassword(randomPassword, saltRounds);
      const created = await userRepo.createGoogleCustomer({
        fullName: profile.fullName,
        email: profile.email,
        googleSub: profile.sub,
        passwordHash,
      });
      return toAuthenticatedUser(created);
    },

    async changePassword(
      input: ChangePasswordRequestDto & { userId: number }
    ): Promise<AuthenticatedUser> {
      const dbUser = await userRepo.findById(input.userId);
      if (!dbUser || !dbUser.is_active) {
        throw new AppError('Sesi tidak valid atau akun nonaktif.', 401);
      }
      if (dbUser.has_local_password === false) {
        throw new AppError(
          'Akun ini masuk melalui Google dan belum memiliki kata sandi lokal. Gunakan menu Atur Kata Sandi Lokal melalui email.',
          400,
          null,
          'NO_LOCAL_PASSWORD'
        );
      }

      const isCurrentValid = await comparePassword(input.currentPassword, dbUser.password_hash);
      if (!isCurrentValid) {
        throw new AppError('Password lama tidak sesuai.', 400);
      }

      const newPasswordHash = await hashPassword(input.newPassword, saltRounds);
      const updated = await userRepo.updatePasswordAndBumpTokenVersion(dbUser.id, newPasswordHash);
      if (!updated) {
        throw new AppError('Akun tidak ditemukan atau nonaktif.', 401);
      }

      return toAuthenticatedUser(updated);
    },

    async requestPasswordReset(
      input: RequestPasswordResetRequestDto
    ): Promise<RequestPasswordResetResponseDto> {
      const emailLower = input.email.trim().toLowerCase();
      const dbUser = await userRepo.findByEmail(emailLower);

      if (!dbUser || !dbUser.is_active) {
        return { message: GENERIC_PASSWORD_RESET_MESSAGE };
      }

      const currentNow = now();
      const latestReset = await authTokenRepo.getLatestPasswordResetByUser(dbUser.id);
      if (latestReset) {
        const createdMs = new Date(latestReset.created_at).getTime();
        const elapsedSeconds = Math.floor((currentNow.getTime() - createdMs) / 1000);
        if (Number.isFinite(elapsedSeconds) && elapsedSeconds < PASSWORD_RESET_COOLDOWN_SECONDS) {
          // Kembalikan respons netral identik (anti user-enumeration) tanpa mengirim ulang dalam masa cooldown
          return { message: GENERIC_PASSWORD_RESET_MESSAGE };
        }
      }

      const oneHourAgo = new Date(currentNow.getTime() - 60 * 60 * 1000);
      const hourlyCount = await authTokenRepo.countRecentPasswordResetsByUser(
        dbUser.id,
        oneHourAgo
      );
      if (hourlyCount >= PASSWORD_RESET_MAX_PER_HOUR) {
        return { message: GENERIC_PASSWORD_RESET_MESSAGE };
      }

      const rawToken = generateResetToken();
      const tokenHash = hashPasswordResetToken(rawToken);
      const expiresAt = new Date(currentNow.getTime() + PASSWORD_RESET_TTL_SECONDS * 1000);

      await authTokenRepo.createPasswordResetToken({
        userId: dbUser.id,
        tokenHash,
        expiresAt,
      });

      await emailService.sendPasswordResetEmail({
        to: dbUser.email,
        fullName: dbUser.full_name,
        resetToken: rawToken,
        expiresInMinutes: Math.round(PASSWORD_RESET_TTL_SECONDS / 60),
      });

      return { message: GENERIC_PASSWORD_RESET_MESSAGE };
    },

    async resetPassword(input: ResetPasswordRequestDto): Promise<ResetPasswordResponseDto> {
      const trimmedToken = String(input.token || '').trim();
      if (!trimmedToken || trimmedToken.length < 16) {
        throw new AppError(
          'Tautan pengaturan ulang kata sandi tidak valid atau sudah kedaluwarsa.',
          400,
          null,
          'RESET_TOKEN_INVALID'
        );
      }

      const tokenHash = hashPasswordResetToken(trimmedToken);
      const newPasswordHash = await hashPassword(input.newPassword, saltRounds);
      const updatedUser = await authTokenRepo.consumeResetTokenAndUpdatePasswordAtomic({
        tokenHash,
        newPasswordHash,
      });

      if (!updatedUser) {
        throw new AppError(
          'Tautan pengaturan ulang kata sandi tidak valid atau sudah kedaluwarsa.',
          400,
          null,
          'RESET_TOKEN_INVALID'
        );
      }

      return {
        message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
      };
    },
  };
}

export const authService = createAuthService({
  userRepo: userModel,
  authTokenRepo: authTokenModel,
  emailService: defaultEmailService,
});

export default authService;
