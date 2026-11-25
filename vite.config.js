import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { runtimeCaching } from './src/lib/swCaching.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A new version waits until the user taps "Reload" (UpdatePrompt), so a
      // half-filled form is never lost to a sudden reload.
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'logo.svg', 'apple-touch-icon-180x180.png'],
      workbox: {
        // The app shell: everything the build produced.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // Offline, every in-app address opens the cached shell; the screens
        // then read IndexedDB and the banner says "You're offline".
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching,
      },
      manifest: {
        id: '/',
        name: 'Campus FixIt',
        short_name: 'FixIt',
        description:
          'Report faults on the UWS campus with a photo, location and camera direction. Works offline.',
        lang: 'en-GB',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#293342',
        background_color: '#f3f4f5',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    // Each worker loads jsdom and Leaflet; two keep the run within ~1 GB.
    maxWorkers: 2,
  },
})
