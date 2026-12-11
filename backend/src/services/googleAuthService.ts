import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface GoogleAuthPublicConfig {
  enabled: boolean;
  clientId: string | null;
}

export interface VerifiedGoogleProfile {
  sub: string;
  email: string;
  emailVerified: true;
  fullName: string;
}

export type VerifyGoogleIdTokenFn = (
  idToken: string,
  clientId: string
) => Promise<TokenPayload | undefined>;

export interface GoogleAuthServiceDeps {
  clientId?: string;
  verifyIdTokenImpl?: VerifyGoogleIdTokenFn;
}

export interface GoogleAuthService {
  getPublicConfig(): GoogleAuthPublicConfig;
  verifyIdToken(idToken: string): Promise<VerifiedGoogleProfile>;
}

function resolveGoogleDisplayName(payload: TokenPayload, emailLower: string): string {
  const candidates = [
    payload.name,
    [payload.given_name, payload.family_name].filter(Boolean).join(' '),
    emailLower.split('@')[0],
    'Pelanggan YNG',
  ];

  for (const candidate of candidates) {
    const trimmed = String(candidate || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (trimmed.length >= 2) {
      return trimmed.slice(0, 150);
    }
  }
  return 'Pelanggan YNG';
}

/**
 * Membuat service verifikasi Google ID Token berbasis `google-auth-library`.
 */
export function createGoogleAuthService(deps: GoogleAuthServiceDeps = {}): GoogleAuthService {
  const clientId = String(deps.clientId ?? env.googleClientId).trim();
  const oauthClient = clientId ? new OAuth2Client(clientId) : null;

  const verifyImpl: VerifyGoogleIdTokenFn =
    deps.verifyIdTokenImpl ??
    (async (idToken, audience) => {
      const client = oauthClient ?? new OAuth2Client(audience);
      const ticket = await client.verifyIdToken({
        idToken,
        audience,
      });
      return ticket.getPayload();
    });

  return {
    getPublicConfig(): GoogleAuthPublicConfig {
      return {
        enabled: Boolean(clientId),
        clientId: clientId || null,
      };
    },

    async verifyIdToken(idToken: string): Promise<VerifiedGoogleProfile> {
      if (!clientId) {
        throw new AppError(
          'Login dengan Google belum dikonfigurasi pada server.',
          503,
          null,
          'GOOGLE_AUTH_DISABLED'
        );
      }

      const trimmedToken = typeof idToken === 'string' ? idToken.trim() : '';
      if (!trimmedToken) {
        throw new AppError('Token Google tidak valid.', 401, null, 'GOOGLE_TOKEN_INVALID');
      }

      let payload: TokenPayload | undefined;
      try {
        payload = await verifyImpl(trimmedToken, clientId);
      } catch {
        throw new AppError(
          'Token Google tidak sah atau sudah kedaluwarsa.',
          401,
          null,
          'GOOGLE_TOKEN_INVALID'
        );
      }

      const sub = typeof payload?.sub === 'string' ? payload.sub.trim() : '';
      const rawEmail = typeof payload?.email === 'string' ? payload.email.trim() : '';
      const emailVerified = payload?.email_verified === true;

      if (!sub || !rawEmail || !emailVerified || !payload) {
        throw new AppError(
          'Akun Google tidak valid atau email Google belum terverifikasi.',
          401,
          null,
          'GOOGLE_TOKEN_INVALID'
        );
      }

      const emailLower = rawEmail.toLowerCase();
      return {
        sub,
        email: emailLower,
        emailVerified: true,
        fullName: resolveGoogleDisplayName(payload, emailLower),
      };
    },
  };
}

export const googleAuthService = createGoogleAuthService();
export default googleAuthService;
