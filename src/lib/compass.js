// Pure maths for the compass heading and the camera tilt. No React, no browser APIs.

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

// Keeps an angle inside 0–359.99.
function normalise(degrees) {
  return ((degrees % 360) + 360) % 360
}

// alpha counts anticlockwise from north, a compass counts clockwise,
// so heading = 360 − alpha. screenAngle (0, 90, 180, 270) is added because
// alpha is measured for the phone held in portrait.
export function headingFromAlpha(alpha, screenAngle = 0) {
  return normalise(360 - alpha + screenAngle)
}

// beta is 0 with the phone flat on a table and 90 with it upright.
// Tilt is measured from upright: 0 = camera level, + = pointing up, − = down.
export function tiltFromBeta(beta) {
  return Math.max(-90, Math.min(90, beta - 90))
}

// Low-pass filter: move only `factor` of the way to the new reading,
// so sensor noise does not make the number jump.
export function smoothValue(previous, next, factor) {
  if (previous === null) return next
  return previous + (next - previous) * factor
}

// The same filter for a compass angle. It goes the short way round the
// circle: from 350° to 10° is +20°, not −340°.
export function smoothAngle(previous, next, factor) {
  if (previous === null) return next
  const difference = ((next - previous + 540) % 360) - 180
  return normalise(previous + difference * factor)
}

// 0 → "N", 47 → "NE", 200 → "S". Each point covers 45°.
export function compassPoint(heading) {
  return COMPASS_POINTS[Math.round(normalise(heading) / 45) % 8]
}

// 47.3 → "NE 47°"
export function formatHeading(heading) {
  return `${compassPoint(heading)} ${Math.round(normalise(heading)) % 360}°`
}

// −12.4 → "12° down", 0.2 → "Level"
export function formatTilt(tilt) {
  const degrees = Math.round(tilt)
  if (degrees === 0) return 'Level'
  return `${Math.abs(degrees)}° ${degrees > 0 ? 'up' : 'down'}`
}
