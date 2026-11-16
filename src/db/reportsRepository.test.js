// @vitest-environment node
// The data layer has no DOM. Node's own Blob survives the copy into
// fake-indexeddb; the jsdom Blob does not (it comes back as an empty object).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db.js'
import {
  addPhoto,
  createReport,
  deletePhoto,
  deleteReport,
  getPhotosForReport,
  getReport,
  resolveReport,
  saveReportEdit,
  sendPendingReports,
  setStatus,
  updateReport,
} from './reportsRepository.js'

function fakePhoto() {
  return {
    blob: new Blob(['full-size'], { type: 'image/jpeg' }),
    thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  }
}

// What the evidence camera records with each photo.
const evidence = { lat: 55.8437, lng: -4.4299, accuracy: 8, heading: 47, tilt: -12, createdAt: 1000 }

const brokenLight = {
  title: 'Broken street light',
  description: 'Car park B, near the entrance',
  category: 'lighting',
}

// Every test starts with an empty database.
beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('createReport', () => {
  it('saves the report with default status and timestamps', async () => {
    const id = await createReport(brokenLight)

    const report = await getReport(id)
    expect(report).toMatchObject({
      id,
      title: 'Broken street light',
      description: 'Car park B, near the entrance',
      category: 'lighting',
      status: 'new',
      syncStatus: 'sent',
      resolvedAt: null,
      lat: null,
      lng: null,
      heading: null,
      tilt: null,
    })
    expect(report.createdAt).toBeTypeOf('number')
    expect(report.updatedAt).toBe(report.createdAt)
  })

  it('saves the photos that were picked with the report', async () => {
    const id = await createReport(brokenLight, [fakePhoto(), fakePhoto()])

    const photos = await getPhotosForReport(id)
    expect(photos).toHaveLength(2)
    expect(photos[0]).toMatchObject({ reportId: id, kind: 'before' })
    // Stored as binary Blobs, not as base64 strings.
    expect(photos[0].blob).toBeInstanceOf(Blob)
    expect(photos[0].blob.type).toBe('image/jpeg')
    expect(photos[0].thumb).toBeInstanceOf(Blob)
  })

  it('saves the location and camera direction recorded by the evidence camera', async () => {
    const id = await createReport(
      { ...brokenLight, lat: 55.8437, lng: -4.4299, accuracy: 8, heading: 47, tilt: -12 },
      [{ ...fakePhoto(), ...evidence }],
    )

    expect(await getReport(id)).toMatchObject({
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
      locationSource: 'gps',
      heading: 47,
      tilt: -12,
    })
    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject(evidence)
  })

  it('leaves the location source empty when there are no coordinates', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])

    expect((await getReport(id)).locationSource).toBeNull()
    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject({ heading: null, tilt: null })
    expect(photo.createdAt).toBeTypeOf('number')
  })

  it('saves nothing when a photo cannot be stored', async () => {
    // A function cannot be cloned into IndexedDB, so adding this photo fails.
    const badPhoto = { blob: () => {}, thumb: null }

    await expect(createReport(brokenLight, [badPhoto])).rejects.toThrow()

    expect(await db.reports.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
  })
})

describe('getReport', () => {
  it('returns undefined for an id that does not exist', async () => {
    expect(await getReport(999)).toBeUndefined()
  })
})

describe('updateReport', () => {
  it('changes only the given fields and refreshes updatedAt', async () => {
    const id = await createReport(brokenLight)
    await db.reports.update(id, { updatedAt: 1 })

    await updateReport(id, { title: 'Street light flickering', category: 'other' })

    const report = await getReport(id)
    expect(report.title).toBe('Street light flickering')
    expect(report.category).toBe('other')
    expect(report.description).toBe('Car park B, near the entrance')
    expect(report.updatedAt).toBeGreaterThan(1)
  })
})

describe('saveReportEdit', () => {
  it('changes the fields, removes and adds photos in one call', async () => {
    const id = await createReport(brokenLight, [fakePhoto(), fakePhoto()])
    await db.reports.update(id, { updatedAt: 1 })
    const [removed, kept] = await getPhotosForReport(id)

    await saveReportEdit(
      id,
      { title: 'Street light flickering' },
      { newPhotos: [fakePhoto()], removedPhotoIds: [removed.id] },
    )

    const report = await getReport(id)
    expect(report.title).toBe('Street light flickering')
    expect(report.updatedAt).toBeGreaterThan(1)

    const photoIds = (await getPhotosForReport(id)).map((photo) => photo.id)
    expect(photoIds).toHaveLength(2)
    expect(photoIds).toContain(kept.id)
    expect(photoIds).not.toContain(removed.id)
  })

  it('saves where and in which direction a photo added in the edit was taken', async () => {
    const id = await createReport(brokenLight)

    await saveReportEdit(id, {}, { newPhotos: [{ ...fakePhoto(), ...evidence }] })

    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject(evidence)
  })

  it('rolls back the whole edit when a new photo cannot be stored', async () => {
    const id = await createReport(brokenLight, [fakePhoto(), fakePhoto()])
    const before = await getPhotosForReport(id)
    // A function cannot be cloned into IndexedDB, so adding this photo fails.
    const badPhoto = { blob: () => {}, thumb: null }

    await expect(
      saveReportEdit(
        id,
        { title: 'Street light flickering' },
        { newPhotos: [badPhoto], removedPhotoIds: [before[0].id] },
      ),
    ).rejects.toThrow()

    // The add is the last step: the title change and the delete before it are undone.
    expect((await getReport(id)).title).toBe('Broken street light')
    const after = await getPhotosForReport(id)
    expect(after.map((photo) => photo.id)).toEqual(before.map((photo) => photo.id))
  })

  it('adds no photos when the report does not exist', async () => {
    await expect(
      saveReportEdit(999, { title: 'Ghost' }, { newPhotos: [fakePhoto()] }),
    ).rejects.toThrow('not found')

    expect(await db.photos.count()).toBe(0)
  })
})

