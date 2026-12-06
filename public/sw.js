/* Etkinlik Yönetim Sistemi — minimal service worker (PWA kurulumu + çevrimdışı sayfa önbelleği). */
const CACHE_NAME = 'ku-activity-v1';
const NETWORK_ONLY_PREFIXES = ['/api/', '/admin', '/staff', '/student', '/login', '/profil', '/kayitlarim', '/qr'];

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Eski önbellekleri (önceki uygulamanın sürümleri dahil) temizle.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (NETWORK_ONLY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(fetch(request, { credentials: 'include', cache: 'no-store' }));
    return;
  }

  event.respondWith(
    fetch(request, { credentials: 'include' })
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) || Response.error())
  );
});
