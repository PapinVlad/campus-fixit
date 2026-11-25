// Short vibrations as tactile feedback (Android Chrome). iOS Safari and
// desktop browsers have no navigator.vibrate: then nothing happens.
// The patterns are kept tiny so they feel like a "click", not an alert.
export const HAPTICS = {
  shutter: 15,
  statusChange: [10, 40, 10],
}

export function vibrate(pattern) {
  if (typeof navigator.vibrate !== 'function') return false
  try {
    return navigator.vibrate(pattern)
  } catch {
    return false // some browsers throw when called without a user gesture
  }
}
