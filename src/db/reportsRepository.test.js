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
  findNearbyOpenReport,
  findNearbyOpenReports,
  getPhotosForReport,
  getReport,
  markDuplicate,
  reopenReport,
  resolveReport,
  saveReportEdit,
  setStatus,
  takeOnReport,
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
      syncStatus: 'pending',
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

describe('every write joins the outbox (S4a-2)', () => {
  // The operations queued for one report, oldest first.
  async function queuedOps(reportId) {
    const { uuid } = await getReport(reportId)
    return (await db.outbox.where('reportUuid').equals(uuid).sortBy('id')).map((entry) => entry.op)
  }

  // A report the server has confirmed: its outbox is empty, it is 'sent'.
  async function confirmedReport(photos = []) {
    const id = await createReport(brokenLight, photos)
    await db.outbox.clear()
    await db.reports.update(id, { syncStatus: 'sent' })
    return id
  }

  it('a new report waits for the server, online or not', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])

    const report = await getReport(id)
    expect(report).toMatchObject({ syncStatus: 'pending', onServer: false, reporterId: null })
    expect(report.uuid).toMatch(/^[0-9a-f-]{36}$/)
    expect(await queuedOps(id)).toEqual(['saveReport', 'uploadPhoto'])
  })

  it('an edited field queues the report again', async () => {
    const id = await confirmedReport()

    await updateReport(id, { title: 'Street light flickering' })

    expect((await getReport(id)).syncStatus).toBe('pending')
    expect(await queuedOps(id)).toEqual(['saveReport'])
  })

  it('an edit from the form queues the report, the removed and the added photos', async () => {
    const id = await confirmedReport([fakePhoto()])
    const [oldPhoto] = await getPhotosForReport(id)

    await saveReportEdit(
      id,
      { title: 'Street light flickering' },
      { newPhotos: [fakePhoto()], removedPhotoIds: [oldPhoto.id] },
    )

    expect(await queuedOps(id)).toEqual(['saveReport', 'deletePhoto', 'uploadPhoto'])
  })

  it('a status change is queued as from → to', async () => {
    const id = await confirmedReport()

    await setStatus(id, 'in_progress')

    const [entry] = await db.outbox.toArray()
    expect(entry).toMatchObject({ op: 'setStatus', from: 'new', to: 'in_progress' })
    expect((await getReport(id)).syncStatus).toBe('pending')
  })

  it('"mark resolved" queues the status and the after photo', async () => {
    const id = await confirmedReport()

    await resolveReport(id, fakePhoto())

    // The photo first: the server only resolves a report that has one.
    expect(await queuedOps(id)).toEqual(['uploadPhoto', 'setStatus'])
  })

  it('an added or removed photo queues the photo and touches the report', async () => {
    const id = await confirmedReport([fakePhoto()])
    const [photo] = await getPhotosForReport(id)
    await db.reports.update(id, { updatedAt: 1 })

    await addPhoto(id, fakePhoto())
    await deletePhoto(photo.id)

    const report = await getReport(id)
    expect(report.syncStatus).toBe('pending')
    expect(report.updatedAt).toBeGreaterThan(1)
    expect(await queuedOps(id)).toEqual(['uploadPhoto', 'deletePhoto'])
  })

  it('a deleted report queues one delete with its photo ids', async () => {
    const id = await confirmedReport([fakePhoto(), fakePhoto()])
    const photos = await getPhotosForReport(id)
    const { uuid } = await getReport(id)

    await deleteReport(id)

    const [entry] = await db.outbox.toArray()
    expect(entry).toMatchObject({ op: 'deleteReport', reportUuid: uuid })
    expect(entry.photoUuids).toEqual(photos.map((photo) => photo.uuid))
  })

  it('a new write clears an old "not accepted" message', async () => {
    const id = await confirmedReport()
    await db.reports.update(id, { syncError: 'The server did not accept this change.' })

    await updateReport(id, { title: 'Again' })

    expect((await getReport(id)).syncError).toBeNull()
  })
})

describe('location source and heading trust', () => {
  it("stores a point picked on the map as 'manual' without an accuracy", async () => {
    const id = await createReport({
      ...brokenLight,
      lat: 55.8437,
      lng: -4.4299,
      accuracy: null,
      locationSource: 'manual',
    })

    expect(await getReport(id)).toMatchObject({ locationSource: 'manual', accuracy: null })
  })

  it('stores the location source of each photo', async () => {
    const id = await createReport(brokenLight, [
      { ...fakePhoto(), ...evidence, source: 'camera' },
      { ...fakePhoto(), lat: 55.8437, lng: -4.4299, locationSource: 'manual' },
      fakePhoto(),
    ])

    const photos = await getPhotosForReport(id)
    expect(photos.map((photo) => photo.locationSource)).toEqual(['gps', 'manual', null])
  })

  it('stores whether the heading was north-referenced and calibrated', async () => {
    const id = await createReport(
      { ...brokenLight, heading: 47, headingAbsolute: true, needsCalibration: true },
      [{ ...fakePhoto(), ...evidence, headingAbsolute: true }],
    )

    expect(await getReport(id)).toMatchObject({ headingAbsolute: true, needsCalibration: true })
    const [photo] = await getPhotosForReport(id)
    expect(photo).toMatchObject({ headingAbsolute: true, needsCalibration: false })
  })

  it('treats a heading as not north-referenced unless told otherwise', async () => {
    const id = await createReport({ ...brokenLight, heading: 47 })

    expect((await getReport(id)).headingAbsolute).toBe(false)
  })
})

