import { describe, expect, it } from 'vitest'
import { describeCameraProblem, describeLocationProblem } from './permissionProblems.js'

describe('describeLocationProblem', () => {
  it.each(['idle', 'prompt', 'granted'])('has nothing to say when the status is "%s"', (status) => {
    expect(describeLocationProblem(status, 'granted')).toBeNull()
  })

  it.each(['prompt', 'unknown'])(
    'offers "Try again" when the browser can still ask (permission "%s")',
    (permission) => {
      const problem = describeLocationProblem('denied', permission)

      expect(problem.canRetry).toBe(true)
      expect(problem.steps).toBeUndefined()
    },
  )

  it('gives site-setting steps and no "Try again" when the permission is blocked', () => {
    const problem = describeLocationProblem('denied', 'denied')

    expect(problem.canRetry).toBe(false)
    expect(problem.steps.join(' ')).toMatch(/set Location to Allow/)
  })

  it('points at the Android app permission when the site is allowed but Chrome is not', () => {
    const problem = describeLocationProblem('denied', 'granted')

    expect(problem.text).toMatch(/Apps → Chrome → Permissions → Location/)
    expect(problem.canRetry).toBe(true)
  })

  it('asks to turn on device location when the position is unavailable', () => {
    const problem = describeLocationProblem('unavailable', 'granted')

    expect(problem.text).toMatch(/turn on Location/)
    expect(problem.canRetry).toBe(true)
  })

  it('offers "Try again" after a timeout', () => {
    expect(describeLocationProblem('timeout', 'granted').canRetry).toBe(true)
  })
})

describe('describeCameraProblem', () => {
  it('has nothing to say while the camera works', () => {
    expect(describeCameraProblem('live', 'granted')).toBeNull()
  })

  it.each(['prompt', 'unknown'])(
    'offers "Try again" when the browser can still ask (permission "%s")',
    (permission) => {
      expect(describeCameraProblem('denied', permission).canRetry).toBe(true)
    },
  )

  it('gives site-setting steps and no "Try again" when the permission is blocked', () => {
    const problem = describeCameraProblem('denied', 'denied')

    expect(problem.canRetry).toBe(false)
    expect(problem.steps.join(' ')).toMatch(/set Camera to Allow/)
  })

  it('points at the Android app permission when the site is allowed but Chrome is not', () => {
    expect(describeCameraProblem('denied', 'granted').text).toMatch(/Apps → Chrome/)
  })

  it.each(['unavailable', 'error'])('offers "Try again" for the status "%s"', (status) => {
    expect(describeCameraProblem(status, 'granted').canRetry).toBe(true)
  })
})
