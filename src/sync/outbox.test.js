import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport, setStatus } from '../db/reportsRepository.js'
import { backoffDelay, toSyncError } from './errors.js'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('outbox entries from repository writes', () => {
  it('a new report with a photo queues the report first, then the photo', async () => {
    await createReport({ title: 'A', category: 'other' }, [{ blob: new Blob(['x']), thumb: new Blob(['t']) }])

    const ops = (await db.outbox.orderBy('id').toArray()).map((entry) => entry.op)
    expect(ops).toEqual(['saveReport', 'uploadPhoto'])
  })

  it('workflow steps are not merged: each one becomes its own line in the history', async () => {
    const id = await createReport({ title: 'A', category: 'other' })
    await setStatus(id, 'in_progress')
    await setStatus(id, 'resolved')

    const steps = (await db.outbox.orderBy('id').toArray()).filter((entry) => entry.op === 'setStatus')
    expect(steps).toMatchObject([
      { from: 'new', to: 'in_progress' },
      { from: 'in_progress', to: 'resolved' },
    ])
  })

  it('a failed write leaves no outbox entry (same transaction)', async () => {
    await expect(setStatus(999, 'resolved')).rejects.toThrow('not found')
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('errors', () => {
  it.each([
    [{ message: 'TypeError: Failed to fetch' }, undefined, true],
    [{ message: 'timeout' }, 504, true],
    [{ message: 'JWT expired' }, 401, true],
    [{ message: 'slow down' }, 429, true],
    [{ code: '42501', message: 'row-level security' }, 403, false],
    [{ code: '23514', message: 'check constraint' }, 400, false],
    [{ message: 'Payload too large' }, 413, false],
  ])('%o (HTTP %s) → transient %s', (error, status, transient) => {
    expect(toSyncError(error, status).transient).toBe(transient)
  })

  it('backoff doubles from 2 s and stops at 5 minutes', () => {
    const middle = () => 0.5 // no jitter
    expect(backoffDelay(1, middle)).toBe(2000)
    expect(backoffDelay(2, middle)).toBe(4000)
    expect(backoffDelay(5, middle)).toBe(32000)
    expect(backoffDelay(20, middle)).toBe(300000)
  })
})
