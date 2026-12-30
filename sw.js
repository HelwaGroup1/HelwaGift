const CACHE_VERSION = 'v8';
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
