// DEMO MODE ONLY: the entry of tools/demo/demo.html, served by
// `npm run demo` (vite.demo.config.js). Never part of `npm run build`;
// tools/demo/check-demo-absent.mjs fails the build if it ever is.
import { seedDemo } from './seed.js'

if (!import.meta.env.DEV) {
  throw new Error('CAMPUS_FIXIT_DEMO_MODE must never run outside the dev server.')
}

// ?role=reporter | ?role=estates picks the signed-in demo user; it is kept
// for the rest of the tab, so in-app navigation keeps the same role.
const role = new URLSearchParams(window.location.search).get('role')
if (role === 'reporter' || role === 'estates') sessionStorage.setItem('demo-role', role)

// ?theme=light | ?theme=dark for screenshots (same key as Settings).
const theme = new URLSearchParams(window.location.search).get('theme')
if (theme === 'light' || theme === 'dark') {
  localStorage.setItem('campus-fixit-theme', theme)
  document.documentElement.dataset.theme = theme
}

await seedDemo()
await import('../../src/main.jsx')
