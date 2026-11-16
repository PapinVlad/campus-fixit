import { blobToDataUrl, dataUrlToBlob } from '../lib/backup.js'
import { db } from './db.js'

// Export and import of everything the user has made: reports and photos.
// The backup is one plain object, saved by the Settings screen as a JSON file.

const APP_NAME = 'campus-fixit'
const BACKUP_VERSION = 1

export async function exportBackup() {
  const reports = await db.reports.toArray()
  const photoRows = await db.photos.toArray()

  // Blobs → text, because JSON cannot hold binary data.
  const photos = []
  for (const photo of photoRows) {
    photos.push({
      ...photo,
      blob: await blobToDataUrl(photo.blob),
      thumb: await blobToDataUrl(photo.thumb),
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

// The same report as `imported`, if this device already has it.
// An id is only unique on one device, so the id alone is not enough:
// the creation time (milliseconds) must match too. The second lookup finds a
// report that an earlier import had to store under a new id.
async function findSameReport(imported) {
  const sameId = await db.reports.get(imported.id)
  if (sameId && sameId.createdAt === imported.createdAt) return sameId

  return (await db.reports.where('createdAt').equals(imported.createdAt).first()) ?? null
}

// Merges a backup into the database. For each report in the file:
//   not on this device         → added (with its photos)
//   here, the file's is newer  → replaced, photos included
//   here, same age or older    → left alone
// Nothing on the device is deleted. One transaction: a broken file changes
// nothing. Returns { added, updated, skipped }; throws on a file that is
// not a Campus FixIt backup.
export async function importBackup(data) {
  if (!isBackup(data)) throw new Error('Not a Campus FixIt backup')

  // Text → Blobs before the transaction starts (see ARCHITECTURE §3, rule 6).
  // Photo ids are not kept: nothing refers to a photo by its id.
  const photosByReport = new Map()
  for (const photo of data.photos) {
    const row = { ...photo, blob: dataUrlToBlob(photo.blob), thumb: dataUrlToBlob(photo.thumb) }
    delete row.id
    photosByReport.set(photo.reportId, [...(photosByReport.get(photo.reportId) ?? []), row])
  }

  const result = { added: 0, updated: 0, skipped: 0 }

  await db.transaction('rw', db.reports, db.photos, async () => {
    for (const imported of data.reports) {
      const photos = photosByReport.get(imported.id) ?? []
      const local = await findSameReport(imported)
      let reportId

      if (!local) {
        // Keep the id when it is free; otherwise let Dexie give a new one.
        const newReport = { ...imported }
        const idTaken = (await db.reports.get(imported.id)) !== undefined
        if (idTaken) delete newReport.id
        reportId = await db.reports.add(newReport)
        result.added += 1
      } else if (imported.updatedAt > local.updatedAt) {
        reportId = local.id
        await db.reports.put({ ...imported, id: reportId })
        await db.photos.where('reportId').equals(reportId).delete()
        result.updated += 1
      } else {
        result.skipped += 1
        continue
      }

      await db.photos.bulkAdd(photos.map((photo) => ({ ...photo, reportId })))
    }
  })

  return result
}
