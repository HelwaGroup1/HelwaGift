const CACHE_VERSION = 'v7';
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

// Install: simpan aset statis dengan toleransi error per item
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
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
    })
  );
  self.skipWaiting();
});

// Activate: aktifkan navigation preload & bersihkan cache versi lama
self.addEventListener('activate', (event) => {
  const validCaches = [STATIC_CACHE, RUNTIME_CACHE];
  event.waitUntil((async () => {
    if (self.registration && self.registration.navigationPreload) {
      try {
        await self.registration.navigationPreload.enable();
      } catch (_) {}
    }

    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => !validCaches.includes(key))
        .map((key) => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

// Izinkan halaman memicu aktivasi SW baru atau pembersihan runtime cache
self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'CLEAR_RUNTIME_CACHE') {
    event.waitUntil(caches.delete(RUNTIME_CACHE));
  }
});

async function trimCache_(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

function fetchWithTimeout_(request, timeoutMs) {
  if (typeof AbortController === 'undefined') {
    return fetch(request);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

function matchCachedPage_(request, url) {
  const cleanUrl = new URL(url.href);
  cleanUrl.search = '';

  return caches.match(cleanUrl.toString(), { ignoreSearch: true })
    .then((hit) => hit || caches.match(request, { ignoreSearch: true }))
    .then((hit) => hit || caches.match(url.pathname, { ignoreSearch: true }))
    .then((hit) => {
      if (hit) return hit;
      const file = url.pathname.split('/').pop() || '';
      if (file) return caches.match(`./${file}`, { ignoreSearch: true });
      return null;
    });
}

function isDynamicRequest_(url) {
  return (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('googleusercontent.com') ||
    url.searchParams.has('action') ||
    url.searchParams.has('token')
  );
}

function isCacheableHtmlResponse_(response) {
  if (!response || !response.ok) return false;
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (isDynamicRequest_(url)) return;

  // Navigasi halaman (HTML): Network First (dengan preload & timeout) -> fallback cache
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        const response = preload || await fetchWithTimeout_(request, NAV_TIMEOUT_MS);

        if (url.origin === self.location.origin && isCacheableHtmlResponse_(response)) {
          const copy = response.clone();
          const cacheKey = `${url.origin}${url.pathname}`;
          event.waitUntil(
            caches.open(RUNTIME_CACHE)
              .then((cache) => cache.put(cacheKey, copy))
              .then(() => trimCache_(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES))
              .catch(() => {})
          );
        }
        return response;
      } catch (_) {
        const cachedPage = await matchCachedPage_(request, url);
        if (cachedPage) return cachedPage;

        if (url.pathname.endsWith('loginpwa.html')) {
          return (await caches.match('./loginpwa.html', { ignoreSearch: true })) ||
            (await caches.match('./index.html', { ignoreSearch: true }));
        }
        return (await caches.match('./index.html', { ignoreSearch: true })) ||
          new Response('Offline — halaman belum tersedia di cache.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  // Aset same-origin (CSS, JS, gambar, font): Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true });

      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(
              caches.open(RUNTIME_CACHE)
                .then((cache) => cache.put(request, copy))
                .then(() => trimCache_(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES))
                .catch(() => {})
            );
          }
          return response;
        })
        .catch(() => cached);

      if (cached) {
        event.waitUntil(networkFetch.catch(() => {}));
        return cached;
      }

      const fresh = await networkFetch;
      return fresh || new Response('Resource tidak tersedia.', {
        status: 504,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
  }
});
