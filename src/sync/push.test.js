import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import {
  addPhoto,
  createReport,
  deletePhoto,
  deleteReport,
  setStatus,
  updateReport,
} from '../db/reportsRepository.js'
import { fakeServer, networkError, refusal } from '../test/fakeSyncServer.js'
import { pushOutbox } from './push.js'

const USER = 'user-1'
const photo = () => ({ blob: new Blob(['jpeg']), thumb: new Blob(['t']), source: 'camera' })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('push: a new report', () => {
  it('stays pending until the server confirms, then becomes sent', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    expect((await db.reports.get(id)).syncStatus).toBe('pending')
    expect(fakeServer.reports.size).toBe(0)

    const result = await pushOutbox({ userId: USER })

    const report = await db.reports.get(id)
    expect(result.sentCount).toBe(1)
    expect(report.syncStatus).toBe('sent')
    expect(report.onServer).toBe(true)
    expect(fakeServer.reports.get(report.uuid)).toMatchObject({
      title: 'Lamp out',
      status: 'new',
      reporter_id: USER,
    })
    expect(await db.outbox.count()).toBe(0)
  })

  it('is given to the signed-in user on its first sync', async () => {
    const id = await createReport({ title: 'Bench broken', category: 'furniture' })
    expect((await db.reports.get(id)).reporterId).toBeNull()

    await pushOutbox({ userId: USER })

    expect((await db.reports.get(id)).reporterId).toBe(USER)
  })

  it('uploads the report row before its photo file, and the file before the photo row', async () => {
    const id = await createReport({ title: 'Graffiti', category: 'graffiti' }, [photo()])

    await pushOutbox({ userId: USER })

    expect(fakeServer.calls).toEqual(['insertReport', 'uploadPhotoFile', 'insertPhotoRow'])
    const report = await db.reports.get(id)
    const [localPhoto] = await db.photos.where('reportId').equals(id).toArray()
    expect(fakeServer.files.has(`${report.uuid}/${localPhoto.uuid}.jpg`)).toBe(true)
    expect(fakeServer.photos.get(localPhoto.uuid)).toMatchObject({
      report_id: report.uuid,
      kind: 'before',
      uploaded_by: USER,
    })
    expect(localPhoto.onServer).toBe(true)
  })

  it('sends an edit made after the first upload as an update', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await pushOutbox({ userId: USER })

    await updateReport(id, { title: 'Lamp out by the library' })
    expect((await db.reports.get(id)).syncStatus).toBe('pending')
    await pushOutbox({ userId: USER })

    const report = await db.reports.get(id)
    expect(fakeServer.reports.get(report.uuid).title).toBe('Lamp out by the library')
    expect(report.syncStatus).toBe('sent')
  })

  it('keeps one saveReport entry per report however many edits are made', async () => {
    const id = await createReport({ title: 'A', category: 'other' })
    await updateReport(id, { title: 'B' })
    await updateReport(id, { title: 'C' })

    const entries = await db.outbox.toArray()
    expect(entries.map((entry) => entry.op)).toEqual(['saveReport'])

    await pushOutbox({ userId: USER })
    expect(fakeServer.reports.get((await db.reports.get(id)).uuid).title).toBe('C')
  })
})

