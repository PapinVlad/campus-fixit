import { afterEach, describe, expect, it, vi } from 'vitest'
import { HAPTICS, vibrate } from './haptics.js'

afterEach(() => {
  delete navigator.vibrate
})

describe('vibrate', () => {
  it('does nothing when the browser cannot vibrate (iOS, desktop)', () => {
    expect(vibrate(HAPTICS.shutter)).toBe(false)
  })

  it('passes the pattern to navigator.vibrate', () => {
    navigator.vibrate = vi.fn(() => true)
    expect(vibrate(HAPTICS.statusChange)).toBe(true)
    expect(navigator.vibrate).toHaveBeenCalledWith([10, 40, 10])
  })

  it('swallows an error from the browser', () => {
    navigator.vibrate = vi.fn(() => {
      throw new Error('not allowed')
    })
    expect(vibrate(15)).toBe(false)
  })
})
