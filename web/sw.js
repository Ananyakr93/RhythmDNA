const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `rhythmdna-${encodeURIComponent(SCOPE.pathname)}-`;
const CACHE = `${CACHE_PREFIX}10`;
const REQUIRED = ['./', './index.html'];
const OPTIONAL = ['./icon.svg', './manifest.webmanifest', './src/worklet.mjs', './src/dsp.mjs'];

async function cacheWithRetry(cache, path, required) {
  const url = new URL(path, SCOPE).href;
  for (let i = 0; i < 4; i++) {
    try {
      const response = await fetch(url, {cache: 'reload'});
      if (!response.ok) throw Error(response.status);
      await cache.put(url, response);
      return;
    } catch (e) {
      if (i === 3 && required) throw e;
      await new Promise(r => setTimeout(r, 150 * (i + 1)));
    }
  }
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const path of REQUIRED) await cacheWithRetry(cache, path, true);
    for (const path of OPTIONAL) await cacheWithRetry(cache, path, false);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k =>
    (k.startsWith(CACHE_PREFIX) && k !== CACHE) || (SCOPE.pathname === '/' && /^rhythmdna-local-\d+$/.test(k))
  ).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const root = SCOPE.pathname;
  if (event.request.mode === 'navigate' && (url.pathname === root || url.pathname === `${root}index.html`)) {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(CACHE)).match(SCOPE.href)));
    return;
  }
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(hit => hit || fetch(event.request)));
});
