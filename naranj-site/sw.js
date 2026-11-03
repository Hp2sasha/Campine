/* =========================================================
   باغ نارنج — Service Worker
   پیش‌کش صفحات و دارایی‌ها، پاسخ آفلاین و کش «اول شبکه»
   ========================================================= */
const VERSION = 'naranj-v1';
const CORE = [
  './',
  './index.html',
  './menu.html',
  './gallery.html',
  './about.html',
  './contact.html',
  './downloads.html',
  './careers.html',
  './components.html',
  './panel.html',
  './404.html',
  './offline.html',
  './assets/css/style.css',
  './assets/js/theme.js',
  './assets/js/main.js',
  './assets/js/enhance.js',
  './assets/js/lenis.min.js',
  './assets/img/hero.webp',
  './assets/img/favicon.svg',
  './assets/img/apple-touch-icon.png',
  './assets/fonts/vazirmatn-arabic-400-normal.woff2',
  './assets/fonts/lalezar-arabic-400-normal.woff2',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(CORE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // صفحات: شبکه اول، آفلاین از کش
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./offline.html')))
    );
    return;
  }

  // دارایی‌ها: کش اول، بعد شبکه
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
