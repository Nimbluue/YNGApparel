import type { RequestHandler } from 'express';
import { env, isAllowedOrigin } from '../config/env.js';
import { sendError } from '../utils/response.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const APOLLO_SANDBOX_DEV_ORIGIN = 'https://sandbox.embed.apollographql.com';

export interface OriginCheckOptions {
  nodeEnv?: string;
  extraAllowedOrigins?: readonly string[];
}

function extractOriginFromReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * Mengembalikan origin tambahan khusus Apollo Sandbox saat `NODE_ENV=development`.
 * Pada `production` dan `test`, array selalu kosong agar kebijakan origin tetap ketat.
 */
export function getDevSandboxAllowedOrigins(
  nodeEnv: string = env.nodeEnv,
  port: number = env.port
): string[] {
  if (nodeEnv !== 'development') {
    return [];
  }
  return [`http://localhost:${port}`, `http://127.0.0.1:${port}`, APOLLO_SANDBOX_DEV_ORIGIN];
}

/**
 * Memeriksa apakah origin permintaan diizinkan oleh `CORS_ORIGIN` (`FRONTEND_ORIGIN`)
 * atau allowlist Apollo Sandbox khusus mode `development`.
 */
export function isAllowedRequestOrigin(
  origin: string | null | undefined,
  options: OriginCheckOptions = {}
): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return false;

  const activeNodeEnv = options.nodeEnv ?? env.nodeEnv;
  const extraAllowed = options.extraAllowedOrigins ?? getDevSandboxAllowedOrigins(activeNodeEnv);
  if (extraAllowed.includes(normalized)) {
    return true;
  }

  return isAllowedOrigin(normalized, { nodeEnv: activeNodeEnv });
}

/**
 * Middleware proteksi CSRF lintas situs (SPEC Bagian 13):
 * Menolak request ubah-data (`POST`, `PUT`, `PATCH`, `DELETE`) jika header `Origin`
 * (atau asal `Referer`) berada di luar `FRONTEND_ORIGIN` (atau allowlist Sandbox khusus dev).
 */
export function createOriginCheck(options: OriginCheckOptions = {}): RequestHandler {
  const isProductionMode = (options.nodeEnv ?? env.nodeEnv) === 'production';

  return (req, res, next) => {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      return next();
    }

    const requestOrigin = req.get('origin')?.trim().replace(/\/+$/, '');
    const refererOrigin = extractOriginFromReferer(req.get('referer'));
    const effectiveOrigin = requestOrigin || refererOrigin;

    if (effectiveOrigin) {
      if (!isAllowedRequestOrigin(effectiveOrigin, options)) {
        return sendError(res, {
          status: 403,
          message: 'Origin permintaan tidak diizinkan.',
        });
      }
      return next();
    }

    // ASSUMPTION: di production, request tanpa Origin/Referer yang membawa cookie admin ditolak untuk mencegah CSRF;
    // di development, request tanpa Origin/Referer diizinkan agar pengujian via curl/Postman tetap mudah.
    const cookies = req.cookies as Record<string, unknown> | undefined;
    if (isProductionMode && Boolean(cookies?.[env.cookieName])) {
      return sendError(res, {
        status: 403,
        message: 'Header Origin wajib disertakan pada permintaan terautentikasi.',
      });
    }

    return next();
  };
}

export const originCheck: RequestHandler = createOriginCheck();
