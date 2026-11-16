import { afterEach, describe, expect, it } from 'vitest'
import {
  distanceMetres,
  formatLocation,
  getCurrentLocation,
  pickReportLocation,
} from './location.js'

function mockGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  })
}

afterEach(() => {
  delete navigator.geolocation
})

describe('getCurrentLocation', () => {
  it('resolves to the position', async () => {
    mockGeolocation((onSuccess) =>
      onSuccess({ coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }),
    )

    expect(await getCurrentLocation()).toEqual({ lat: 55.8437, lng: -4.4299, accuracy: 8 })
  })

  it('resolves to null instead of failing when the position cannot be found', async () => {
    mockGeolocation((onSuccess, onError) => onError({ code: 2, message: 'off' }))

    expect(await getCurrentLocation()).toBeNull()
  })

  it('resolves to null when the browser has no Geolocation API', async () => {
    expect(await getCurrentLocation()).toBeNull()
  })
})

describe('distanceMetres', () => {
  const paisley = { lat: 55.8438, lng: -4.4299 }

  it('is zero for the same point', () => {
    expect(distanceMetres(paisley, paisley)).toBe(0)
  })

  it('measures north–south: 0.0001° of latitude is about 11 m', () => {
    expect(distanceMetres(paisley, { lat: 55.8439, lng: -4.4299 })).toBeCloseTo(11.13, 1)
  })

  it('measures east–west with the shorter degrees of longitude at this latitude', () => {
    // At 55.84° N a degree of longitude is cos(55.84°) ≈ 0.56 of a degree of latitude.
    expect(distanceMetres(paisley, { lat: 55.8438, lng: -4.4298 })).toBeCloseTo(6.25, 1)
  })

  it('is the same in both directions', () => {
    const other = { lat: 55.8441, lng: -4.4305 }

    expect(distanceMetres(paisley, other)).toBeCloseTo(distanceMetres(other, paisley), 6)
  })
})

describe('pickReportLocation', () => {
  const cameraPhoto = { source: 'camera', lat: 55.8437, lng: -4.4299, accuracy: 8 }
  const unlocatedUpload = { source: 'upload' }
  const manual = { lat: 55.8441, lng: -4.4305 }
  const current = { lat: 55.845, lng: -4.431, accuracy: 15 }

  it('uses the first photo that has a location', () => {
    expect(
      pickReportLocation({ photos: [unlocatedUpload, cameraPhoto], manual, current }),
    ).toEqual({ lat: 55.8437, lng: -4.4299, accuracy: 8, locationSource: 'gps' })
  })

  it("keeps what the user chose for an uploaded photo ('manual', no accuracy)", () => {
    const upload = { source: 'upload', ...manual, accuracy: null, locationSource: 'manual' }

    expect(pickReportLocation({ photos: [upload] })).toEqual({
      ...manual,
      accuracy: null,
      locationSource: 'manual',
    })
  })

  it("falls back to the point set on the map: 'manual', accuracy null", () => {
    expect(pickReportLocation({ photos: [unlocatedUpload], manual, current })).toEqual({
      lat: 55.8441,
      lng: -4.4305,
      accuracy: null,
      locationSource: 'manual',
    })
  })

  it('then to the current position', () => {
    expect(pickReportLocation({ photos: [], current })).toEqual({ ...current, locationSource: 'gps' })
  })

  it('keeps the source of a saved location passed as the current one', () => {
    const saved = { ...manual, accuracy: null, locationSource: 'manual' }

    expect(pickReportLocation({ current: saved }).locationSource).toBe('manual')
  })

  it('gives nulls when nothing is known', () => {
    expect(pickReportLocation({ photos: [unlocatedUpload] })).toEqual({
      lat: null,
      lng: null,
      accuracy: null,
      locationSource: null,
    })
  })
})

describe('formatLocation', () => {
  it('shows a GPS fix with its accuracy', () => {
    expect(
      formatLocation({ lat: 55.8437, lng: -4.4299, accuracy: 8.4, locationSource: 'gps' }),
    ).toBe('55.84370, -4.42990 (±8 m)')
  })

  it('says so when the point was set by hand, without an accuracy', () => {
    expect(
      formatLocation({ lat: 55.8437, lng: -4.4299, accuracy: null, locationSource: 'manual' }),
    ).toBe('55.84370, -4.42990 · Location set manually')
  })

  it('says "Not recorded" without coordinates', () => {
    expect(formatLocation({ lat: null, lng: null, accuracy: null })).toBe('Not recorded')
  })
})
