import { describe, expect, it } from 'vitest'
import {
  compassPoint,
  formatHeading,
  formatTilt,
  headingFromAlpha,
  smoothAngle,
  smoothValue,
  tiltFromBeta,
} from './compass.js'

describe('headingFromAlpha', () => {
  it('turns the anticlockwise alpha into a clockwise compass heading', () => {
    expect(headingFromAlpha(0)).toBe(0)
    expect(headingFromAlpha(90)).toBe(270) // phone turned left = west
    expect(headingFromAlpha(270)).toBe(90) // phone turned right = east
  })

  it('adds the screen rotation', () => {
    expect(headingFromAlpha(90, 90)).toBe(0)
    expect(headingFromAlpha(10, 270)).toBe(260)
  })
})

describe('tiltFromBeta', () => {
  it('is 0 when the phone is upright', () => {
    expect(tiltFromBeta(90)).toBe(0)
  })

  it('is negative when the camera points down and positive when it points up', () => {
    expect(tiltFromBeta(60)).toBe(-30)
    expect(tiltFromBeta(120)).toBe(30)
  })

  it('stays between −90 and 90', () => {
    expect(tiltFromBeta(-20)).toBe(-90)
    expect(tiltFromBeta(190)).toBe(90)
  })
})

describe('smoothing', () => {
  it('takes the first reading as it is', () => {
    expect(smoothValue(null, 12, 0.2)).toBe(12)
    expect(smoothAngle(null, 300, 0.2)).toBe(300)
  })

  it('moves only part of the way to the new reading', () => {
    expect(smoothValue(10, 20, 0.2)).toBeCloseTo(12)
    expect(smoothAngle(100, 110, 0.5)).toBeCloseTo(105)
  })

  it('crosses north the short way round', () => {
    expect(smoothAngle(350, 10, 0.5)).toBeCloseTo(0)
    expect(smoothAngle(10, 350, 0.5)).toBeCloseTo(0)
    expect(smoothAngle(355, 15, 0.25)).toBeCloseTo(0)
  })
})

describe('formatting', () => {
  it('names the eight compass points', () => {
    expect(compassPoint(0)).toBe('N')
    expect(compassPoint(47)).toBe('NE')
    expect(compassPoint(90)).toBe('E')
    expect(compassPoint(200)).toBe('S')
    expect(compassPoint(350)).toBe('N')
  })

  it('formats the heading as point + degrees', () => {
    expect(formatHeading(47.3)).toBe('NE 47°')
    expect(formatHeading(359.7)).toBe('N 0°')
  })

  it('formats the tilt with a direction', () => {
    expect(formatTilt(-12.4)).toBe('12° down')
    expect(formatTilt(30)).toBe('30° up')
    expect(formatTilt(0.2)).toBe('Level')
  })
})
