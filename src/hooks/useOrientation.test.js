import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOrientation } from './useOrientation.js'

// jsdom has no DeviceOrientationEvent, so the tests bring a minimal one.
class FakeOrientationEvent extends Event {
  constructor(type, values) {
    super(type)
    Object.assign(this, values)
  }
}

function fire(type, values) {
  act(() => {
    // Step past the 100 ms render throttle so every reading is shown.
    vi.advanceTimersByTime(150)
    window.dispatchEvent(new FakeOrientationEvent(type, { alpha: null, gamma: 0, ...values }))
  })
}

async function requestOrientation() {
  const hook = renderHook(() => useOrientation())
  await act(() => hook.result.current.request())
  return hook
}

beforeEach(() => {
  vi.useFakeTimers()
  window.DeviceOrientationEvent = FakeOrientationEvent
})

afterEach(() => {
  vi.useRealTimers()
  delete window.DeviceOrientationEvent
})

describe('useOrientation', () => {
  it('reports "unavailable" when the browser has no orientation events', async () => {
    delete window.DeviceOrientationEvent

    const { result } = await requestOrientation()

    expect(result.current.status).toBe('unavailable')
  })

  it('turns an absolute reading into a heading and a tilt', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientationabsolute', { alpha: 313, beta: 78, absolute: true })

    expect(result.current.status).toBe('granted')
    expect(result.current.heading).toBe(47) // 360 − 313
    expect(result.current.tilt).toBe(-12) // 78 − 90: pointing slightly down
    expect(result.current.isAbsolute).toBe(true)
  })

  it('ignores relative readings once an absolute one has arrived', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientationabsolute', { alpha: 313, beta: 90, absolute: true })
    fire('deviceorientation', { alpha: 100, beta: 90, absolute: false })

    expect(result.current.heading).toBe(47)
    expect(result.current.isAbsolute).toBe(true)
  })

  it('marks a heading from relative readings as not north-referenced', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientation', { alpha: 270, beta: 90, absolute: false })

    expect(result.current.heading).toBe(90)
    expect(result.current.isAbsolute).toBe(false)
  })

  it('uses webkitCompassHeading on iOS', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientation', { alpha: 10, beta: 90, absolute: false, webkitCompassHeading: 123 })

    expect(result.current.heading).toBe(123)
    expect(result.current.isAbsolute).toBe(true)
  })

  it('keeps following iOS readings after the first one', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientation', { alpha: 10, beta: 90, absolute: false, webkitCompassHeading: 0 })
    fire('deviceorientation', { alpha: 10, beta: 90, absolute: false, webkitCompassHeading: 50 })

    expect(result.current.heading).toBeCloseTo(10) // moved, not frozen at 0
  })

  it('adds no listeners when the screen closed during the iOS prompt', async () => {
    let answer
    FakeOrientationEvent.requestPermission = () => new Promise((resolve) => (answer = resolve))
    const addListener = vi.spyOn(window, 'addEventListener')
    const { result, unmount } = renderHook(() => useOrientation())

    let asking
    act(() => {
      asking = result.current.request()
    })
    unmount()
    await act(async () => {
      answer('granted')
      await asking
    })
    delete FakeOrientationEvent.requestPermission

    const added = addListener.mock.calls.map(([type]) => type)
    expect(added).not.toContain('deviceorientation')
    addListener.mockRestore()
  })

  it('smooths the readings instead of jumping', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientationabsolute', { alpha: 0, beta: 90, absolute: true })
    fire('deviceorientationabsolute', { alpha: 310, beta: 90, absolute: true }) // heading 50

    expect(result.current.heading).toBeCloseTo(10) // 20% of the way from 0 to 50
  })

  it('reports "denied" when iOS refuses the sensor permission', async () => {
    FakeOrientationEvent.requestPermission = vi.fn().mockResolvedValue('denied')

    const { result } = await requestOrientation()
    delete FakeOrientationEvent.requestPermission

    expect(result.current.status).toBe('denied')
  })

  it('reports "unavailable" when no reading arrives (a desktop without sensors)', async () => {
    const { result } = await requestOrientation()

    fire('deviceorientation', { alpha: null, beta: null, gamma: null }) // Chrome's empty event
    act(() => vi.advanceTimersByTime(3000))

    expect(result.current.status).toBe('unavailable')
  })

  it('asks the user to calibrate when the browser says the compass needs it', async () => {
    const { result } = await requestOrientation()

    act(() => window.dispatchEvent(new Event('compassneedscalibration')))

    expect(result.current.needsCalibration).toBe(true)
  })

  it('removes its listeners on unmount', async () => {
    const removeListener = vi.spyOn(window, 'removeEventListener')
    const { unmount } = await requestOrientation()

    unmount()

    const removed = removeListener.mock.calls.map(([type]) => type)
    expect(removed).toEqual(
      expect.arrayContaining([
        'deviceorientationabsolute',
        'deviceorientation',
        'compassneedscalibration',
      ]),
    )
    removeListener.mockRestore()
  })
})
