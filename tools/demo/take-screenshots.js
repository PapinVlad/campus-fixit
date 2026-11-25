// DEMO MODE ONLY. Report screenshots, run through the Playwright MCP tool
// (browser_run_code with this file) while `npm run demo` is running.
// Output: docs/screenshots/s5-<width>-<theme>-<role>-<screen>.png
// Report ids follow the demo data order: 6 = fire-exit sign (resolved),
// 7 = bike rack (resolved, before/after), 2 = paving (in progress).
async (page) => {
  const BASE = 'http://localhost:5174'
  const VIEWPORTS = [
    { width: 390, height: 844 },
    { width: 820, height: 1180 },
  ]
  const THEMES = ['light', 'dark']
  const SHOTS = [
    { role: 'reporter', name: 'map', path: '/' },
    { role: 'reporter', name: 'list', path: '/reports' },
    { role: 'reporter', name: 'detail', path: '/reports/7' },
    { role: 'reporter', name: 'form', path: '/capture', upload: true },
    { role: 'reporter', name: 'settings', path: '/settings' },
    { role: 'estates', name: 'queue', path: '/queue' },
    { role: 'estates', name: 'detail-actions', path: '/reports/2', scrollTo: 'Estates actions' },
    { role: 'reporter', name: 'auth', path: '/settings', signOut: true },
  ]
  const saved = []

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const theme of THEMES) {
      for (const shot of SHOTS) {
        await page.goto(`${BASE}${shot.path}?role=${shot.role}&theme=${theme}`)
        await page.waitForTimeout(2200) // seed + sync + map tiles
        if (shot.upload) {
          const upload = page.getByRole('button', { name: /Upload a photo instead/ })
          if (await upload.count()) await upload.click()
          await page.waitForTimeout(500)
        }
        if (shot.scrollTo) {
          await page.getByRole('heading', { name: shot.scrollTo }).scrollIntoViewIfNeeded()
          await page.evaluate(() => window.scrollBy(0, 200))
          await page.waitForTimeout(300)
        }
        if (shot.signOut) {
          await page.getByRole('button', { name: /Sign out/ }).first().click()
          await page.waitForTimeout(500)
          const confirm = page.getByRole('button', { name: /^Sign out$/ })
          if (await confirm.count()) await confirm.last().click()
          await page.waitForTimeout(800)
        }
        const file = `docs/screenshots/s5-${viewport.width}-${theme}-${shot.role}-${shot.name}.png`
        await page.screenshot({ path: file })
        saved.push(file)
      }
    }
  }
  return saved
}
