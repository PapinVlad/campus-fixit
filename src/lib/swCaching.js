// Runtime caching rules for the Workbox service worker (used by vite.config.js).
//
// vite-plugin-pwa copies each `urlPattern` function into sw.js as source
// text, so every function must be self-contained: no imported constants.
// Anything not matched here goes straight to the network.

const DAY = 24 * 60 * 60

export const runtimeCaching = [
  // OpenStreetMap tiles: only the tiles the user has looked at, kept a week.
  // No prefetching of areas (OSM tile usage policy).
  {
    urlPattern: ({ url }) => url.hostname === 'tile.openstreetmap.org',
    handler: 'CacheFirst',
    options: {
      cacheName: 'osm-tiles',
      expiration: { maxEntries: 500, maxAgeSeconds: 7 * DAY },
      // Tiles are cross-origin images: an opaque response has status 0.
      cacheableResponse: { statuses: [0, 200] },
    },
  },

  // Public or signed photo links: a photo file never changes for its path.
  {
    urlPattern: ({ url }) =>
      url.hostname.endsWith('.supabase.co') &&
      /^\/storage\/v1\/object\/(public|sign)\//.test(url.pathname),
    handler: 'StaleWhileRevalidate',
    options: {
      cacheName: 'photos',
      expiration: { maxEntries: 60, maxAgeSeconds: 30 * DAY },
      cacheableResponse: { statuses: [0, 200] },
    },
  },

  // Everything else at Supabase: data, sign-in, private photo downloads.
  // Never cached: the Dexie outbox is the offline copy, and a cached private
  // answer would outlive sign-out.
  {
    urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'),
    handler: 'NetworkOnly',
  },
]
