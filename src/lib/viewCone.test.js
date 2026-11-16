// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getConeStyle, getViewCone, movePoint } from './viewCone.js'

const PAISLEY = { lat: 55.8438, lng: -4.4299 }

// Rough distance in metres between two [lat, lng] points close to each other.
function distance([lat1, lng1], [lat2, lng2]) {
  const north = (lat2 - lat1) * 111320
  const east = (lng2 - lng1) * 111320 * Math.cos((lat1 * Math.PI) / 180)
  return Math.hypot(north, east)
}

describe('movePoint', () => {
  it('moves north by raising the latitude only', () => {
    const [lat, lng] = movePoint(PAISLEY.lat, PAISLEY.lng, 0, 25)

    expect(lat).toBeGreaterThan(PAISLEY.lat)
    expect(lng).toBeCloseTo(PAISLEY.lng, 10)
  })

  it('moves east by raising the longitude only', () => {
    const [lat, lng] = movePoint(PAISLEY.lat, PAISLEY.lng, 90, 25)

    expect(lat).toBeCloseTo(PAISLEY.lat, 10)
    expect(lng).toBeGreaterThan(PAISLEY.lng)
  })

  it('moves the asked number of metres', () => {
    const moved = movePoint(PAISLEY.lat, PAISLEY.lng, 135, 25)

    expect(distance([PAISLEY.lat, PAISLEY.lng], moved)).toBeCloseTo(25, 5)
  })
})

describe('getViewCone', () => {
  it('starts at the camera position', () => {
    const cone = getViewCone({ ...PAISLEY, heading: 47 })

    expect(cone[0]).toEqual([PAISLEY.lat, PAISLEY.lng])
  })

  it('puts every arc point 25 m from the camera', () => {
    const [apex, ...arc] = getViewCone({ ...PAISLEY, heading: 47 })

    for (const point of arc) {
      expect(distance(apex, point)).toBeCloseTo(25, 5)
    }
  })

  it('points south for a heading of 180°', () => {
    const [apex, ...arc] = getViewCone({ ...PAISLEY, heading: 180 })

    for (const point of arc) {
      expect(point[0]).toBeLessThan(apex[0])
    }
  })

  it('spreads evenly around the heading: left edge west, right edge east when facing north', () => {
    const [apex, ...arc] = getViewCone({ ...PAISLEY, heading: 0 })
    const left = arc[0]
    const right = arc[arc.length - 1]

    // Facing north across the 0° / 360° wrap: bearings −25° … +25°.
    expect(left[1]).toBeLessThan(apex[1])
    expect(right[1]).toBeGreaterThan(apex[1])
    expect(left[0]).toBeCloseTo(right[0], 10)
  })

  it('is about 50° wide: the far edge is as long as the chord of a 50° arc', () => {
    const [, ...arc] = getViewCone({ ...PAISLEY, heading: 90 })
    const chord = 2 * 25 * Math.sin((25 * Math.PI) / 180)

    expect(distance(arc[0], arc[arc.length - 1])).toBeCloseTo(chord, 3)
  })

  it('accepts another width and length', () => {
    const [apex, ...arc] = getViewCone({ ...PAISLEY, heading: 0 }, { widthDeg: 90, lengthM: 10 })

    expect(distance(apex, arc[0])).toBeCloseTo(10, 5)
  })
})

describe('getConeStyle', () => {
  // A camera photo with a good fix and a north-referenced compass.
  const trusted = { heading: 47, headingAbsolute: true, accuracy: 8, needsCalibration: false }

  it('draws the normal 50° cone for a trusted heading', () => {
    expect(getConeStyle(trusted)).toEqual({ widthDeg: 50, uncertain: false })
  })

  it('draws no cone without a heading (an uploaded photo has none)', () => {
    expect(getConeStyle({ ...trusted, heading: null })).toBeNull()
  })

  it('draws no cone when the heading is not measured from north', () => {
    expect(getConeStyle({ ...trusted, headingAbsolute: false })).toBeNull()
  })

  it('draws no cone for a report saved before the field existed', () => {
    expect(getConeStyle({ heading: 47, accuracy: 8 })).toBeNull()
  })

  it('widens and fades the cone when the GPS accuracy is poor', () => {
    expect(getConeStyle({ ...trusted, accuracy: 35 })).toEqual({ widthDeg: 90, uncertain: true })
  })

  it('treats exactly 20 m as still good', () => {
    expect(getConeStyle({ ...trusted, accuracy: 20 }).uncertain).toBe(false)
  })

  it('widens and fades the cone when the compass had asked for calibration', () => {
    expect(getConeStyle({ ...trusted, needsCalibration: true })).toEqual({
      widthDeg: 90,
      uncertain: true,
    })
  })

  it('widens and fades the cone when the location was set by hand', () => {
    expect(
      getConeStyle({ ...trusted, accuracy: null, locationSource: 'manual' }).uncertain,
    ).toBe(true)
  })
})
