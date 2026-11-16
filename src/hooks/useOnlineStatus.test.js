import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useOnlineStatus } from './useOnlineStatus.js'

// navigator.onLine is read-only, so the test replaces the property.
function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

function mockConnection(effectiveType) {
  const connection = Object.assign(new EventTarget(), { effectiveType })
  Object.defineProperty(navigator, 'connection', { configurable: true, value: connection })
  return connection
}

afterEach(() => {
  delete navigator.onLine // back to jsdom's own value (true)
  delete navigator.connection
})

describe('useOnlineStatus', () => {
  it('starts with the current state of the browser', () => {
    setOnLine(false)

    const { result } = renderHook(() => useOnlineStatus())

    expect(result.current.online).toBe(false)
  })

  it('follows the offline and online events', () => {
    const { result } = renderHook(() => useOnlineStatus())
    expect(result.current.online).toBe(true)

    act(() => window.dispatchEvent(new Event('offline')))
    expect(result.current.online).toBe(false)

    act(() => window.dispatchEvent(new Event('online')))
    expect(result.current.online).toBe(true)
  })

  it('has no connection type where the browser does not report one', () => {
    const { result } = renderHook(() => useOnlineStatus())

    expect(result.current.connectionType).toBeNull()
  })

  it('reports the connection type and follows its changes', () => {
    const connection = mockConnection('4g')
    const { result } = renderHook(() => useOnlineStatus())
    expect(result.current.connectionType).toBe('4g')

    act(() => {
      connection.effectiveType = '2g'
      connection.dispatchEvent(new Event('change'))
    })

    expect(result.current.connectionType).toBe('2g')
  })

  it('removes its listeners on unmount', () => {
    const connection = mockConnection('4g')
    const removeWindowListener = vi.spyOn(window, 'removeEventListener')
    const removeConnectionListener = vi.spyOn(connection, 'removeEventListener')
    const { unmount } = renderHook(() => useOnlineStatus())

    unmount()

    expect(removeWindowListener).toHaveBeenCalledWith('online', expect.any(Function))
    expect(removeWindowListener).toHaveBeenCalledWith('offline', expect.any(Function))
    expect(removeConnectionListener).toHaveBeenCalledWith('change', expect.any(Function))
    removeWindowListener.mockRestore()
  })
})
