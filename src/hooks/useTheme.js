import { useEffect, useSyncExternalStore } from 'react'
import { useMediaQuery } from './useMediaQuery.js'

// Same key and rules as the small script in index.html, which applies the
// theme before the first paint. This hook keeps it up to date afterwards.
export const THEME_KEY = 'campus-fixit-theme'
export const THEMES = ['system', 'light', 'dark']

function readStoredTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    return THEMES.includes(stored) ? stored : 'system'
  } catch {
    return 'system' // storage blocked (private mode on some browsers)
  }
}

// One shared value for the whole app: App applies it, Settings changes it.
// (Two useState copies would drift apart.)
const listeners = new Set()

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setTheme(next) {
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Not saved; nothing else to do.
  }
  listeners.forEach((listener) => listener())
}

// theme: what the user picked ('system' | 'light' | 'dark').
// resolved: what the page shows ('light' | 'dark'), written to
// <html data-theme>, so the CSS needs a single rule per theme.
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readStoredTheme)
  const systemPrefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const resolved = theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    // The browser's own bar (Android status bar, installed app title bar)
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      resolved === 'dark' ? '#11141a' : '#293342',
    )
  }, [resolved])

  return { theme, resolved, setTheme }
}
