import type { Locale } from '../context/LanguageContext';

export const NOTIFICATION_POLL_INTERVAL_MS = 15_000;
const MAX_LOCAL_BASELINE_KEY_PREFIX = 'yng_notif_last_seen_at_';
const BROWSER_NOTIF_ENABLED_PREFIX = 'yng_browser_notif_enabled_';

export type BrowserNotificationPermissionState = NotificationPermission | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (!isBrowserNotificationSupported()) {
    return 'unsupported';
  }
  try {
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export function readBrowserNotificationOptIn(userUuid: string): boolean {
  if (typeof window === 'undefined' || !userUuid) return false;
  try {
    return window.localStorage.getItem(`${BROWSER_NOTIF_ENABLED_PREFIX}${userUuid}`) === 'true';
  } catch {
    return false;
  }
}

export function saveBrowserNotificationOptIn(userUuid: string, enabled: boolean): void {
  if (typeof window === 'undefined' || !userUuid) return;
  try {
    window.localStorage.setItem(
      `${BROWSER_NOTIF_ENABLED_PREFIX}${userUuid}`,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Abaikan jika storage diblokir
  }
}

export function readNotificationBaselineMs(userUuid: string): number | null {
  if (typeof window === 'undefined' || !userUuid) return null;
  try {
    const raw = window.localStorage.getItem(`${MAX_LOCAL_BASELINE_KEY_PREFIX}${userUuid}`);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveNotificationBaselineMs(userUuid: string, timestampMs: number): void {
  if (typeof window === 'undefined' || !userUuid || !Number.isFinite(timestampMs)) return;
  try {
    window.localStorage.setItem(
      `${MAX_LOCAL_BASELINE_KEY_PREFIX}${userUuid}`,
      String(Math.round(timestampMs))
    );
  } catch {
    // Abaikan jika storage diblokir
  }
}

export function formatRelativeNotificationTime(isoString: string, locale: Locale = 'id'): string {
  const date = new Date(isoString);
  const timeMs = date.getTime();
  if (Number.isNaN(timeMs)) return '—';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timeMs) / 1000));
  if (diffSeconds < 60) {
    return locale === 'en' ? 'Just now' : 'Baru saja';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return locale === 'en' ? `${diffMinutes}m ago` : `${diffMinutes} mnt lalu`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return locale === 'en' ? `${diffHours}h ago` : `${diffHours} jam lalu`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return locale === 'en' ? `${diffDays}d ago` : `${diffDays} hari lalu`;
  }

  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
  }).format(date);
}
