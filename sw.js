const CACHE_NAME = 'pct-v1.0.7-live';
const CORE_ASSETS = [
  './',
  './index.html',
  './download.html',
  './survey.html',
  './mobile.css',
  './config.js',
  './catalog-seed.js',
  './knowledge-seed.js',
  './shared.js',
  './mobile.js',
  './vendor/qrcode.js',
  './manifest.webmanifest',
  './assets/qr-payment.jpg',
  './assets/qr-line-oa.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return; // Don't cache Apps Script API calls
  event.respondWith(
    fetch(event.request)
      .then(res => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
