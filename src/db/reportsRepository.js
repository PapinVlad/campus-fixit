import { distanceMetres } from '../lib/location.js'
import { enqueue } from '../sync/outbox.js'
import {
  deletePhotoEntry,
  deleteReportEntry,
  saveReportEntry,
  setStatusEntry,
  uploadPhotoEntry,
} from '../sync/outboxEntries.js'
import { db } from './db.js'

// All writes to reports and photos go through these functions.
// Components never import `db` directly.
//
// Every write also puts an entry in the outbox, in the same transaction:
// the sync engine (src/sync) sends it to the server later. Until the server
// confirms, the report is 'pending'; only the sync engine sets 'sent'.

// The tables every write transaction needs.
const WRITE_TABLES = [db.reports, db.photos, db.outbox]

// The fields every write to a report gets: a fresh updatedAt (it decides
// "last write wins" on the server), a place in the queue, and no old error.
function touch() {
  return { updatedAt: Date.now(), syncStatus: 'pending', syncError: null }
}

// 'gps' unless the caller says otherwise ('manual' = a point picked on the map).
function sourceOf(lat, lng, locationSource) {
  if (lat === null || lng === null) return null
  return locationSource ?? 'gps'
}

// Every photo keeps where and in which direction it was taken, because photos
// of one report can be taken from different spots. The values come from the
// evidence camera. An uploaded photo (source 'upload') has no direction, and
// a location only if the user chose one (their position or a point on the map).
function buildPhotoRecord(
  reportId,
  {
    blob,
    thumb,
    kind = 'before',
    source = 'upload', // 'camera' | 'upload'
    createdAt = Date.now(),
    lat = null,
    lng = null,
    accuracy = null,
    locationSource = null,
    heading = null,
    headingAbsolute = false,
    needsCalibration = false,
    tilt = null,
  },
) {
  return {
    uuid: crypto.randomUUID(),
    reportId,
    kind,
    source,
    blob,
    thumb,
    createdAt,
    lat,
    lng,
    accuracy,
    locationSource: sourceOf(lat, lng, locationSource),
    heading,
    // Was the heading measured from north, and had the compass asked to be
    // calibrated? The map uses both to decide how far to trust the heading.
    headingAbsolute,
    needsCalibration,
    tilt,
    onServer: false,
    needsDownload: false,
  }
}

// Adds photo rows and queues their upload. Inside a write transaction.
async function addPhotos(reportId, reportUuid, photos) {
  const ids = []
  for (const photo of photos) {
    const record = buildPhotoRecord(reportId, photo)
    ids.push(await db.photos.add(record))
    await enqueue(uploadPhotoEntry(reportUuid, record.uuid))
  }
  return ids
}

// Removes photo rows and queues their removal on the server.
async function removePhotos(reportUuid, photoIds) {
  const photos = (await db.photos.bulkGet(photoIds)).filter(Boolean)
  await db.photos.bulkDelete(photos.map((photo) => photo.id))
  for (const photo of photos) {
    await enqueue(deletePhotoEntry(reportUuid, photo.uuid))
  }
}

async function getExistingReport(id) {
  const report = await db.reports.get(id)
  if (!report) throw new Error(`Report ${id} not found`)
  return report
}

// Saves a report together with its photos. One transaction: if a photo
// cannot be saved (e.g. storage is full), the report is not saved either.
// Location and camera direction are null when they could not be recorded.
// reporterId stays null: the first sync gives the report to the signed-in user.
export async function createReport(
  {
    title,
    description = '',
    category,
    lat = null,
    lng = null,
    accuracy = null,
    locationSource = null,
    heading = null,
    headingAbsolute = false,
    needsCalibration = false,
    tilt = null,
  },
  photos = [],
) {
  const stamp = touch()

  return db.transaction('rw', WRITE_TABLES, async () => {
    const uuid = crypto.randomUUID()
    const reportId = await db.reports.add({
      uuid,
      reporterId: null,
      onServer: false,
      title,
      description,
      category,
      status: 'new',
      createdAt: stamp.updatedAt,
      resolvedAt: null,
      resolvedBy: null,
      assignedTo: null,
      duplicateOf: null,
      lat,
      lng,
      accuracy,
      locationSource: sourceOf(lat, lng, locationSource),
      heading,
      headingAbsolute,
      needsCalibration,
      tilt,
      ...stamp,
    })

    // The report entry first: the server needs the report before its photos.
    await enqueue(saveReportEntry(uuid))
    await addPhotos(reportId, uuid, photos)

    return reportId
  })
}

export async function getReport(id) {
  return db.reports.get(id)
}

// Changes content fields (title, description, category, location).
export async function updateReport(id, changes) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await getExistingReport(id)
    await db.reports.update(id, { ...changes, ...touch() })
    await enqueue(saveReportEntry(report.uuid))
  })
}

// Saves an edit in one transaction: the changed fields, the photos removed
// in the form and the photos added in the form. If any step fails, none apply.
export async function saveReportEdit(id, fields, { newPhotos = [], removedPhotoIds = [] } = {}) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await getExistingReport(id)
    await db.reports.update(id, { ...fields, ...touch() })
    await enqueue(saveReportEntry(report.uuid))

    await removePhotos(report.uuid, removedPhotoIds)
    await addPhotos(id, report.uuid, newPhotos)
  })
}

