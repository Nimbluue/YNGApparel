/* global self, fetch, URL, Response, clients */

const OFFLINE_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Sedang Offline — YNG Apparel</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        font-family: system-ui, -apple-system, sans-serif;
        background: #ffffff;
        color: #111111;
      }
      main {
        max-width: 420px;
        border: 1px solid #e5e5e5;
        border-radius: 4px;
        padding: 24px;
        background: #f5f5f5;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 18px;
      }
      p {
        margin: 0;
        font-size: 14px;
        line-height: 1.5;
        color: #666666;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Koneksi internet terputus</h1>
      <p>Pastikan perangkat Anda terhubung ke internet lalu muat ulang halaman YNG Apparel.</p>
    </main>
  </body>
</html>`;

function sanitizeNotificationUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('\\') || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/';
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin !== self.location.origin || !parsed.pathname.startsWith('/')) {
      return '/';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname === '/graphql' ||
    url.pathname.startsWith('/graphql/') ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  event.respondWith(
    fetch(request).catch(() => {
      if (request.mode === 'navigate') {
        return new Response(OFFLINE_HTML, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      return Response.error();
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 160)
      : 'YNG Apparel';
  const body =
    typeof payload.body === 'string' && payload.body.trim()
      ? payload.body.trim().slice(0, 500)
      : 'Ada pembaruan terbaru untuk pesanan Anda.';
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim().slice(0, 128)
      : 'yng-notification';
  const safeUrl = sanitizeNotificationUrl(payload.url);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: false,
      icon: '/images/pwa-192x192.png',
      badge: '/images/pwa-192x192.png',
      data: { url: safeUrl },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetPath = sanitizeNotificationUrl(rawUrl);
  const targetAbsoluteUrl = new URL(targetPath, self.location.origin).toString();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (!client.url || !client.url.startsWith(self.location.origin)) {
          continue;
        }
        if ('navigate' in client && typeof client.navigate === 'function') {
          try {
            await client.navigate(targetAbsoluteUrl);
          } catch {
            // Lanjutkan fokus tab jika navigasi tidak diizinkan oleh browser
          }
        }
        if ('focus' in client && typeof client.focus === 'function') {
          return client.focus();
        }
      }
      return clients.openWindow(targetAbsoluteUrl);
    })
  );
});
