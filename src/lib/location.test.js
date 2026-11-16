import { afterEach, describe, expect, it } from 'vitest'
import { getCurrentLocation } from './location.js'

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
