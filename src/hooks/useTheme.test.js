import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery.js'
import { THEME_KEY, useTheme } from './useTheme.js'

function fakeMatchMedia(matchingQuery) {
  window.matchMedia = vi.fn((query) => ({
    matches: query === matchingQuery,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

afterEach(() => {
  delete window.matchMedia
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('useMediaQuery', () => {
  it('is false when the browser has no matchMedia', () => {
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(result.current).toBe(false)
  })

  it('returns whether the query matches', () => {
    fakeMatchMedia('(min-width: 768px)')
    expect(renderHook(() => useMediaQuery('(min-width: 768px)')).result.current).toBe(true)
    expect(renderHook(() => useMediaQuery('(min-width: 1200px)')).result.current).toBe(false)
  })
})

describe('useTheme', () => {
  it('follows the system by default', () => {
    fakeMatchMedia('(prefers-color-scheme: dark)')
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('system')
    expect(result.current.resolved).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('uses the stored choice over the system', () => {
    fakeMatchMedia('(prefers-color-scheme: dark)')
    localStorage.setItem(THEME_KEY, 'light')
    const { result } = renderHook(() => useTheme())
    expect(result.current.resolved).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('saves a new choice and updates every component using the hook', () => {
    const first = renderHook(() => useTheme())
    const second = renderHook(() => useTheme())
    act(() => first.result.current.setTheme('dark'))
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(second.result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('ignores an unknown stored value', () => {
    localStorage.setItem(THEME_KEY, 'neon')
    expect(renderHook(() => useTheme()).result.current.theme).toBe('system')
  })
})
