/* HairCycle Life service worker — offers offline support and faster loads.
   Strategy: network-first for page navigations (with cached fallback),
   stale-while-revalidate for same-origin static assets (fonts, CSS, JS,
   icons): answer from cache immediately, refresh the cache in background. */
// Bump this name whenever the app shell changes. The activate step deletes
// every older cache, so returning visitors always get the current bundle while
// still keeping the offline fallback from the new version.
const CACHE = 'haircycle-life-v4'
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/favicon.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((cache) => cache.put('./index.html', copy))
          return res
        })
        .catch(() => caches.match('./index.html')),
    )
    return
  }

  // Stale-while-revalidate: serve the cached copy immediately (fast, works
  // offline) and revalidate in the background so assets never stay stale
  // until the next cache bump. No cache? Fall through to the network.
  event.respondWith((async () => {
    const cached = await caches.match(request)
    const network = fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return res
      })
      .catch(() => null)
    if (cached) {
      // Keep the fetch event alive until the background refresh settles.
      event.waitUntil(network)
      return cached
    }
    const res = await network
    if (res) return res
    // Offline and not cached: surface a normal network error.
    throw new TypeError(`Offline and not cached: ${request.url}`)
  })())
})
