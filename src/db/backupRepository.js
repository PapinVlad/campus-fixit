import { blobToDataUrl, dataUrlToBlob } from '../lib/backup.js'
import { isMine } from '../lib/permissions.js'
import { enqueue } from '../sync/outbox.js'
import {
  deletePhotoEntry,
  saveReportEntry,
  setStatusEntry,
  uploadPhotoEntry,
} from '../sync/outboxEntries.js'
import { db } from './db.js'

// Export and import of everything on the device: reports and photos.
// The backup is one plain object, saved by the Settings screen as a JSON file.

const APP_NAME = 'campus-fixit'
const BACKUP_VERSION = 2 // 2: reports and photos carry their uuid

// Fields that only make sense on the device that wrote them, or that the
// server decides. An import never trusts them from a file.
const NOT_FROM_FILE = [
  'id',
  'uuid',
  'reporterId',
  'onServer',
  'syncStatus',
  'syncError',
  'assignedTo',
  'duplicateOf',
  'resolvedBy',
]

export async function exportBackup() {
  const reports = await db.reports.toArray()
  const photoRows = await db.photos.toArray()

  // Blobs → text, because JSON cannot hold binary data. A photo from the
  // server that has not been downloaded yet has no file to save.
  const photos = []
  for (const photo of photoRows) {
    if (!photo.blob) continue
    photos.push({
      ...photo,
      blob: await blobToDataUrl(photo.blob),
      thumb: await blobToDataUrl(photo.thumb ?? photo.blob),
    })
  }

  return { app: APP_NAME, version: BACKUP_VERSION, exportedAt: Date.now(), reports, photos }
}

function isBackup(data) {
  return (
    data?.app === APP_NAME &&
    Array.isArray(data.reports) &&
    Array.isArray(data.photos) &&
    data.reports.every(
      (report) => typeof report.id === 'number' && typeof report.createdAt === 'number',
    ) &&
    data.photos.every(
      (photo) => typeof photo.blob === 'string' && typeof photo.thumb === 'string',
    )
  )
}

// The same report as `imported`, if this device has it AND it is the
// signed-in user's (an import may only change your own reports).
// Same uuid (version 2 files), or else the same id and creation time
// (version 1 files), or else the same creation time (a report that an
// earlier import stored under a new id).
async function findSameReport(imported, userId) {
  let local = null
  if (imported.uuid) local = await db.reports.where('uuid').equals(imported.uuid).first()
  if (!local) {
    const sameId = await db.reports.get(imported.id)
    if (sameId && sameId.createdAt === imported.createdAt) local = sameId
  }
  if (!local) local = await db.reports.where('createdAt').equals(imported.createdAt).first()

  return local && isMine(local, userId) ? local : null
}

function withoutDeviceFields(row) {
  const clean = { ...row }
  NOT_FROM_FILE.forEach((field) => delete clean[field])
  return clean
}

// Photo rows for one report, each a new photo with a new uuid, queued for upload.
async function addImportedPhotos(reportId, reportUuid, photos) {
  for (const photo of photos) {
    const record = {
      ...withoutDeviceFields(photo),
      reportId,
      uuid: crypto.randomUUID(),
      onServer: false,
      needsDownload: false,
    }
    await db.photos.add(record)
    await enqueue(uploadPhotoEntry(reportUuid, record.uuid))
  }
}

// Merges a backup into the database. For each report in the file:
//   not on this device (or not mine) → added as a NEW report of the
//                                       signed-in user, with a new uuid
//   mine, the file's is newer         → replaced, photos included
//   mine, same age or older           → left alone
// Everything imported goes through the outbox like any local write, so the
// server checks it (a reporter cannot import a resolved status, for example).
// An id from the file is never sent to the server: it may belong to someone
// else's report. Nothing on the device is deleted except the replaced photos.
// One transaction: a broken file changes nothing.
// Returns { added, updated, skipped }; throws on a file that is not a backup.
export async function importBackup(data, { userId = null } = {}) {
  if (!isBackup(data)) throw new Error('Not a Campus FixIt backup')

  // Text → Blobs before the transaction starts (see ARCHITECTURE §3, rule 6).
  const photosByReport = new Map()
  for (const photo of data.photos) {
    const row = { ...photo, blob: dataUrlToBlob(photo.blob), thumb: dataUrlToBlob(photo.thumb) }
    photosByReport.set(photo.reportId, [...(photosByReport.get(photo.reportId) ?? []), row])
  }

  const result = { added: 0, updated: 0, skipped: 0 }

  await db.transaction('rw', db.reports, db.photos, db.outbox, async () => {
    for (const imported of data.reports) {
      const photos = photosByReport.get(imported.id) ?? []
      const local = await findSameReport(imported, userId)
      const fields = withoutDeviceFields(imported)
      const pending = { syncStatus: 'pending', syncError: null }

      if (!local) {
        // A new report of the signed-in user: the first sync gives it to them
        // (reporterId null) and creates it on the server as 'new'.
        const uuid = crypto.randomUUID()
        const reportId = await db.reports.add({
          ...fields,
          uuid,
          reporterId: null,
          onServer: false,
          assignedTo: null,
          duplicateOf: null,
          resolvedBy: null,
          ...pending,
        })
        await enqueue(saveReportEntry(uuid))
        if (fields.status !== 'new') await enqueue(setStatusEntry(uuid, 'new', fields.status))
        await addImportedPhotos(reportId, uuid, photos)
        result.added += 1
      } else if (imported.updatedAt > local.updatedAt) {
        await db.reports.update(local.id, { ...fields, ...pending })
        await enqueue(saveReportEntry(local.uuid))
        if (fields.status !== local.status) {
          await enqueue(setStatusEntry(local.uuid, local.status, fields.status))
        }

        const oldPhotos = await db.photos.where('reportId').equals(local.id).toArray()
        await db.photos.bulkDelete(oldPhotos.map((photo) => photo.id))
        for (const photo of oldPhotos) await enqueue(deletePhotoEntry(local.uuid, photo.uuid))
        await addImportedPhotos(local.id, local.uuid, photos)
        result.updated += 1
      } else {
        result.skipped += 1
      }
    }
  })

  return result
}