describe('setStatus', () => {
  it('records when a report was resolved', async () => {
    const id = await createReport(brokenLight)

    await setStatus(id, 'in_progress')
    expect(await getReport(id)).toMatchObject({ status: 'in_progress', resolvedAt: null })

    await setStatus(id, 'resolved')
    const resolved = await getReport(id)
    expect(resolved.status).toBe('resolved')
    expect(resolved.resolvedAt).toBeTypeOf('number')
  })

  it('clears resolvedAt when a resolved report is reopened', async () => {
    const id = await createReport(brokenLight)
    await setStatus(id, 'resolved')

    await setStatus(id, 'new')

    expect(await getReport(id)).toMatchObject({ status: 'new', resolvedAt: null })
  })
})

describe('deleteReport', () => {
  it('removes the report', async () => {
    const id = await createReport(brokenLight)

    await deleteReport(id)

    expect(await getReport(id)).toBeUndefined()
  })

  it('removes the photos of that report and keeps the photos of other reports', async () => {
    const deletedId = await createReport(brokenLight, [fakePhoto(), fakePhoto()])
    const keptId = await createReport({ title: 'Graffiti', category: 'graffiti' }, [fakePhoto()])

    await deleteReport(deletedId)

    expect(await getPhotosForReport(deletedId)).toHaveLength(0)
    expect(await getPhotosForReport(keptId)).toHaveLength(1)
    expect(await db.photos.count()).toBe(1)
  })
})

describe('photos', () => {
  it('adds a photo to an existing report', async () => {
    const id = await createReport(brokenLight)

    await addPhoto(id, { ...fakePhoto(), kind: 'after' })

    const photos = await getPhotosForReport(id)
    expect(photos).toHaveLength(1)
    expect(photos[0].kind).toBe('after')
  })

  it('saves where and in which direction an added photo was taken', async () => {
    const id = await createReport(brokenLight)

    await addPhoto(id, { ...fakePhoto(), ...evidence })

    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject(evidence)
  })

  it('stores an uploaded photo without a direction', async () => {
    const id = await createReport(brokenLight)

    await addPhoto(id, { ...fakePhoto(), source: 'upload' })

    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject({
      source: 'upload',
      lat: null,
      lng: null,
      accuracy: null,
      heading: null,
      tilt: null,
    })
  })

  it('records that a photo came from the evidence camera', async () => {
    const id = await createReport(brokenLight)

    await addPhoto(id, { ...fakePhoto(), ...evidence, source: 'camera' })

    const [photo] = await getPhotosForReport(id)
    expect(photo.source).toBe('camera')
  })

  it('deletes a single photo', async () => {
    const id = await createReport(brokenLight, [fakePhoto(), fakePhoto()])
    const [first] = await getPhotosForReport(id)

    await deletePhoto(first.id)

    expect(await getPhotosForReport(id)).toHaveLength(1)
  })
})

describe('offline queue', () => {
  it("marks a report saved without a connection as 'pending'", async () => {
    const id = await createReport(brokenLight, [], { online: false })

    expect((await getReport(id)).syncStatus).toBe('pending')
  })

  it("marks a report saved with a connection as 'sent'", async () => {
    const id = await createReport(brokenLight, [], { online: true })

    expect((await getReport(id)).syncStatus).toBe('sent')
  })

  it('sends every pending report and says how many', async () => {
    const first = await createReport(brokenLight, [], { online: false })
    const second = await createReport(brokenLight, [], { online: false })
    await createReport(brokenLight)

    expect(await sendPendingReports()).toBe(2)

    expect((await getReport(first)).syncStatus).toBe('sent')
    expect((await getReport(second)).syncStatus).toBe('sent')
  })

  it('does nothing when the queue is empty, and leaves old local reports alone', async () => {
    const id = await createReport(brokenLight)
    await db.reports.update(id, { syncStatus: 'local' })

    expect(await sendPendingReports()).toBe(0)

    expect((await getReport(id)).syncStatus).toBe('local')
  })
})

describe('resolveReport', () => {
  it('sets the status and stores the photo as "after"', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])

    await resolveReport(id, { ...fakePhoto(), ...evidence, source: 'camera' })

    const report = await getReport(id)
    expect(report.status).toBe('resolved')
    expect(report.resolvedAt).toBeTypeOf('number')
    const photos = await getPhotosForReport(id)
    expect(photos.map((photo) => photo.kind)).toEqual(['before', 'after'])
    expect(photos[1]).toMatchObject({ source: 'camera', heading: 47 })
  })

  it('resolves without a photo', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])

    await resolveReport(id)

    expect((await getReport(id)).status).toBe('resolved')
    expect(await getPhotosForReport(id)).toHaveLength(1)
  })

  it('leaves the status unchanged when the photo cannot be stored', async () => {
    const id = await createReport(brokenLight)
    // A function cannot be cloned into IndexedDB, so adding this photo fails.
    const badPhoto = { blob: () => {}, thumb: null }

    await expect(resolveReport(id, badPhoto)).rejects.toThrow()

    expect((await getReport(id)).status).toBe('new')
    expect(await db.photos.count()).toBe(0)
  })

  it('fails for a report that does not exist and saves no photo', async () => {
    await expect(resolveReport(999, fakePhoto())).rejects.toThrow('Report 999 not found')

    expect(await db.photos.count()).toBe(0)
  })
})
