import { distanceMetres } from '../lib/location.js'
import { db } from './db.js'

// All writes to reports and photos go through these functions.
// Components never import `db` directly.

// The fields every write to a report gets: a fresh updatedAt and, when the
// device is offline, a place in the queue ('pending'). An online write leaves
// syncStatus alone, so a report that is already waiting keeps waiting until
// sendPendingReports() runs. This is the one place that decides it.
// `!== false`: where the browser cannot tell, the write counts as online.
function touch(online = navigator.onLine !== false) {
  const updatedAt = Date.now()
  return online ? { updatedAt } : { updatedAt, syncStatus: 'pending' }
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
  }
}

// Saves a report together with its photos. One transaction: if a photo
// cannot be saved (e.g. storage is full), the report is not saved either.
// Location and camera direction are null when they could not be recorded.
// A report saved without a connection waits in the queue ('pending') until
// sendPendingReports() runs. `online` is only passed by tests; normally
// touch() reads navigator.onLine.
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
  { online } = {},
) {
  const stamp = touch(online)

  return db.transaction('rw', db.reports, db.photos, async () => {
    const reportId = await db.reports.add({
      title,
      description,
      category,
      status: 'new',
      syncStatus: 'sent',
      createdAt: stamp.updatedAt,
      resolvedAt: null,
      lat,
      lng,
      accuracy,
      locationSource: sourceOf(lat, lng, locationSource),
      heading,
      headingAbsolute,
      needsCalibration,
      tilt,
      // Last: adds updatedAt and, offline, replaces 'sent' with 'pending'.
      ...stamp,
    })

    await db.photos.bulkAdd(photos.map((photo) => buildPhotoRecord(reportId, photo)))

    return reportId
  })
}

export async function getReport(id) {
  return db.reports.get(id)
}

export async function updateReport(id, changes) {
  return db.reports.update(id, { ...changes, ...touch() })
}

// Saves an edit in one transaction: the changed fields, the photos removed
// in the form and the photos added in the form. If any step fails, none apply.
export async function saveReportEdit(id, fields, { newPhotos = [], removedPhotoIds = [] } = {}) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    // update() returns 0 for a missing report instead of throwing.
    const updated = await db.reports.update(id, { ...fields, ...touch() })
    if (updated === 0) throw new Error(`Report ${id} not found`)

    await db.photos.bulkDelete(removedPhotoIds)
    await db.photos.bulkAdd(newPhotos.map((photo) => buildPhotoRecord(id, photo)))
  })
}

export async function setStatus(id, status) {
  return db.reports.update(id, {
    status,
    resolvedAt: status === 'resolved' ? Date.now() : null,
    ...touch(),
  })
}

// "Mark resolved": the "after" photo (optional) and the new status are saved
// in one transaction, so a report is never resolved with a half-saved photo.
export async function resolveReport(id, afterPhoto = null) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    const updated = await db.reports.update(id, {
      status: 'resolved',
      resolvedAt: Date.now(),
      ...touch(),
    })
    if (updated === 0) throw new Error(`Report ${id} not found`)

    if (afterPhoto) {
      await db.photos.add(buildPhotoRecord(id, { ...afterPhoto, kind: 'after' }))
    }
  })
}

// The offline queue. There is no server yet, so "sending" is simulated:
// every report that was waiting is marked as sent. Returns how many changed.
// A real upload would go here, one report at a time. Anything written
// offline (new report, edit, status, photo) is found through 'pending'.
export async function sendPendingReports() {
  return db.reports.where('syncStatus').equals('pending').modify({ syncStatus: 'sent' })
}

// Cascade delete: the report and its photos go in one transaction,
// so a failure halfway cannot leave photos without a report.
export async function deleteReport(id) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    await db.photos.where('reportId').equals(id).delete()
    await db.reports.delete(id)
  })
}

// A new photo changes its report, so the report is touched in the same
// transaction (offline, that puts it in the queue).
export async function addPhoto(reportId, photo) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    const photoId = await db.photos.add(buildPhotoRecord(reportId, photo))
    await db.reports.update(reportId, touch())
    return photoId
  })
}

export async function getPhotosForReport(reportId) {
  return db.photos.where('reportId').equals(reportId).toArray()
}

export async function deletePhoto(id) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    const photo = await db.photos.get(id)
    if (!photo) return

    await db.photos.delete(id)
    await db.reports.update(photo.reportId, touch())
  })
}

// Duplicate check for a new report: the nearest report of the same category
// that is not resolved yet and lies within `radiusM` metres.
// Returns { report, distance } (distance in metres) or null.
export async function findNearbyOpenReport({ category, lat, lng }, radiusM = 25) {
  if (lat === null || lng === null) return null

  const sameCategory = await db.reports.where('category').equals(category).toArray()
  let nearest = null

  for (const report of sameCategory) {
    if (report.status === 'resolved' || report.lat === null || report.lng === null) continue

    const distance = distanceMetres({ lat, lng }, report)
    if (distance <= radiusM && (nearest === null || distance < nearest.distance)) {
      nearest = { report, distance }
    }
  }

  return nearest
}
