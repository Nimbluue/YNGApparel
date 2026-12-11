import { sanitizeInternalRedirectPath, type RegisterPushSubscriptionInputDto } from '@yng/shared';

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIosDevice) {
    return false;
  }

  const navStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  return !navStandalone && !displayModeStandalone;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string | null {
  if (!buffer) return null;
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function serializePushSubscription(
  subscription: PushSubscription
): RegisterPushSubscriptionInputDto | null {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh ?? arrayBufferToBase64Url(subscription.getKey('p256dh'));
  const auth = json.keys?.auth ?? arrayBufferToBase64Url(subscription.getKey('auth'));
  if (!subscription.endpoint || !p256dh || !auth) {
    return null;
  }
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh,
      auth,
    },
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 255) : null,
  };
}

export async function subscribeWebPush(
  publicKey: string
): Promise<RegisterPushSubscriptionInputDto | null> {
  if (!isWebPushSupported() || !publicKey.trim()) {
    return null;
  }

  const registration = await ensurePushServiceWorker();
  if (!registration) {
    return null;
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey.trim()),
    });
  }

  return serializePushSubscription(subscription);
}

export async function unsubscribeWebPush(): Promise<string | null> {
  const existing = await getActivePushSubscription();
  if (!existing) return null;
  const endpoint = existing.endpoint;
  try {
    await existing.unsubscribe();
  } catch {
    // Tetap kembalikan endpoint agar sisi server ikut dibersihkan
  }
  return endpoint;
}

export async function showLocalNotification(options: {
  title: string;
  body: string;
  url: string;
  tag: string;
  onFallbackClick?: (targetPath: string) => void;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }
  if (window.Notification.permission !== 'granted') {
    return;
  }

  const safeUrl = sanitizeInternalRedirectPath(options.url) ?? '/';

  if ('serviceWorker' in navigator) {
    try {
      const registration =
        (await navigator.serviceWorker.getRegistration('/')) ??
        (import.meta.env.PROD ? await navigator.serviceWorker.ready : undefined);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(options.title, {
          body: options.body,
          tag: options.tag,
          icon: '/images/pwa-192x192.png',
          badge: '/images/pwa-192x192.png',
          data: { url: safeUrl },
        });
        return;
      }
    } catch {
      // Fallback ke konstruktor Notification bila SW belum aktif
    }
  }

  try {
    const nativeNotif = new window.Notification(options.title, {
      body: options.body,
      tag: options.tag,
    });
    nativeNotif.onclick = () => {
      window.focus();
      nativeNotif.close();
      options.onFallbackClick?.(safeUrl);
    };
  } catch {
    // Abaikan jika browser memblokir konstruktor Notification langsung (mis. Chrome Mobile)
  }
}
