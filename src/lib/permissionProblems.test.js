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
      expect(problem.guide).toBeUndefined()
    },
  )

  it('gives a site-settings guide and no "Try again" when the permission is blocked', () => {
    const problem = describeLocationProblem('denied', 'denied')

    expect(problem.canRetry).toBe(false)
    expect(problem.text).toMatch(/will not ask again/)
    expect(problem.guide.buttonLabel).toBe('Allow location')
    expect(problem.guide.steps).toHaveLength(3)
    expect(problem.guide.steps[1]).toBe('Tap Permissions, then Location.')
  })

  it('sends the user to the address bar in a browser tab', () => {
    const { guide } = describeLocationProblem('denied', 'denied', { standalone: false })

    expect(guide.standalone).toBe(false)
    expect(guide.steps[0]).toMatch(/address bar/)
    expect(guide.stillBlocked).toMatch(/Apps → Chrome → Permissions → allow Location/)
  })

  it('sends the user to Chrome site settings inside the installed app', () => {
    const { guide } = describeLocationProblem('denied', 'denied', { standalone: true })

    expect(guide.standalone).toBe(true)
    expect(guide.intro).toMatch(/installed app has no address bar/)
    expect(guide.steps).toEqual([
      'Open Chrome.',
      'Tap ⋮, then Settings → Site settings → Location.',
      'Find this site under Blocked, tap it and choose Allow.',
      'Return to this app.',
    ])
    expect(guide.steps.join(' ')).not.toMatch(/address bar/)
    expect(guide.stillBlocked).toMatch(/Apps → Chrome → Permissions → allow Location/)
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

  it('gives a site-settings guide and no "Try again" when the permission is blocked', () => {
    const problem = describeCameraProblem('denied', 'denied')

    expect(problem.canRetry).toBe(false)
    expect(problem.guide.buttonLabel).toBe('Allow camera')
    expect(problem.guide.steps[1]).toBe('Tap Permissions, then Camera.')
  })

  it('sends the user to Chrome site settings inside the installed app', () => {
    const { guide } = describeCameraProblem('denied', 'denied', { standalone: true })

    expect(guide.intro).toMatch(/does not list the camera/)
    expect(guide.steps[1]).toBe('Tap ⋮, then Settings → Site settings → Camera.')
    expect(guide.steps[2]).toMatch(/under Blocked/)
    expect(guide.steps.join(' ')).not.toMatch(/address bar/)
    expect(guide.stillBlocked).toMatch(/Apps → Chrome → Permissions → allow Camera/)
  })

  it('never points at the installed app\'s own Android permissions (only Notifications is there)', () => {
    for (const standalone of [true, false]) {
      const { guide } = describeCameraProblem('denied', 'denied', { standalone })
      const everything = [guide.intro, ...guide.steps, guide.stillBlocked].join(' ')
      expect(everything).not.toMatch(/Apps → Campus FixIt/)
    }
  })

  it('points at the Android app permission when the site is allowed but Chrome is not', () => {
    expect(describeCameraProblem('denied', 'granted').text).toMatch(/Apps → Chrome/)
  })

  it.each(['unavailable', 'error'])('offers "Try again" for the status "%s"', (status) => {
    expect(describeCameraProblem(status, 'granted').canRetry).toBe(true)
  })
})
