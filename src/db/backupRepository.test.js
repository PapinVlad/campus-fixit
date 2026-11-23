// @vitest-environment node
// Node's own Blob survives the copy into fake-indexeddb; the jsdom Blob does not.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup } from './backupRepository.js'
import { db } from './db.js'
import { pushOutbox } from '../sync/push.js'
import { fakeServer } from '../test/fakeSyncServer.js'
import { createReport, getPhotosForReport, getReport, setStatus, updateReport } from './reportsRepository.js'

function fakePhoto(text = 'full-size') {
  return {
    blob: new Blob([text], { type: 'image/jpeg' }),
    thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  }
}

const brokenLight = { title: 'Broken street light', category: 'lighting' }
const bin = { title: 'Overflowing bin', category: 'litter' }

async function wipe() {
  await db.delete()
  await db.open()
}

// The file on disk is text, so the tests pass the backup through JSON too.
async function exportAsFile() {
  return JSON.parse(JSON.stringify(await exportBackup()))
}

beforeEach(wipe)

describe('exportBackup', () => {
  it('contains every report and photo, with the photos as text', async () => {
    const id = await createReport(brokenLight, [fakePhoto(), fakePhoto()])
    await createReport(bin)

    const backup = await exportAsFile()

    expect(backup).toMatchObject({ app: 'campus-fixit', version: 2 })
    expect(backup.reports).toHaveLength(2)
    expect(backup.photos).toHaveLength(2)
    expect(backup.photos[0].reportId).toBe(id)
    expect(backup.photos[0].blob).toMatch(/^data:image\/jpeg;base64,/)
  })
})

describe('importBackup', () => {
  it('restores reports and photos after the data was lost', async () => {
    const id = await createReport(
      { ...brokenLight, lat: 55.8437, lng: -4.4299, accuracy: 8, heading: 47 },
      [fakePhoto('the real picture')],
    )
    const backup = await exportAsFile()
    await wipe()

    const result = await importBackup(backup)

    expect(result).toEqual({ added: 1, updated: 0, skipped: 0 })
    expect(await getReport(id)).toMatchObject({ title: 'Broken street light', heading: 47 })
    const [photo] = await getPhotosForReport(id)
    expect(photo.blob).toBeInstanceOf(Blob)
    expect(photo.blob.type).toBe('image/jpeg')
    expect(await photo.blob.text()).toBe('the real picture')
    expect(await photo.thumb.text()).toBe('thumb')
  })

  it('leaves a report alone when the device already has the same version', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])
    const backup = await exportAsFile()

    const result = await importBackup(backup)

    expect(result).toEqual({ added: 0, updated: 0, skipped: 1 })
    expect(await db.reports.count()).toBe(1)
    expect(await getPhotosForReport(id)).toHaveLength(1)
  })

  it('keeps the device version when it is newer than the file', async () => {
    const id = await createReport(brokenLight)
    const backup = await exportAsFile()
    await db.reports.update(id, { title: 'Edited later', updatedAt: Date.now() + 1000 })

    const result = await importBackup(backup)

    expect(result.skipped).toBe(1)
    expect((await getReport(id)).title).toBe('Edited later')
  })

  it('replaces the report and its photos when the file is newer', async () => {
    const id = await createReport(brokenLight, [fakePhoto('old picture')])
    const backup = await exportAsFile()
    backup.reports[0].title = 'Edited on the other copy'
    backup.reports[0].updatedAt += 1000
    backup.photos[0].kind = 'after'

    const result = await importBackup(backup)

    expect(result).toEqual({ added: 0, updated: 1, skipped: 0 })
    expect((await getReport(id)).title).toBe('Edited on the other copy')
    const photos = await getPhotosForReport(id)
    expect(photos).toHaveLength(1)
    expect(photos[0].kind).toBe('after')
  })

  it('adds a report from another phone under a new id when the id is taken', async () => {
    // The other phone's report 1 ...
    await createReport(bin, [fakePhoto('bin picture')])
    const backup = await exportAsFile()
    backup.reports[0].createdAt += 5000
    await wipe()
    // ... and this phone's own report 1, a different one.
    const localId = await createReport(brokenLight, [fakePhoto('light picture')])
    expect(localId).toBe(backup.reports[0].id)

    const result = await importBackup(backup)

    expect(result).toEqual({ added: 1, updated: 0, skipped: 0 })
    expect((await getReport(localId)).title).toBe('Broken street light')
    const imported = await db.reports.where('category').equals('litter').first()
    expect(imported.id).not.toBe(localId)
    const [photo] = await getPhotosForReport(imported.id)
    expect(await photo.blob.text()).toBe('bin picture')
    // The local report still has its own photo, and only that one.
    const localPhotos = await getPhotosForReport(localId)
    expect(localPhotos).toHaveLength(1)
    expect(await localPhotos[0].blob.text()).toBe('light picture')
  })

  it('does not add the same report twice when a file is imported again', async () => {
    await createReport(bin)
    const backup = await exportAsFile()
    backup.reports[0].createdAt += 5000
    await wipe()
    await createReport(brokenLight)

    await importBackup(backup)
    const second = await importBackup(backup)

    expect(second).toEqual({ added: 0, updated: 0, skipped: 1 })
    expect(await db.reports.count()).toBe(2)
  })

  it('never deletes a report that is not in the file', async () => {
    await createReport(brokenLight)
    const backup = await exportAsFile()
    const extraId = await createReport(bin)

    await importBackup(backup)

    expect(await getReport(extraId)).toBeDefined()
  })

  it('rejects a file that is not a Campus FixIt backup and changes nothing', async () => {
    const id = await createReport(brokenLight)

    await expect(importBackup({ hello: 'world' })).rejects.toThrow('Not a Campus FixIt backup')
    await expect(importBackup(null)).rejects.toThrow()
    await expect(
      importBackup({ app: 'campus-fixit', reports: [{ title: 'no id' }], photos: [] }),
    ).rejects.toThrow()

    expect(await db.reports.count()).toBe(1)
    expect((await getReport(id)).title).toBe('Broken street light')
  })

  it('imports nothing when one photo in the file is broken', async () => {
    await createReport(brokenLight, [fakePhoto()])
    await createReport(bin, [fakePhoto()])
    const backup = await exportAsFile()
    backup.photos[1].blob = 'data:image/jpeg;base64,***not base64***'
    await wipe()

    await expect(importBackup(backup)).rejects.toThrow()

    expect(await db.reports.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
  })

  it('keeps an offline edit waiting after a round trip', async () => {
    const id = await createReport(brokenLight)
    await updateReport(id, { title: 'Street light flickering' })
    const backup = await exportAsFile()
    await wipe()

    await importBackup(backup)

    expect((await getReport(id)).syncStatus).toBe('pending')
  })
})

