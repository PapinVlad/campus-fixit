import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGeolocation } from './useGeolocation.js'

const PAISLEY = { coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }

// A stand-in for navigator.geolocation that the test controls.
function mockGeolocation(overrides = {}) {
  const geolocation = {
    getCurrentPosition: vi.fn(),
    watchPosition: vi.fn(() => 42),
    clearWatch: vi.fn(),
    ...overrides,
  }
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geolocation })
  return geolocation
}

afterEach(() => {
  delete navigator.geolocation
})

describe('useGeolocation', () => {
  it('starts idle and asks for nothing until request() is called', () => {
    const geolocation = mockGeolocation()

    const { result } = renderHook(() => useGeolocation())

    expect(result.current.status).toBe('idle')
    expect(result.current.coords).toBeNull()
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled()
  })

  it('returns the position and accuracy', () => {
    mockGeolocation({ getCurrentPosition: (onSuccess) => onSuccess(PAISLEY) })
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.request())

    expect(result.current.status).toBe('granted')
    expect(result.current.coords).toEqual({ lat: 55.8437, lng: -4.4299 })
    expect(result.current.accuracy).toBe(8)
  })

  it('asks for high accuracy with a timeout', () => {
    const geolocation = mockGeolocation()
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.request())

    expect(result.current.status).toBe('prompt')
    const options = geolocation.getCurrentPosition.mock.calls[0][2]
    expect(options).toMatchObject({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
  })

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ])('maps error code %i to the status "%s"', (code, status) => {
    mockGeolocation({
      getCurrentPosition: (onSuccess, onError) => onError({ code, message: 'failed' }),
    })
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.request())

    expect(result.current.status).toBe(status)
    expect(result.current.error).toBe('failed')
    expect(result.current.coords).toBeNull()
  })

  it('keeps the last position when a later reading times out', () => {
    let watchError
    mockGeolocation({
      getCurrentPosition: (onSuccess) => onSuccess(PAISLEY),
      watchPosition: (onSuccess, onError) => {
        watchError = onError
        return 42
      },
    })
    const { result } = renderHook(() => useGeolocation({ watch: true }))
    act(() => result.current.request())

    act(() => watchError({ code: 3, message: 'timeout' }))

    expect(result.current.status).toBe('granted')
    expect(result.current.coords).toEqual({ lat: 55.8437, lng: -4.4299 })
  })

  it('reports "unavailable" when the browser has no Geolocation API', () => {
    const { result } = renderHook(() => useGeolocation())

    act(() => result.current.request())

    expect(result.current.status).toBe('unavailable')
  })

  it('watches only when asked to, and clears the watch on unmount', () => {
    const geolocation = mockGeolocation()

    const once = renderHook(() => useGeolocation())
    act(() => once.result.current.request())
    expect(geolocation.watchPosition).not.toHaveBeenCalled()

    const watching = renderHook(() => useGeolocation({ watch: true }))
    act(() => watching.result.current.request())
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(1)

    watching.unmount()
    expect(geolocation.clearWatch).toHaveBeenCalledWith(42)
  })
})