describe('findNearbyOpenReport', () => {
  const here = { lat: 55.8438, lng: -4.4299 }
  // One degree of latitude is about 111 km, so 0.0001° is about 11 m.
  const elevenMetresNorth = { lat: 55.8439, lng: -4.4299 }
  const fiftyMetresNorth = { lat: 55.84425, lng: -4.4299 }

  it('finds an open report of the same category within 25 m', async () => {
    const id = await createReport({ ...brokenLight, ...elevenMetresNorth })

    const found = await findNearbyOpenReport({ category: 'lighting', ...here })

    expect(found.report.id).toBe(id)
    expect(Math.round(found.distance)).toBe(11)
  })

  it('ignores a report that is further away', async () => {
    await createReport({ ...brokenLight, ...fiftyMetresNorth })

    expect(await findNearbyOpenReport({ category: 'lighting', ...here })).toBeNull()
  })

  it('ignores another category', async () => {
    await createReport({ ...brokenLight, ...elevenMetresNorth })

    expect(await findNearbyOpenReport({ category: 'litter', ...here })).toBeNull()
  })

  it('ignores a resolved report', async () => {
    const id = await createReport({ ...brokenLight, ...elevenMetresNorth })
    await setStatus(id, 'resolved')

    expect(await findNearbyOpenReport({ category: 'lighting', ...here })).toBeNull()
  })

  it('counts a report that is in progress as open', async () => {
    const id = await createReport({ ...brokenLight, ...elevenMetresNorth })
    await setStatus(id, 'in_progress')

    expect((await findNearbyOpenReport({ category: 'lighting', ...here })).report.id).toBe(id)
  })

  it('ignores reports without a location, and a new report without one', async () => {
    await createReport(brokenLight)
    await createReport({ ...brokenLight, ...elevenMetresNorth })

    expect(await findNearbyOpenReport({ category: 'lighting', lat: null, lng: null })).toBeNull()
    expect((await findNearbyOpenReport({ category: 'lighting', ...here })).report.lat).toBe(55.8439)
  })

  it('returns the nearest when several are close', async () => {
    await createReport({ ...brokenLight, lat: 55.84395, lng: -4.4299 })
    const nearest = await createReport({ ...brokenLight, lat: 55.84385, lng: -4.4299 })

    expect((await findNearbyOpenReport({ category: 'lighting', ...here })).report.id).toBe(nearest)
  })

  it('respects the radius it is given', async () => {
    await createReport({ ...brokenLight, ...elevenMetresNorth })

    expect(await findNearbyOpenReport({ category: 'lighting', ...here }, 5)).toBeNull()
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
  it('refuses to resolve without an "after" photo and changes nothing', async () => {
    const id = await createReport(brokenLight, [fakePhoto()])

    await expect(resolveReport(id, null)).rejects.toThrow('"after" photo')

    expect((await getReport(id)).status).toBe('new')
  })
})

describe('Estates workflow steps (S4b)', () => {
  const ESTATES = 'estates-1'

  it('"Take on" assigns the report to me and starts work', async () => {
    const id = await createReport(brokenLight)

    await takeOnReport(id, ESTATES)

    expect(await getReport(id)).toMatchObject({ status: 'in_progress', assignedTo: ESTATES })
    const step = (await db.outbox.toArray()).find((entry) => entry.op === 'setStatus')
    expect(step).toMatchObject({ from: 'new', to: 'in_progress', assignedTo: ESTATES })
  })

  it('"Resolve" stores who resolved it', async () => {
    const id = await createReport(brokenLight)

    await resolveReport(id, fakePhoto(), ESTATES)

    expect(await getReport(id)).toMatchObject({ status: 'resolved', resolvedBy: ESTATES })
  })

  it('"Mark as duplicate" closes the report and points at the original', async () => {
    const original = await createReport(brokenLight)
    const copy = await createReport(brokenLight)

    await markDuplicate(copy, original, ESTATES)

    const { uuid } = await getReport(original)
    expect(await getReport(copy)).toMatchObject({ status: 'resolved', duplicateOf: uuid })
    const step = (await db.outbox.toArray()).find((entry) => entry.op === 'setStatus')
    expect(step).toMatchObject({ to: 'resolved', duplicateOf: uuid, note: 'Duplicate of “Broken street light”' })
  })

  it('"Reopen" needs a note, which travels with the step; it clears the duplicate link', async () => {
    const original = await createReport(brokenLight)
    const id = await createReport(brokenLight)
    await markDuplicate(id, original, ESTATES)

    await expect(reopenReport(id, '   ')).rejects.toThrow('note')
    await reopenReport(id, ' Lamp failed again ')

    expect(await getReport(id)).toMatchObject({ status: 'in_progress', duplicateOf: null, resolvedBy: null })
    const steps = (await db.outbox.toArray()).filter((entry) => entry.op === 'setStatus')
    expect(steps.at(-1)).toMatchObject({ from: 'resolved', to: 'in_progress', note: 'Lamp failed again' })
  })

  it('lists open reports of the same category within 50 m, nearest first, without itself', async () => {
    const here = { ...brokenLight, lat: 55.8438, lng: -4.4299, accuracy: 5 }
    const self = await createReport(here)
    const near = await createReport({ ...here, lat: 55.8439 }) // ~11 m
    const nearer = await createReport({ ...here, lng: -4.42995 }) // ~3 m
    await createReport({ ...here, lat: 55.8445 }) // ~78 m: too far
    await createReport({ ...here, category: 'litter' }) // other category
    const closed = await createReport(here)
    await setStatus(closed, 'resolved')

    const found = await findNearbyOpenReports(here, 50, self)

    expect(found.map(({ report }) => report.id)).toEqual([nearer, near])
    expect(found[0].distance).toBeLessThan(found[1].distance)
  })
})