describe('importBackup goes through the outbox (S4a-2)', () => {
  const ME = 'user-1'

  // A backup as another device (or another user) would have written it.
  async function backupFromElsewhere(build) {
    await build()
    const backup = await exportAsFile()
    await wipe()
    return backup
  }

  it('gives an imported report a new uuid and no owner, and queues it like a new write', async () => {
    const backup = await backupFromElsewhere(() => createReport(brokenLight, [fakePhoto()]))
    backup.reports[0].reporterId = 'someone-else'
    backup.reports[0].onServer = true
    backup.reports[0].syncStatus = 'sent'

    await importBackup(backup, { userId: ME })

    const [report] = await db.reports.toArray()
    expect(report.uuid).not.toBe(backup.reports[0].uuid)
    expect(report).toMatchObject({ reporterId: null, onServer: false, syncStatus: 'pending' })
    const [photo] = await db.photos.toArray()
    expect(photo.uuid).not.toBe(backup.photos[0].uuid)
    const ops = (await db.outbox.orderBy('id').toArray()).map((entry) => entry.op)
    expect(ops).toEqual(['saveReport', 'uploadPhoto'])
  })

  it('is sent to the server as a new report owned by the signed-in user', async () => {
    const backup = await backupFromElsewhere(() => createReport(brokenLight, [fakePhoto()]))
    backup.reports[0].reporterId = 'someone-else'

    await importBackup(backup, { userId: ME })
    await pushOutbox({ userId: ME })

    const [report] = await db.reports.toArray()
    expect(report).toMatchObject({ reporterId: ME, syncStatus: 'sent' })
    const row = fakeServer.reports.get(report.uuid)
    expect(row).toMatchObject({ reporter_id: ME, status: 'new', title: 'Broken street light' })
    // The other user's id from the file never reached the server.
    expect(fakeServer.reports.has(backup.reports[0].uuid)).toBe(false)
    expect(fakeServer.photos.size).toBe(1)
  })

  it('queues a status other than "new" as its own change, for the server to accept or refuse', async () => {
    const backup = await backupFromElsewhere(async () => {
      const id = await createReport(brokenLight)
      await setStatus(id, 'resolved')
    })

    await importBackup(backup, { userId: ME })

    const statusEntry = (await db.outbox.toArray()).find((entry) => entry.op === 'setStatus')
    expect(statusEntry).toMatchObject({ from: 'new', to: 'resolved' })
  })

  it("never overwrites someone else's report on this device: the file's copy is added as new", async () => {
    const id = await createReport(brokenLight)
    const backup = await exportAsFile()
    backup.reports[0].title = 'Changed in the file'
    backup.reports[0].updatedAt += 1000
    // Since the export, the report turned out to be someone else's.
    await db.reports.update(id, { reporterId: 'someone-else' })

    const result = await importBackup(backup, { userId: ME })

    expect(result).toEqual({ added: 1, updated: 0, skipped: 0 })
    expect((await getReport(id)).title).toBe('Broken street light')
    expect(await db.reports.count()).toBe(2)
  })

  it('updating my own report queues the edit, the old photos out and the new ones in', async () => {
    const id = await createReport(brokenLight, [fakePhoto('old')])
    const backup = await exportAsFile()
    backup.reports[0].updatedAt += 1000
    await db.outbox.clear()

    await importBackup(backup, { userId: ME })

    const ops = (await db.outbox.orderBy('id').toArray()).map((entry) => entry.op)
    expect(ops).toEqual(['saveReport', 'deletePhoto', 'uploadPhoto'])
    expect((await getReport(id)).syncStatus).toBe('pending')
  })

  it('skips photos that were never downloaded when exporting', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])
    await db.photos.add({ reportId: id, uuid: crypto.randomUUID(), blob: null, thumb: null, needsDownload: true })

    const backup = await exportAsFile()

    expect(backup.photos).toHaveLength(1)
  })
})
