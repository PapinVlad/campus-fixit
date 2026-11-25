const relativeFormat = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' })
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const clockFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'medium',
})

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// "5 minutes ago", "yesterday", "3 days ago"; older than a week → the date.
export function formatRelativeTime(timestamp, now = Date.now()) {
  const elapsed = now - timestamp

  if (elapsed < MINUTE) return 'just now'
  if (elapsed < HOUR) return relativeFormat.format(-Math.floor(elapsed / MINUTE), 'minute')
  if (elapsed < DAY) return relativeFormat.format(-Math.floor(elapsed / HOUR), 'hour')
  if (elapsed < 7 * DAY) return relativeFormat.format(-Math.floor(elapsed / DAY), 'day')
  return dateTimeFormat.format(timestamp)
}

// "16 Nov 2026, 14:05:09" — with seconds, for the camera clock
export function formatClock(timestamp) {
  return clockFormat.format(timestamp)
}

// "16 Nov 2026, 14:05"
export function formatDateTime(timestamp) {
  return dateTimeFormat.format(timestamp)
}

// How long a report has been waiting, for the Queue's age column.
// short: "12m", "5h", "6d"; long: "12 minutes", "5 hours", "6 days" (read out).
export function formatAge(timestamp, now = Date.now()) {
  const elapsed = Math.max(0, now - timestamp)
  let value
  let unit
  if (elapsed < HOUR) {
    value = Math.max(1, Math.floor(elapsed / MINUTE))
    unit = 'minute'
  } else if (elapsed < DAY) {
    value = Math.floor(elapsed / HOUR)
    unit = 'hour'
  } else {
    value = Math.floor(elapsed / DAY)
    unit = 'day'
  }
  return { short: `${value}${unit[0]}`, long: `${value} ${unit}${value === 1 ? '' : 's'}` }
}
