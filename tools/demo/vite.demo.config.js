// DEMO MODE ONLY: `npm run demo`. The normal app with fake backend data,
// for report screenshots. Dev server only; there is no demo build.
//
// Two files are swapped when Vite resolves imports:
//   src/lib/supabase.js -> tools/demo/demoSupabase.js (a signed-in demo user)
//   src/sync/api.js     -> tools/demo/demoApi.js      (the tests' fake server)
// Every page address is answered with tools/demo/demo.html, which seeds the
// fake server and then starts src/main.jsx. All UI code is the real one.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import baseConfig from '../../vite.config.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const normalise = (file) => path.resolve(file).replaceAll('\\', '/').toLowerCase()

const SWAPS = new Map([
  [normalise(path.join(root, 'src/lib/supabase.js')), path.join(here, 'demoSupabase.js')],
  [normalise(path.join(root, 'src/sync/api.js')), path.join(here, 'demoApi.js')],
])

function demoMode() {
  return {
    name: 'campus-fixit-demo-mode',
    enforce: 'pre',
    apply: 'serve',
    async resolveId(source, importer, options) {
      if (!importer) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (!resolved) return null
      return SWAPS.get(normalise(resolved.id.split('?')[0])) ?? null
    },
    configureServer(server) {
      // Deep links (/reports/3, /queue) load the demo page, not index.html.
      server.middlewares.use((request, _response, next) => {
        const wantsPage = request.headers.accept?.includes('text/html')
        if (wantsPage && !request.url.startsWith('/tools/demo/photos/')) {
          const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''
          request.url = `/tools/demo/demo.html${query}`
        }
        next()
      })
    },
  }
}

export default mergeConfig(
  baseConfig,
  defineConfig({
    plugins: [demoMode()],
    server: { port: 5174, strictPort: true },
  }),
)