// One workflow step (Estates only on the server). The device shows the new
// state at once ("optimistic"); the step travels as its own outbox entry
// "from → to", which the server refuses if it moved on or the role is wrong
// (then the push puts the server's copy back). Inside a write transaction.
//   assignedTo / duplicateOf  set by this step (undefined = unchanged)
//   note                      goes into the status history
//   userId                    who resolves (resolvedBy)
async function stepTo(report, to, { assignedTo, duplicateOf, note = null, userId = null } = {}) {
  const changes = {
    status: to,
    resolvedAt: to === 'resolved' ? Date.now() : null,
    resolvedBy: to === 'resolved' ? userId : null,
    ...touch(),
  }
  // Like the server: a report that is not resolved is not a closed duplicate.
  if (to !== 'resolved') changes.duplicateOf = null
  if (assignedTo !== undefined) changes.assignedTo = assignedTo
  if (duplicateOf !== undefined) changes.duplicateOf = duplicateOf

  await db.reports.update(report.id, changes)
  await enqueue(setStatusEntry(report.uuid, report.status, to, { assignedTo, duplicateOf, note }))
}

export async function setStatus(id, status) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    await stepTo(await getExistingReport(id), status)
  })
}

// Estates "Take on": the report is theirs and in progress.
export async function takeOnReport(id, userId) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    await stepTo(await getExistingReport(id), 'in_progress', { assignedTo: userId })
  })
}

// "Resolve": the "after" photo is required (the server checks it too). It is
// queued BEFORE the status, so it is on the server when the status arrives.
// One transaction: never resolved with a half-saved photo.
export async function resolveReport(id, afterPhoto, userId = null) {
  if (!afterPhoto) throw new Error('An "after" photo is needed to resolve a report.')

  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await getExistingReport(id)
    await addPhotos(id, report.uuid, [{ ...afterPhoto, kind: 'after' }])
    await stepTo(report, 'resolved', { userId })
  })
}

// "Mark as duplicate": closed (resolved) without a photo, pointing at the
// original. The note names the original in the history.
export async function markDuplicate(id, originalId, userId = null) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await getExistingReport(id)
    const original = await getExistingReport(originalId)
    await stepTo(report, 'resolved', {
      duplicateOf: original.uuid,
      note: `Duplicate of “${original.title}”`,
      userId,
    })
  })
}

// "Reopen": back to in progress, with the reason in the history.
export async function reopenReport(id, note) {
  if (!note?.trim()) throw new Error('A note is needed to reopen a report.')

  return db.transaction('rw', WRITE_TABLES, async () => {
    await stepTo(await getExistingReport(id), 'in_progress', { note: note.trim() })
  })
}

// Cascade delete: the report and its photos go in one transaction,
// so a failure halfway cannot leave photos without a report.
export async function deleteReport(id) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await db.reports.get(id)
    if (!report) return

    const photos = await db.photos.where('reportId').equals(id).toArray()
    await db.photos.bulkDelete(photos.map((photo) => photo.id))
    await db.reports.delete(id)
    await enqueue(
      deleteReportEntry(
        report.uuid,
        photos.map((photo) => photo.uuid),
      ),
    )
  })
}

// A new photo changes its report, so the report is touched in the same
// transaction (it waits for the server until the photo is uploaded).
export async function addPhoto(reportId, photo) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const report = await getExistingReport(reportId)
    const [photoId] = await addPhotos(reportId, report.uuid, [photo])
    await db.reports.update(reportId, touch())
    return photoId
  })
}

export async function getPhotosForReport(reportId) {
  return db.photos.where('reportId').equals(reportId).toArray()
}

export async function deletePhoto(id) {
  return db.transaction('rw', WRITE_TABLES, async () => {
    const photo = await db.photos.get(id)
    if (!photo) return

    const report = await db.reports.get(photo.reportId)
    await removePhotos(report.uuid, [id])
    await db.reports.update(photo.reportId, touch())
  })
}

// Open reports (not resolved) of the same category within `radiusM` metres,
// nearest first: [{ report, distance }] (distance in metres). Includes
// reports by other people that the sync has brought in. `excludeId` leaves
// out the report being compared ("Mark as duplicate" on itself).
export async function findNearbyOpenReports({ category, lat, lng }, radiusM, excludeId = null) {
  if (lat == null || lng == null) return []

  const sameCategory = await db.reports.where('category').equals(category).toArray()
  return sameCategory
    .filter(
      (report) =>
        report.id !== excludeId &&
        report.status !== 'resolved' &&
        report.lat != null &&
        report.lng != null,
    )
    .map((report) => ({ report, distance: distanceMetres({ lat, lng }, report) }))
    .filter(({ distance }) => distance <= radiusM)
    .sort((a, b) => a.distance - b.distance)
}

// Duplicate check for a new report: the nearest open report of the same
// category within 25 m, as { report, distance }, or null.
export async function findNearbyOpenReport(location, radiusM = 25) {
  return (await findNearbyOpenReports(location, radiusM))[0] ?? null
}
