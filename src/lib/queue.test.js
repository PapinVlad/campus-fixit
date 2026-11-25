import { describe, expect, it } from 'vitest'
import { summariseQueue } from './queue.js'

const NOW = Date.parse('2026-11-24T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

describe('summariseQueue', () => {
  it('counts new and in-progress reports and finds the oldest', () => {
    const summary = summariseQueue(
      [
        { status: 'new', createdAt: NOW - 2 * DAY },
        { status: 'new', createdAt: NOW - 6 * DAY },
        { status: 'in_progress', createdAt: NOW - DAY },
      ],
      NOW,
    )
    expect(summary).toEqual({ newCount: 2, inProgressCount: 1, oldest: '6 days' })
  })

  it('has no oldest for an empty queue', () => {
    expect(summariseQueue([], NOW)).toEqual({ newCount: 0, inProgressCount: 0, oldest: null })
  })
})
