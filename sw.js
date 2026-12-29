const CACHE_NAME = 'pct-v4.0.2-fast';

// Fast critical shell (precached immediately on install)
const SHELL_ASSETS = [
  './',
  './index.html',
  './admin.html',
  './mobile.css',
  './admin.css',
  './config.js',
  './i18n.js',
  './db.js',
  './catalog-seed.js',
  './shared.js',
  './mobile.js',
  './admin.js',
  './vendor/qrcode.js',
  './vendor/pct-export.js',
  './manifest.webmanifest',
  './assets/qr-payment.jpg',
  './assets/qr-line-oa.png',
  './assets/icon-192.png'
];

// Heavy / secondary assets warmed asynchronously in background
const DEFERRED_ASSETS = [
  './knowledge-seed.js',
  './product-specs-seed.js',
  './download.html',
  './survey.html',
  './assets/icon-512.png',
  './assets/free-pkg-air.jpg',
  './assets/free-pkg-washer.jpg',
  './assets/products/ac-pro-eco.jpg',
  './assets/products/ac-gentleair.jpg',
  './assets/products/fridge-cross-510l.jpg',
  './assets/products/fridge-sbs-635l.jpg',
  './assets/products/washer-front.jpg',
  './assets/products/tv-vesa.jpg',
  './assets/products/vacuum-omni.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(SHELL_ASSETS);
      // Warm heavy assets in background without blocking activation
      Promise.allSettled(DEFERRED_ASSETS.map(u => cache.add(u))).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

// Stale-While-Revalidate for instant (<10ms) loads + silent background updates
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(event.request, { ignoreSearch: false }) || await cache.match(url.pathname);
      const networkFetch = fetch(event.request).then(res => {
        if (res && res.ok) cache.put(event.request, res.clone());
        return res;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
