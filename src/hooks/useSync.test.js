import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { fakeServer, networkError } from '../test/fakeSyncServer.js'
import { useSync } from './useSync.js'

const USER = 'user-1'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  cleanup()
})

describe('useSync', () => {
  it('sends waiting reports when the app starts online and says how many', async () => {
    await createReport({ title: 'Lamp out', category: 'lighting' })

    const { result } = renderHook(() => useSync({ online: true, userId: USER }))

    await waitFor(() => expect(result.current).toBe(1))
    expect(fakeServer.reports.size).toBe(1)
  })

  it('does nothing offline, and syncs as soon as the connection returns', async () => {
    await createReport({ title: 'Lamp out', category: 'lighting' })
    const { result, rerender } = renderHook((props) => useSync(props), {
      initialProps: { online: false, userId: USER },
    })
    await act(async () => {})
    expect(fakeServer.calls).toEqual([])

    rerender({ online: true, userId: USER })

    await waitFor(() => expect(result.current).toBe(1))
  })

  it('does nothing while nobody is signed in', async () => {
    await createReport({ title: 'Lamp out', category: 'lighting' })

    renderHook(() => useSync({ online: true, userId: null }))
    await act(async () => {})

    expect(fakeServer.calls).toEqual([])
  })

  it('syncs shortly after a write', async () => {
    renderHook(() => useSync({ online: true, userId: USER }))
    await waitFor(() => expect(fakeServer.calls).toContain('fetchReportsChangedSince'))

    await act(() => createReport({ title: 'Lamp out', category: 'lighting' }))

    await waitFor(() => expect(fakeServer.reports.size).toBe(1))
  })

  it('tries again by itself once the backoff time is over', async () => {
    await createReport({ title: 'Lamp out', category: 'lighting' })
    fakeServer.failNext('insertReport', networkError())

    renderHook(() => useSync({ online: true, userId: USER }))

    // First try fails; the retry (2 s ± 20 % later) succeeds. Generous
    // timeout: CI machines are slower and run two test files at once.
    await waitFor(() => expect(fakeServer.reports.size).toBe(1), { timeout: 8000 })
    expect(fakeServer.calls.filter((name) => name === 'insertReport')).toHaveLength(2)
  }, 15000)
})
