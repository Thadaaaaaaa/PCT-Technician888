const CACHE_NAME = 'pct-v3.8.3-live';
const CORE_ASSETS = [
  './',
  './index.html',
  './admin.html',
  './download.html',
  './survey.html',
  './mobile.css',
  './admin.css',
  './config.js',
  './i18n.js',
  './db.js',
  './catalog-seed.js',
  './knowledge-seed.js',
  './product-specs-seed.js',
  './shared.js',
  './mobile.js',
  './admin.js',
  './vendor/qrcode.js',
  './vendor/pct-export.js',
  './manifest.webmanifest',
  './assets/qr-payment.jpg',
  './assets/qr-line-oa.png',
  './assets/icon-192.png',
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
  if (url.origin !== location.origin) return;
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
