import net from 'node:net';
import {
  sanitizeInternalRedirectPath,
  type RegisterPushSubscriptionInputDto,
  type WebPushConfigDto,
} from '@yng/shared';
import { sendNotification as defaultSendNotification } from 'web-push';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import defaultPushSubscriptionModel, {
  type PushSubscriptionRepository,
} from '../models/pushSubscriptionModel.js';

// eslint-disable-next-line no-control-regex -- Tolak control characters untuk mencegah bypass URL parser
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const PUSH_KEY_REGEX = /^[A-Za-z0-9+/_=-]{8,512}$/;
const INVALID_ENDPOINT_MESSAGE = 'Endpoint Web Push harus berupa URL HTTPS eksternal yang valid.';

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface WebPushDispatchResult {
  sent: number;
  failed: number;
  removed: number;
}

export interface WebPushServiceDeps {
  repo?: PushSubscriptionRepository;
  config?: {
    publicKey?: string;
    privateKey?: string;
    subject?: string;
  };
  sendNotification?: typeof defaultSendNotification;
}

/**
 * Memvalidasi endpoint W3C Web Push agar wajib HTTPS eksternal (anti SSRF / localhost / skema ilegal).
 */
export function validatePushEndpoint(rawEndpoint: string): string {
  const trimmed = String(rawEndpoint || '').trim();
  if (!trimmed || trimmed.length > 2048 || CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new AppError(INVALID_ENDPOINT_MESSAGE, 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(INVALID_ENDPOINT_MESSAGE, 400);
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new AppError(INVALID_ENDPOINT_MESSAGE, 400);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    !host.includes('.') ||
    net.isIP(host) !== 0 ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new AppError(INVALID_ENDPOINT_MESSAGE, 400);
  }

  return parsed.toString();
}

function validatePushKey(rawValue: string, label: string): string {
  const trimmed = String(rawValue || '').trim();
  if (!PUSH_KEY_REGEX.test(trimmed)) {
    throw new AppError(`Kunci Web Push (${label}) tidak valid.`, 400);
  }
  return trimmed;
}

function extractPushErrorStatusCode(reason: unknown): number | null {
  if (!reason || typeof reason !== 'object') {
    return null;
  }
  const maybeStatus = (reason as { statusCode?: unknown }).statusCode;
  return typeof maybeStatus === 'number' && Number.isInteger(maybeStatus) ? maybeStatus : null;
}

export function createWebPushService(deps: WebPushServiceDeps = {}) {
  const repo = deps.repo ?? defaultPushSubscriptionModel;
  const sendNotificationFn = deps.sendNotification ?? defaultSendNotification;

  function resolveVapidConfig() {
    const publicKey = String(deps.config?.publicKey ?? env.vapidPublicKey ?? '').trim();
    const privateKey = String(deps.config?.privateKey ?? env.vapidPrivateKey ?? '').trim();
    const subject =
      String(deps.config?.subject ?? env.vapidSubject ?? 'mailto:admin@yngapparel.web.id').trim() ||
      'mailto:admin@yngapparel.web.id';
    return { publicKey, privateKey, subject };
  }

  function isLiveDbUnavailable(): boolean {
    return !deps.repo && (!env.databaseUrl || process.env.SKIP_DOTENV === 'true');
  }

  return {
    getPublicConfig(): WebPushConfigDto {
      const { publicKey, privateKey } = resolveVapidConfig();
      if (!publicKey || !privateKey) {
        return { enabled: false, publicKey: null };
      }
      return { enabled: true, publicKey };
    },

    async upsertSubscription(
      userId: number,
      input: RegisterPushSubscriptionInputDto
    ): Promise<boolean> {
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new AppError('Akun pengguna tidak valid.', 401);
      }

      const endpoint = validatePushEndpoint(input.endpoint);
      const p256dh = validatePushKey(input.keys.p256dh, 'p256dh');
      const auth = validatePushKey(input.keys.auth, 'auth');
      const userAgent = input.userAgent ? input.userAgent.trim().slice(0, 255) || null : null;

      await repo.upsertSubscription({
        userId,
        endpoint,
        p256dh,
        auth,
        userAgent,
      });
      return true;
    },

    async removeSubscription(userId: number, endpoint: string): Promise<boolean> {
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new AppError('Akun pengguna tidak valid.', 401);
      }

      const trimmedEndpoint = String(endpoint || '').trim();
      if (!trimmedEndpoint || trimmedEndpoint.length > 2048) {
        throw new AppError('Endpoint Web Push wajib diisi.', 400);
      }

      await repo.removeSubscription(userId, trimmedEndpoint);
      return true;
    },

    async removeSubscriptionByEndpoint(endpoint: string): Promise<number> {
      const trimmedEndpoint = String(endpoint || '').trim();
      if (!trimmedEndpoint) return 0;
      return repo.removeSubscriptionByEndpoint(trimmedEndpoint);
    },

    async sendPushToUsers(
      userIds: readonly number[],
      payload: WebPushPayload
    ): Promise<WebPushDispatchResult> {
      const uniqueIds = [
        ...new Set(userIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
      ];
      if (uniqueIds.length === 0 || isLiveDbUnavailable()) {
        return { sent: 0, failed: 0, removed: 0 };
      }

      const { publicKey, privateKey, subject } = resolveVapidConfig();
      if (!publicKey || !privateKey) {
        return { sent: 0, failed: 0, removed: 0 };
      }

      try {
        const subscriptions = await repo.listByUserIds(uniqueIds);
        if (subscriptions.length === 0) {
          return { sent: 0, failed: 0, removed: 0 };
        }

        const safeUrl = sanitizeInternalRedirectPath(payload.url) ?? '/';
        const bodyJson = JSON.stringify({
          title: payload.title.trim().slice(0, 160) || 'YNG Apparel',
          body: payload.body.trim().slice(0, 500),
          url: safeUrl,
          tag: payload.tag.trim().slice(0, 128) || 'yng-notification',
        });

        const results = await Promise.allSettled(
          subscriptions.map((sub) =>
            sendNotificationFn(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.p256dh,
                  auth: sub.auth,
                },
              },
              bodyJson,
              {
                TTL: 86400,
                vapidDetails: {
                  subject,
                  publicKey,
                  privateKey,
                },
              }
            )
          )
        );

        let sent = 0;
        let failed = 0;
        let removed = 0;

        for (let i = 0; i < results.length; i += 1) {
          const outcome = results[i]!;
          if (outcome.status === 'fulfilled') {
            sent += 1;
            continue;
          }

          failed += 1;
          const statusCode = extractPushErrorStatusCode(outcome.reason);
          if (statusCode === 404 || statusCode === 410) {
            const staleSub = subscriptions[i]!;
            try {
              const deletedCount = await repo.removeSubscriptionByEndpoint(staleSub.endpoint);
              if (deletedCount > 0) {
                removed += deletedCount;
              }
            } catch (cleanupErr: unknown) {
              console.warn(
                '[WebPushService] Gagal menghapus subscription kedaluwarsa:',
                cleanupErr
              );
            }
          }
        }

        return { sent, failed, removed };
      } catch (err: unknown) {
        console.warn('[WebPushService] Gagal mengirim Web Push:', err);
        return { sent: 0, failed: 0, removed: 0 };
      }
    },
  };
}

export type WebPushService = ReturnType<typeof createWebPushService>;
export type WebPushDispatcher = Pick<WebPushService, 'sendPushToUsers'>;

export const NOOP_WEB_PUSH_SERVICE: WebPushDispatcher = {
  async sendPushToUsers() {
    return { sent: 0, failed: 0, removed: 0 };
  },
};

export const webPushService = createWebPushService();

export default webPushService;
