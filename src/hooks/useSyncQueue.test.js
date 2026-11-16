import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendPendingReports } from '../db/reportsRepository.js'
import { useSyncQueue } from './useSyncQueue.js'

// The repository is tested on its own; here it only reports a count.
vi.mock('../db/reportsRepository.js', () => ({ sendPendingReports: vi.fn() }))

// Lets the promise returned by sendPendingReports() settle.
async function flush() {
  await act(async () => {})
}

beforeEach(() => {
  vi.useFakeTimers()
  sendPendingReports.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useSyncQueue', () => {
  it('does not send while offline', async () => {
    const { result } = renderHook(() => useSyncQueue(false))
    await flush()

    expect(sendPendingReports).not.toHaveBeenCalled()
    expect(result.current).toBe(0)
  })

  it('sends when online and reports the count for a few seconds', async () => {
    sendPendingReports.mockResolvedValue(2)
    const { result } = renderHook(() => useSyncQueue(true))
    await flush()

    expect(result.current).toBe(2)

    act(() => vi.advanceTimersByTime(4000))
    expect(result.current).toBe(0)
  })

  it('sends again each time the connection returns', async () => {
    sendPendingReports.mockResolvedValue(0)
    const { rerender } = renderHook(({ online }) => useSyncQueue(online), {
      initialProps: { online: true },
    })
    await flush()

    rerender({ online: false })
    rerender({ online: true })
    await flush()

    expect(sendPendingReports).toHaveBeenCalledTimes(2)
  })

  it('still clears the message when the connection drops straight after sending', async () => {
    sendPendingReports.mockResolvedValueOnce(2).mockResolvedValue(0)
    const { result, rerender } = renderHook(({ online }) => useSyncQueue(online), {
      initialProps: { online: true },
    })
    await flush()
    expect(result.current).toBe(2)

    rerender({ online: false })
    act(() => vi.advanceTimersByTime(4000))
    rerender({ online: true })
    await flush()

    expect(result.current).toBe(0)
  })

  it('keeps the reports queued when sending fails', async () => {
    sendPendingReports.mockRejectedValue(new Error('database closed'))
    const { result } = renderHook(() => useSyncQueue(true))
    await flush()

    expect(result.current).toBe(0)
  })
})
