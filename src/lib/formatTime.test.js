import { describe, expect, it } from 'vitest'
import { formatAge, formatRelativeTime } from './formatTime.js'

const NOW = new Date('2026-11-16T12:00:00').getTime()
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('formatRelativeTime', () => {
  it('says "just now" for the last minute', () => {
    expect(formatRelativeTime(NOW - 20 * 1000, NOW)).toBe('just now')
  })

  it('counts minutes, hours and days', () => {
    expect(formatRelativeTime(NOW - 5 * MINUTE, NOW)).toBe('5 minutes ago')
    expect(formatRelativeTime(NOW - 3 * HOUR, NOW)).toBe('3 hours ago')
    expect(formatRelativeTime(NOW - 1 * DAY, NOW)).toBe('yesterday')
    expect(formatRelativeTime(NOW - 4 * DAY, NOW)).toBe('4 days ago')
  })

  it('shows the date for anything older than a week', () => {
    expect(formatRelativeTime(NOW - 30 * DAY, NOW)).toContain('17 Oct 2026')
  })
})

describe('formatAge', () => {
  it('gives a short and a spoken form', () => {
    expect(formatAge(NOW - 30 * 1000, NOW)).toEqual({ short: '1m', long: '1 minute' })
    expect(formatAge(NOW - 5 * 60 * 60 * 1000, NOW)).toEqual({ short: '5h', long: '5 hours' })
    expect(formatAge(NOW - 6 * DAY, NOW)).toEqual({ short: '6d', long: '6 days' })
  })
})
