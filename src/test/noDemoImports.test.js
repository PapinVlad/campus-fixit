import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Demo mode (tools/demo) must never reach the production build. The build
// starts from src/main.jsx, so no file in src/ may import from tools/.
// (The postbuild check, tools/demo/check-demo-absent.mjs, looks at dist/.)
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return /\.(js|jsx)$/.test(entry.name) ? [full] : []
  })
}

describe('demo mode stays out of the app', () => {
  it('no file in src/ imports from tools/', () => {
    const offenders = sourceFiles('src').filter((file) =>
      /from\s+['"][./]*tools\/|import\(\s*['"][./]*tools\//.test(readFileSync(file, 'utf8')),
    )
    expect(offenders).toEqual([])
  })
})
