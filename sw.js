// Service worker: lets the app work offline after the first visit
const CACHE = 'chef-menu-v2';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'js/app.js', 'js/store.js', 'js/calc.js', 'js/docs.js', 'js/utils.js', 'js/icons.js',
  'vendor/docx.umd.js', 'vendor/html2pdf.bundle.min.js',
  'assets/logo.png', 'assets/hero.jpg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/heebo-hebrew-300-normal.woff2', 'fonts/heebo-hebrew-400-normal.woff2',
  'fonts/heebo-hebrew-500-normal.woff2', 'fonts/heebo-hebrew-700-normal.woff2',
  'fonts/heebo-latin-300-normal.woff2', 'fonts/heebo-latin-400-normal.woff2',
  'fonts/heebo-latin-500-normal.woff2', 'fonts/heebo-latin-700-normal.woff2',
  'fonts/frank-ruhl-libre-hebrew-500-normal.woff2', 'fonts/frank-ruhl-libre-hebrew-700-normal.woff2',
  'fonts/frank-ruhl-libre-latin-500-normal.woff2', 'fonts/frank-ruhl-libre-latin-700-normal.woff2',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// Network first (so updates arrive), cache as fallback when offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
