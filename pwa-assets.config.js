import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Run `npm run generate-pwa-assets` after changing public/logo.svg.
// The generated PNGs are committed, so the Vercel build needs no image tooling.
const BRAND_NAVY = '#293342'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    // Maskable and Apple icons get cropped by the OS, so they need padding
    // filled with the logo's own background colour instead of white.
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: BRAND_NAVY },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: BRAND_NAVY },
    },
  },
  images: ['public/logo.svg'],
})
