const cacheName = 'mal-shell-__VERSION__'
const shell = __SHELL__
const release = __RELEASE__
const assets = new Set(__ASSETS__)

// A named HTML snapshot and its hashed bundles must all belong to this exact build.
// addAll commits atomically; failed installs leave the working offline shell untouched.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(path => new Request(path, { cache: 'reload' })))
  ))
})

self.addEventListener('message', event => {
  if (event.data?.type === 'MAL_VERSION') event.ports[0]?.postMessage({ release })
  if (event.data?.type === 'MAL_APPLY') event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

// Old pages can still load lazy chunks after *another* tab accepts an update.
// Drop older generations only on a fresh navigation with no surviving old windows.
// Never delete a newer, installing or waiting generation.
async function collectOldCaches(event) {
  const keys = (await caches.keys()).filter(key => key.startsWith('mal-shell-'))
  const older = keys.slice(0, Math.max(0, keys.indexOf(cacheName) - 1))
  if (!older.length) return
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (windows.some(client => client.id !== event.resultingClientId)) return
  await Promise.all(older.map(key => caches.delete(key)))
}

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
    url.pathname === '/version.json' || /^\/(?:api|media)(?:\/|$)/.test(url.pathname)) return

  if (request.mode === 'navigate') {
    event.waitUntil(collectOldCaches(event).catch(() => {}))
    // Serve the activated shell, even offline. The page checks for updates itself.
    event.respondWith(caches.open(cacheName).then(cache => cache.match(shell))
      .then(hit => hit || fetch(request)))
    return
  }
  if (assets.has(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname))
      .then(hit => hit || fetch(request)))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      for (const key of (await caches.keys()).reverse()) {
        if (key === cacheName || !key.startsWith('mal-shell-')) continue
        const hit = await (await caches.open(key)).match(request)
        if (hit) return hit
      }
      return fetch(request)
    })())
  }
})
