import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockPermissions, removeMockPermissions } from '../test/mockPermissions.js'
import { useCamera } from './useCamera.js'

function fakeStream() {
  const track = { stop: vi.fn() }
  return { track, getTracks: () => [track] }
}

function mockGetUserMedia(getUserMedia) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
}

function cameraError(name) {
  return Object.assign(new Error(name), { name })
}

afterEach(() => {
  delete navigator.mediaDevices
  removeMockPermissions()
})

describe('useCamera', () => {
  it('reports "unavailable" when the browser has no camera API', async () => {
    const { result } = renderHook(() => useCamera())

    await act(() => result.current.start())

    expect(result.current.status).toBe('unavailable')
  })

  it('asks for the rear camera and goes live', async () => {
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream())
    mockGetUserMedia(getUserMedia)
    const { result } = renderHook(() => useCamera())
    expect(result.current.status).toBe('idle')

    await act(() => result.current.start())

    expect(result.current.status).toBe('live')
    const constraints = getUserMedia.mock.calls[0][0]
    expect(constraints.video.facingMode).toEqual({ ideal: 'environment' })
    expect(constraints.audio).toBe(false)
  })

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'unavailable'],
    ['NotReadableError', 'error'],
  ])('maps %s to the status "%s"', async (name, status) => {
    mockGetUserMedia(vi.fn().mockRejectedValue(cameraError(name)))
    const { result } = renderHook(() => useCamera())

    await act(() => result.current.start())

    expect(result.current.status).toBe(status)
  })

  it('stops the camera tracks on stop()', async () => {
    const stream = fakeStream()
    mockGetUserMedia(vi.fn().mockResolvedValue(stream))
    const { result } = renderHook(() => useCamera())
    await act(() => result.current.start())

    act(() => result.current.stop())

    expect(stream.track.stop).toHaveBeenCalled()
    expect(result.current.status).toBe('idle')
  })

  it('stops the camera tracks on unmount', async () => {
    const stream = fakeStream()
    mockGetUserMedia(vi.fn().mockResolvedValue(stream))
    const { result, unmount } = renderHook(() => useCamera())
    await act(() => result.current.start())

    unmount()

    expect(stream.track.stop).toHaveBeenCalled()
  })

  it('stops a camera that only starts after the screen was closed', async () => {
    const stream = fakeStream()
    let allow
    mockGetUserMedia(() => new Promise((resolve) => (allow = resolve)))
    const { result, unmount } = renderHook(() => useCamera())
    let starting
    act(() => {
      starting = result.current.start()
    })

    unmount()
    allow(stream)
    await starting

    expect(stream.track.stop).toHaveBeenCalled()
  })

  it('starts by itself when a blocked camera is allowed in the settings', async () => {
    const permissions = mockPermissions({ camera: 'denied' })
    const getUserMedia = vi.fn().mockRejectedValue(cameraError('NotAllowedError'))
    mockGetUserMedia(getUserMedia)
    const { result } = renderHook(() => useCamera())
    await waitFor(() => expect(result.current.permission).toBe('denied'))
    await act(() => result.current.start())
    expect(result.current.status).toBe('denied')

    // The user allows the camera in the site settings.
    getUserMedia.mockResolvedValue(fakeStream())
    act(() => permissions.change('camera', 'granted'))

    await waitFor(() => expect(result.current.status).toBe('live'))
  })

  it('does not open a second stream when "Allow" in the first prompt fires the change event', async () => {
    const permissions = mockPermissions({ camera: 'prompt' })
    let allow
    const getUserMedia = vi.fn(() => new Promise((resolve) => (allow = resolve)))
    mockGetUserMedia(getUserMedia)
    const { result } = renderHook(() => useCamera())
    await waitFor(() => expect(result.current.permission).toBe('prompt'))
    let starting
    act(() => {
      starting = result.current.start()
    })

    // The user taps Allow: the permission changes before getUserMedia answers.
    act(() => permissions.change('camera', 'granted'))
    await act(async () => {
      allow(fakeStream())
      await starting
    })

    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('live')
  })

  it('does not start by itself if the camera was never opened', async () => {
    const permissions = mockPermissions({ camera: 'denied' })
    const getUserMedia = vi.fn()
    mockGetUserMedia(getUserMedia)
    const { result } = renderHook(() => useCamera())
    await waitFor(() => expect(result.current.permission).toBe('denied'))

    act(() => permissions.change('camera', 'granted'))

    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('refuses to capture before the video has a frame', async () => {
    const { result } = renderHook(() => useCamera())

    await expect(result.current.capture()).rejects.toThrow('not ready')
  })
})
