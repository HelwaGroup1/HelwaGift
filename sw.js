const CACHE_VERSION = 'v6';
const STATIC_CACHE = `helwa-pwa-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `helwa-pwa-runtime-${CACHE_VERSION}`;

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

// Activate: bersihkan cache versi lama
self.addEventListener('activate', (event) => {
  const validCaches = [STATIC_CACHE, RUNTIME_CACHE];
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !validCaches.includes(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Izinkan halaman memicu aktivasi SW baru secara manual
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function matchCachedPage_(request, url) {
  return caches.match(request, { ignoreSearch: true })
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (isDynamicRequest_(url)) return;

  // Navigasi halaman (HTML): Network First -> fallback ke halaman cache / loginpwa / index
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && url.origin === self.location.origin) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(RUNTIME_CACHE)
                .then((cache) => cache.put(request, copy))
                .catch(() => {})
            );
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await matchCachedPage_(request, url);
          if (cachedPage) return cachedPage;
          if (url.pathname.endsWith('loginpwa.html')) {
            return (await caches.match('./loginpwa.html', { ignoreSearch: true })) ||
              (await caches.match('./index.html', { ignoreSearch: true }));
          }
          return (await caches.match('./index.html', { ignoreSearch: true })) || Response.error();
        })
    );
    return;
  }

  // Aset same-origin (CSS, JS, gambar, font): Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const copy = response.clone();
              event.waitUntil(
                caches.open(RUNTIME_CACHE)
                  .then((cache) => cache.put(request, copy))
                  .catch(() => {})
              );
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkFetch;
      })
    );
  }
});
