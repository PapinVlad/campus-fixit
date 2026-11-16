import { db } from './db.js'

// All writes to reports and photos go through these functions.
// Components never import `db` directly.

function buildPhotoRecord(reportId, { blob, thumb, kind = 'before' }) {
  return {
    reportId,
    kind,
    blob,
    thumb,
    createdAt: Date.now(),
    // Filled in by the evidence camera in S2.
    heading: null,
    tilt: null,
  }
}

// Saves a report together with its photos. One transaction: if a photo
// cannot be saved (e.g. storage is full), the report is not saved either.
export async function createReport({ title, description = '', category }, photos = []) {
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
      // Location and camera direction are recorded from S2.
      lat: null,
      lng: null,
      accuracy: null,
      locationSource: null,
      heading: null,
      tilt: null,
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
