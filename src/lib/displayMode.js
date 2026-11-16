// True when the app runs as an installed PWA: its own window, no address bar.
// The manifest asks for `display: standalone`, and the browser reports the
// mode it actually uses through this media query.
export function isStandalone() {
  // iOS Safari uses its own flag for home-screen apps.
  if (navigator.standalone === true) return true
  // matchMedia is missing in very old browsers (and in the test environment).
  if (typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(display-mode: standalone)').matches
}