describe('push: retry with backoff', () => {
  it('a network failure keeps the entry, counts the attempt and stops the queue', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' }, [photo()])
    fakeServer.failNext('insertReport', networkError())

    const now = 1_000_000
    const result = await pushOutbox({ userId: USER, now })

    const [head, next] = await db.outbox.toArray()
    expect(head).toMatchObject({ op: 'saveReport', attempts: 1, lastError: 'Failed to fetch' })
    expect(head.nextAttemptAt).toBeGreaterThan(now)
    // The photo was not tried: it must not reach the server before its report.
    expect(next.op).toBe('uploadPhoto')
    expect(fakeServer.calls).toEqual(['insertReport'])
    expect(result.retryAt).toBe(head.nextAttemptAt)
    expect(result.error).toBe('Failed to fetch')
    expect((await db.reports.get(id)).syncStatus).toBe('pending')
  })

  it('waits for the backoff time, then succeeds', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    fakeServer.failNext('insertReport', networkError())

    const first = await pushOutbox({ userId: USER, now: 1_000_000 })
    // Too early: nothing is sent.
    const early = await pushOutbox({ userId: USER, now: first.retryAt - 1 })
    expect(early.retryAt).toBe(first.retryAt)
    expect(fakeServer.calls).toEqual(['insertReport'])

    const later = await pushOutbox({ userId: USER, now: first.retryAt })
    expect(later.sentCount).toBe(1)
    expect((await db.reports.get(id)).syncStatus).toBe('sent')
  })

  it('waits longer after each failure', async () => {
    await createReport({ title: 'Lamp out', category: 'lighting' })
    const delays = []
    let now = 0

    for (let attempt = 0; attempt < 4; attempt += 1) {
      fakeServer.failNext('insertReport', networkError())
      const result = await pushOutbox({ userId: USER, now })
      delays.push(result.retryAt - now)
      now = result.retryAt
    }

    // 2 s, 4 s, 8 s, 16 s, each ±20 %.
    expect(delays[0]).toBeGreaterThanOrEqual(1600)
    expect(delays[0]).toBeLessThanOrEqual(2400)
    expect(delays[3]).toBeGreaterThanOrEqual(12800)
    expect(delays[3]).toBeLessThanOrEqual(19200)
    expect((await db.outbox.toArray())[0].attempts).toBe(4)
  })

  it('a refusal drops the entry, shows the reason and goes on with the queue', async () => {
    const refused = await createReport({ title: 'A', category: 'other' })
    const fine = await createReport({ title: 'B', category: 'other' })
    fakeServer.failNext('insertReport', refusal())

    const result = await pushOutbox({ userId: USER })

    expect(result.rejected).toBe(1)
    expect((await db.reports.get(refused)).syncError).toBe("You don't have permission to do this.")
    expect((await db.reports.get(fine)).syncStatus).toBe('sent')
    expect(await db.outbox.count()).toBe(0)
    // Only the accepted report counts for "N reports sent".
    expect(result.sentCount).toBe(1)
  })

  it('a refused status change says so and is rolled back to the server copy at once', async () => {
    const id = await createReport({ title: 'A', category: 'other' })
    await pushOutbox({ userId: USER })
    await setStatus(id, 'in_progress')
    expect((await db.reports.get(id)).status).toBe('in_progress')
    fakeServer.failNext('compareAndSetStatus', refusal('42501', 'Only Estates staff can change the status'))

    await pushOutbox({ userId: USER })

    expect(await db.reports.get(id)).toMatchObject({
      syncError: "You don't have permission to do this.",
      status: 'new',
    })
    expect(fakeServer.calls).toContain('fetchReportById')
  })
})

describe('push: deletes', () => {
  it('a deleted report removes its row first, then the files', async () => {
    const id = await createReport({ title: 'A', category: 'other' }, [photo()])
    await pushOutbox({ userId: USER })
    const { uuid } = await db.reports.get(id)
    fakeServer.calls.length = 0

    await deleteReport(id)
    await pushOutbox({ userId: USER })

    expect(fakeServer.calls).toEqual(['deleteReportRow', 'removePhotoFiles'])
    expect(fakeServer.reports.has(uuid)).toBe(false)
    expect(fakeServer.files.size).toBe(0)
  })

  it('keeps the files when the server refuses the delete (Estates took it on meanwhile)', async () => {
    const id = await createReport({ title: 'A', category: 'other' }, [photo()])
    await pushOutbox({ userId: USER })
    const { uuid } = await db.reports.get(id)
    fakeServer.editReport(uuid, { status: 'in_progress' })

    await deleteReport(id) // still "new" on this offline device
    await pushOutbox({ userId: USER })

    expect(fakeServer.reports.has(uuid)).toBe(true)
    expect(fakeServer.files.size).toBe(1)
    expect(await db.outbox.count()).toBe(0)
  })

  it('a report deleted before it was ever sent is never created on the server', async () => {
    const id = await createReport({ title: 'A', category: 'other' }, [photo()])
    await deleteReport(id)

    await pushOutbox({ userId: USER })

    expect(fakeServer.calls).not.toContain('insertReport')
    expect(fakeServer.calls).not.toContain('uploadPhotoFile')
    expect(await db.outbox.count()).toBe(0)
  })

  it('a removed photo is deleted on the server', async () => {
    const id = await createReport({ title: 'A', category: 'other' })
    const photoId = await addPhoto(id, photo())
    await pushOutbox({ userId: USER })
    const { uuid } = await db.photos.get(photoId)

    await deletePhoto(photoId)
    await pushOutbox({ userId: USER })

    expect(fakeServer.photos.has(uuid)).toBe(false)
    expect(fakeServer.files.size).toBe(0)
    expect((await db.reports.get(id)).syncStatus).toBe('sent')
  })
})
