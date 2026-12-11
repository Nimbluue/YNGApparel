import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DEFAULT_TURNSTILE_TIMEOUT_MS = 5000;

export interface TurnstilePublicConfig {
  enabled: boolean;
  siteKey: string | null;
}

export interface TurnstileServiceDeps {
  siteKey?: string;
  secretKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface TurnstileService {
  getPublicConfig(): TurnstilePublicConfig;
  verifyToken(token: string | null | undefined, remoteIp?: string | null): Promise<void>;
}

interface TurnstileSiteverifyResponse {
  success?: boolean;
  'error-codes'?: string[];
}

/**
 * Membuat service verifikasi anti-bot Cloudflare Turnstile dengan graceful degradation
 * saat `TURNSTILE_SECRET_KEY` kosong di lingkungan dev/test.
 */
export function createTurnstileService(deps: TurnstileServiceDeps = {}): TurnstileService {
  const siteKey = String(deps.siteKey ?? env.turnstileSiteKey).trim();
  const secretKey = String(deps.secretKey ?? env.turnstileSecretKey).trim();
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TURNSTILE_TIMEOUT_MS;

  return {
    getPublicConfig(): TurnstilePublicConfig {
      const enabled = Boolean(siteKey && secretKey);
      return {
        enabled,
        siteKey: enabled ? siteKey : null,
      };
    },

    async verifyToken(token: string | null | undefined, remoteIp?: string | null): Promise<void> {
      if (!secretKey) {
        return;
      }

      const trimmedToken = typeof token === 'string' ? token.trim() : '';
      if (!trimmedToken) {
        throw new AppError(
          'Verifikasi keamanan anti-bot wajib diselesaikan.',
          400,
          null,
          'TURNSTILE_REQUIRED'
        );
      }

      const body = new URLSearchParams({
        secret: secretKey,
        response: trimmedToken,
      });
      const trimmedIp = typeof remoteIp === 'string' ? remoteIp.trim() : '';
      if (trimmedIp) {
        body.set('remoteip', trimmedIp);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchImpl(TURNSTILE_VERIFY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new AppError(
            'Verifikasi keamanan anti-bot gagal atau kedaluwarsa. Silakan coba lagi.',
            400,
            null,
            'TURNSTILE_FAILED'
          );
        }

        const parsed = (await response.json()) as TurnstileSiteverifyResponse;
        if (!parsed || parsed.success !== true) {
          throw new AppError(
            'Verifikasi keamanan anti-bot gagal atau kedaluwarsa. Silakan coba lagi.',
            400,
            null,
            'TURNSTILE_FAILED'
          );
        }
      } catch (err: unknown) {
        if (err instanceof AppError) {
          throw err;
        }
        throw new AppError(
          'Verifikasi keamanan anti-bot gagal diproses. Silakan coba lagi.',
          400,
          null,
          'TURNSTILE_FAILED'
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const turnstileService = createTurnstileService();
export default turnstileService;
