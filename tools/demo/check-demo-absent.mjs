// Runs after every `npm run build` (the "postbuild" script), locally, in CI
// and on Vercel. Fails the build if any demo-mode code reached dist/.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const MARKERS = ['CAMPUS_FIXIT_DEMO_MODE', 'fakeSyncServer', 'demo-reporter', 'campus-fixit-demo-mode']
const TEXT_FILES = /\.(js|mjs|css|html|webmanifest|json|map)$/

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name)
      return entry.isDirectory() ? listFiles(full) : [full]
    }),
  )
  return files.flat()
}

const files = (await listFiles('dist')).filter((file) => TEXT_FILES.test(file))
const leaks = []
for (const file of files) {
  const text = await readFile(file, 'utf8')
  for (const marker of MARKERS) if (text.includes(marker)) leaks.push(`${file}: ${marker}`)
}

if (leaks.length > 0) {
  console.error('Demo-mode code found in the production build:\n' + leaks.join('\n'))
  process.exit(1)
}
console.log(`Demo check: ${files.length} files in dist/, no demo-mode code.`)
