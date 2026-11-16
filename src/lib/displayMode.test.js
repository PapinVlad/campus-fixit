import { afterEach, describe, expect, it, vi } from 'vitest'
import { isStandalone } from './displayMode.js'

afterEach(() => {
  delete window.matchMedia
  delete navigator.standalone
})

describe('isStandalone', () => {
  it('is false when the browser has no matchMedia', () => {
    expect(isStandalone()).toBe(false)
  })

  it('is false in a normal browser tab', () => {
    window.matchMedia = vi.fn(() => ({ matches: false }))

    expect(isStandalone()).toBe(false)
  })

  it('is true when the app runs in its own window', () => {
    window.matchMedia = vi.fn((query) => ({ matches: query === '(display-mode: standalone)' }))

    expect(isStandalone()).toBe(true)
  })

  it('is true for an iOS home-screen app', () => {
    navigator.standalone = true

    expect(isStandalone()).toBe(true)
  })
})
