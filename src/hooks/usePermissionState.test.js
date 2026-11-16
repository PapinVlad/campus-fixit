import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockPermissions, removeMockPermissions } from '../test/mockPermissions.js'
import { usePermissionState } from './usePermissionState.js'

// Unmount the hooks first, so their listeners do not leak into the next test.
afterEach(() => {
  cleanup()
  removeMockPermissions()
})

describe('usePermissionState', () => {
  it('is "unknown" when the browser has no Permissions API', () => {
    const { result } = renderHook(() => usePermissionState('geolocation'))

    expect(result.current).toBe('unknown')
  })

  it('is "unknown" when the browser does not know the permission name', async () => {
    const permissions = mockPermissions({ geolocation: 'granted' })

    const { result } = renderHook(() => usePermissionState('camera'))
    await waitFor(() => expect(permissions.query).toHaveBeenCalled())

    expect(result.current).toBe('unknown')
  })

  it('returns what the browser has stored', async () => {
    mockPermissions({ geolocation: 'denied' })

    const { result } = renderHook(() => usePermissionState('geolocation'))

    await waitFor(() => expect(result.current).toBe('denied'))
  })

  it('follows a change made in the site settings and calls onGranted', async () => {
    const permissions = mockPermissions({ geolocation: 'denied' })
    const onGranted = vi.fn()
    const { result } = renderHook(() => usePermissionState('geolocation', onGranted))
    await waitFor(() => expect(result.current).toBe('denied'))

    act(() => permissions.change('geolocation', 'granted'))

    expect(result.current).toBe('granted')
    expect(onGranted).toHaveBeenCalledTimes(1)
  })

  it('does not call onGranted for other changes', async () => {
    const permissions = mockPermissions({ geolocation: 'denied' })
    const onGranted = vi.fn()
    const { result } = renderHook(() => usePermissionState('geolocation', onGranted))
    await waitFor(() => expect(result.current).toBe('denied'))

    act(() => permissions.change('geolocation', 'prompt'))

    expect(result.current).toBe('prompt')
    expect(onGranted).not.toHaveBeenCalled()
  })

  it('notices on return to the app that the permission was allowed meanwhile', async () => {
    const permissions = mockPermissions({ camera: 'denied' })
    const onGranted = vi.fn()
    const { result } = renderHook(() => usePermissionState('camera', onGranted))
    await waitFor(() => expect(result.current).toBe('denied'))

    // The user allows the camera in Chrome's settings, then comes back.
    permissions.changeSilently('camera', 'granted')
    act(() => document.dispatchEvent(new Event('visibilitychange')))

    await waitFor(() => expect(result.current).toBe('granted'))
    expect(onGranted).toHaveBeenCalledTimes(1)
  })

  it('does nothing on return to the app when the permission is unchanged', async () => {
    mockPermissions({ camera: 'granted' })
    const onGranted = vi.fn()
    const { result } = renderHook(() => usePermissionState('camera', onGranted))
    await waitFor(() => expect(result.current).toBe('granted'))

    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(navigator.permissions.query).toHaveBeenCalledTimes(2))

    expect(onGranted).not.toHaveBeenCalled()
  })

  it('stops listening on unmount', async () => {
    const permissions = mockPermissions({ geolocation: 'denied' })
    const onGranted = vi.fn()
    const { result, unmount } = renderHook(() => usePermissionState('geolocation', onGranted))
    await waitFor(() => expect(result.current).toBe('denied'))

    unmount()
    permissions.change('geolocation', 'granted')

    expect(onGranted).not.toHaveBeenCalled()
  })
})
