import { describe, expect, it } from 'vitest'
import { runtimeCaching } from './swCaching.js'

// Workbox uses the first rule whose urlPattern matches, like this helper.
function ruleFor(href) {
  const url = new URL(href)
  return runtimeCaching.find((rule) => rule.urlPattern({ url }))
}

const SUPABASE = 'https://abcdefgh.supabase.co'

describe('service worker caching rules', () => {
  it('keeps OpenStreetMap tiles in a limited cache', () => {
    const rule = ruleFor('https://tile.openstreetmap.org/17/63999/40800.png')
    expect(rule.handler).toBe('CacheFirst')
    expect(rule.options.cacheName).toBe('osm-tiles')
    expect(rule.options.expiration.maxEntries).toBeGreaterThan(0)
    expect(rule.options.expiration.maxAgeSeconds).toBeGreaterThan(0)
  })

  it('never caches Supabase data or sign-in requests', () => {
    expect(ruleFor(`${SUPABASE}/rest/v1/reports?select=*`).handler).toBe('NetworkOnly')
    expect(ruleFor(`${SUPABASE}/auth/v1/token?grant_type=refresh_token`).handler).toBe('NetworkOnly')
  })

  it('never caches private photo downloads', () => {
    const rule = ruleFor(`${SUPABASE}/storage/v1/object/authenticated/report-photos/a/b.jpg`)
    expect(rule.handler).toBe('NetworkOnly')
  })

  it('keeps public and signed photo links with stale-while-revalidate', () => {
    for (const kind of ['public', 'sign']) {
      const rule = ruleFor(`${SUPABASE}/storage/v1/object/${kind}/report-photos/a/b.jpg`)
      expect(rule.handler).toBe('StaleWhileRevalidate')
      expect(rule.options.cacheName).toBe('photos')
    }
  })

  it('leaves the app’s own files and other hosts to the precache and the network', () => {
    expect(ruleFor('https://campus-fixit-pink.vercel.app/assets/index.js')).toBeUndefined()
    expect(ruleFor('https://example.com/picture.png')).toBeUndefined()
  })

  it('uses self-contained patterns (they are copied into sw.js as text)', () => {
    for (const rule of runtimeCaching) {
      // Run the source text on its own, as the service worker will.
      const copy = new Function(`return (${rule.urlPattern.toString()})`)()
      expect(typeof copy({ url: new URL('https://tile.openstreetmap.org/1/1/1.png') })).toBe('boolean')
    }
  })
})
