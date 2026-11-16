import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useStorageStatus } from './useStorageStatus.js'

// A stand-in for navigator.storage whose answer to persist() the test chooses.
function mockStorage({ persisted = false, grant = true } = {}) {
  let isPersisted = persisted
  const storage = {
    persisted: vi.fn(async () => isPersisted),
    persist: vi.fn(async () => {
      isPersisted = grant
      return grant
    }),
    estimate: vi.fn(async () => ({ usage: 2048, quota: 1024 * 1024 })),
  }
  Object.defineProperty(navigator, 'storage', { configurable: true, value: storage })
  return storage
}

afterEach(() => {
  delete navigator.storage
})

describe('useStorageStatus', () => {
  it('says "unsupported" when the browser has no Storage API', async () => {
    const { result } = renderHook(() => useStorageStatus())

    await waitFor(() => expect(result.current.status).toBe('unsupported'))
    expect(result.current.persisted).toBe(false)
  })

  it('reads whether the storage is protected and how much is used', async () => {
    mockStorage({ persisted: true })

    const { result } = renderHook(() => useStorageStatus())

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current).toMatchObject({ persisted: true, usage: 2048, quota: 1024 * 1024 })
  })

  it('does not ask for protection by itself', async () => {
    const storage = mockStorage()

    const { result } = renderHook(() => useStorageStatus())

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.persisted).toBe(false)
    expect(storage.persist).not.toHaveBeenCalled()
  })

  it('asks on requestPersist() and shows the new answer', async () => {
    const storage = mockStorage({ grant: true })
    const { result } = renderHook(() => useStorageStatus())
    await waitFor(() => expect(result.current.status).toBe('ready'))

    await act(() => result.current.requestPersist())

    expect(storage.persist).toHaveBeenCalledTimes(1)
    expect(result.current.persisted).toBe(true)
  })

  it('stays unprotected when the browser refuses', async () => {
    mockStorage({ grant: false })
    const { result } = renderHook(() => useStorageStatus())
    await waitFor(() => expect(result.current.status).toBe('ready'))

    await act(() => result.current.requestPersist())

    expect(result.current.persisted).toBe(false)
  })
})
