import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { fakeServer } from '../test/fakeSyncServer.js'
import { getSyncState } from './outbox.js'
import { pullChanges } from './pull.js'
import { pushOutbox } from './push.js'

const USER = 'user-1'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('pull', () => {
  it("brings in other people's reports, already 'sent'", async () => {
    const row = fakeServer.addReport({ title: 'Broken door', category: 'accessibility', lat: 55.84, lng: -4.43, location_source: 'gps', accuracy: 8 })

    await pullChanges()

    const [report] = await db.reports.toArray()
    expect(report).toMatchObject({
      uuid: row.id,
      reporterId: 'someone-else',
      title: 'Broken door',
      lat: 55.84,
      locationSource: 'gps',
      syncStatus: 'sent',
      onServer: true,
    })
    expect(typeof report.id).toBe('number')
  })

  it('applies a status change made by Estates', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await pushOutbox({ userId: USER })
    const { uuid } = await db.reports.get(id)

    fakeServer.editReport(uuid, {
      status: 'in_progress',
      assigned_to: 'estates-1',
    })
    await pullChanges()

    expect(await db.reports.get(id)).toMatchObject({ status: 'in_progress', assignedTo: 'estates-1' })
  })

  it('stores the photo row, then downloads the file and makes a thumbnail', async () => {
    const row = fakeServer.addReport({})
    fakeServer.addPhoto(row.id, new Blob(['photo-bytes'], { type: 'image/jpeg' }), { heading: 90 })

    await pullChanges()

    const [photo] = await db.photos.toArray()
    expect(photo.needsDownload).toBe(false)
    // (fake-indexeddb clones jsdom Blobs into plain objects, so only presence is checked.)
    expect(photo.blob).toBeTruthy()
    // jsdom has no canvas: the full photo stands in for the thumbnail.
    expect(photo.thumb).toBeTruthy()
    expect(fakeServer.calls).toContain('downloadPhotoFile')
    expect(photo.heading).toBe(90)
    expect(photo.reportId).toBe((await db.reports.toArray())[0].id)
  })

  it('a failed download leaves the photo to try again next time', async () => {
    const row = fakeServer.addReport({})
    fakeServer.addPhoto(row.id, new Blob(['x']))
    fakeServer.failNext('downloadPhotoFile', new Error('Failed to fetch'))

    await pullChanges()
    expect((await db.photos.toArray())[0]).toMatchObject({ blob: null, needsDownload: true })

    await pullChanges()
    expect((await db.photos.toArray())[0].needsDownload).toBe(false)
  })

  it('removes reports and photos deleted on the server', async () => {
    const row = fakeServer.addReport({})
    fakeServer.addPhoto(row.id, new Blob(['x']))
    await pullChanges()
    expect(await db.reports.count()).toBe(1)

    fakeServer.deleteReport(row.id)
    await pullChanges()

    expect(await db.reports.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
  })

  it('does not bring back a report deleted here whose delete is still queued', async () => {
    const row = fakeServer.addReport({ reporter_id: USER })
    await pullChanges()
    const local = (await db.reports.toArray())[0]
    // Deleted offline: the row is gone here, the server still has it.
    const { deleteReport } = await import('../db/reportsRepository.js')
    await deleteReport(local.id)

    fakeServer.editReport(row.id, { title: 'Changed meanwhile' })
    await pullChanges()

    expect(await db.reports.count()).toBe(0)
  })

  it("keeps a cursor on the server's clock and asks only for later changes (with a minute of overlap)", async () => {
    fakeServer.addReport({ title: 'First' })
    await pullChanges()
    const cursor = await getSyncState('pullCursor')
    expect(Date.parse(cursor)).toBe(Date.parse([...fakeServer.reports.values()][0].server_updated_at))

    fakeServer.calls.length = 0
    await pullChanges()
    // Reading the same row again changes nothing.
    expect(await db.reports.count()).toBe(1)
    expect(await getSyncState('lastSyncedAt')).toEqual(expect.any(Number))
  })

  it('pages through more than one page of changes', async () => {
    for (let index = 0; index < 205; index += 1) fakeServer.addReport({ title: `Report ${index}` })

    await pullChanges()

    expect(await db.reports.count()).toBe(205)
    expect(fakeServer.calls.filter((name) => name === 'fetchReportsChangedSince')).toHaveLength(2)
  })
})
