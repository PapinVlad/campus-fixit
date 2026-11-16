import { db } from './db.js'

// All writes to reports and photos go through these functions.
// Components never import `db` directly.

// Every photo keeps where and in which direction it was taken, because photos
// of one report can be taken from different spots. The values come from the
// evidence camera. An uploaded photo (source 'upload') has no direction, and
// a location only if location was allowed at the moment of the upload.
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
    heading = null,
    tilt = null,
  },
) {
  return { reportId, kind, source, blob, thumb, createdAt, lat, lng, accuracy, heading, tilt }
}

// Saves a report together with its photos. One transaction: if a photo
// cannot be saved (e.g. storage is full), the report is not saved either.
// Location and camera direction are null when they could not be recorded.
// `online` decides the sync badge: a report saved without a connection waits
// in the queue ('pending') until sendPendingReports() runs.
export async function createReport(
  {
    title,
    description = '',
    category,
    lat = null,
    lng = null,
    accuracy = null,
    heading = null,
    tilt = null,
  },
  photos = [],
  { online = true } = {},
) {
  const now = Date.now()

  return db.transaction('rw', db.reports, db.photos, async () => {
    const reportId = await db.reports.add({
      title,
      description,
      category,
      status: 'new',
      syncStatus: online ? 'sent' : 'pending',
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
      lat,
      lng,
      accuracy,
      // 'manual' (a point picked on the map) is not built yet.
      locationSource: lat !== null && lng !== null ? 'gps' : null,
      heading,
      tilt,
    })

    await db.photos.bulkAdd(photos.map((photo) => buildPhotoRecord(reportId, photo)))

    return reportId
  })
}

export async function getReport(id) {
  return db.reports.get(id)
}

export async function updateReport(id, changes) {
  return db.reports.update(id, { ...changes, updatedAt: Date.now() })
}

// Saves an edit in one transaction: the changed fields, the photos removed
// in the form and the photos added in the form. If any step fails, none apply.
export async function saveReportEdit(id, fields, { newPhotos = [], removedPhotoIds = [] } = {}) {
  return db.transaction('rw', db.reports, db.photos, async () => {
    // update() returns 0 for a missing report instead of throwing.
    const updated = await db.reports.update(id, { ...fields, updatedAt: Date.now() })
    if (updated === 0) throw new Error(`Report ${id} not found`)

    await db.photos.bulkDelete(removedPhotoIds)
    await db.photos.bulkAdd(newPhotos.map((photo) => buildPhotoRecord(id, photo)))
  })
}

export async function setStatus(id, status) {
  const now = Date.now()

  return db.reports.update(id, {
    status,
    resolvedAt: status === 'resolved' ? now : null,
    updatedAt: now,
  })
}

// "Mark resolved": the "after" photo (optional) and the new status are saved
// in one transaction, so a report is never resolved with a half-saved photo.
export async function resolveReport(id, afterPhoto = null) {
  const now = Date.now()

  return db.transaction('rw', db.reports, db.photos, async () => {
    const updated = await db.reports.update(id, {
      status: 'resolved',
      resolvedAt: now,
      updatedAt: now,
    })
    if (updated === 0) throw new Error(`Report ${id} not found`)

    if (afterPhoto) {
      await db.photos.add(buildPhotoRecord(id, { ...afterPhoto, kind: 'after' }))
    }
  })
}

// The offline queue. There is no server yet, so "sending" is simulated:
// every report that was waiting is marked as sent. Returns how many changed.
// A real upload would go here, one report at a time.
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

export async function addPhoto(reportId, photo) {
  return db.photos.add(buildPhotoRecord(reportId, photo))
}

export async function getPhotosForReport(reportId) {
  return db.photos.where('reportId').equals(reportId).toArray()
}

export async function deletePhoto(id) {
  return db.photos.delete(id)
}
