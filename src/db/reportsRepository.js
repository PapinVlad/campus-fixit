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
) {
  const now = Date.now()

  return db.transaction('rw', db.reports, db.photos, async () => {
    const reportId = await db.reports.add({
      title,
      description,
      category,
      status: 'new',
      syncStatus: 'local',
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
      lat,
      lng,
      accuracy,
      // 'manual' (a point picked on the map) comes with the map screen.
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
