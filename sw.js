const CACHE_VERSION = 'v11';
const STATIC_CACHE = `helwa-pwa-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `helwa-pwa-runtime-${CACHE_VERSION}`;
const MAX_RUNTIME_ENTRIES = 60;
const NAV_TIMEOUT_MS = 6000;

const STATIC_ASSETS = [
  './',
  './index.html',
  './loginpwa.html',
  './dashboardpwa.html',
  './mutasipwa.html',
  './aruskaspwa.html',
  './labarugipwa.html',
  './neracapwa.html',
  './useraddpwa.html',
  './brandlogopwa.html',
  './helwa-nav.js',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await Promise.all(
      STATIC_ASSETS.map(async (asset) => {
        try {
          const response = await fetch(asset, { cache: 'no-cache' });
          if (response && response.ok) {
            await cache.put(asset, response);
          }
        } catch (err) {
          console.warn('[SW] Gagal pre-cache:', asset, err);
        }
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k !== STATIC_CACHE && k !== RUNTIME_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function trimCache_(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((req) => cache.delete(req)));
}

async function fetchWithTimeout_(request, timeoutMs, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // Jangan cache panggilan Apps Script / API dinamis
  if (url.hostname.includes('script.google.com') || url.searchParams.has('action')) {
    return;
  }

  // Navigasi halaman: Network-first dengan timeout, fallback ke cache
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetchWithTimeout_(request, NAV_TIMEOUT_MS, { cache: 'no-cache' });
        if (fresh && fresh.ok && isSameOrigin) {
          const cache = await caches.open(RUNTIME_CACHE);
          await cache.put(request, fresh.clone());
          trimCache_(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
        }
        return fresh;
      } catch (_) {
        const cached =
          (await caches.match(request)) ||
          (await caches.match(request, { ignoreSearch: true })) ||
          (await caches.match('./index.html'));
        return cached || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
      }
    })());
    return;
  }

  // Script navigasi (helwa-nav.js): Network-first agar update menu langsung masuk
  if (isSameOrigin && url.pathname.endsWith('/helwa-nav.js')) {
    event.respondWith((async () => {
      try {
        const fresh = await fetchWithTimeout_(request, NAV_TIMEOUT_MS, { cache: 'no-cache' });
        if (fresh && fresh.ok) {
          const cache = await caches.open(RUNTIME_CACHE);
          await cache.put(request, fresh.clone());
        }
        return fresh;
      } catch (_) {
        const cached = await caches.match(request, { ignoreSearch: true });
        return cached || new Response('', { status: 503, statusText: 'Service Unavailable' });
      }
    })());
    return;
  }

  // Aset statis same-origin: Cache-first + update latar belakang
  if (isSameOrigin) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      const networkPromise = fetch(request)
        .then(async (res) => {
          if (res && res.ok) {
            const cache = await caches.open(RUNTIME_CACHE);
            await cache.put(request, res.clone());
            trimCache_(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
          }
          return res;
        })
        .catch(() => null);

      return cached || (await networkPromise) || new Response('', { status: 503, statusText: 'Service Unavailable' });
    })());
  }
});
