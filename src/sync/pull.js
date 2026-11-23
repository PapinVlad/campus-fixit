import { db } from '../db/db.js'
import { compressImage } from '../lib/compressImage.js'
import * as api from './api.js'
import {
  fromEventRow,
  fromPhotoRow,
  fromProfileRow,
  fromReportRow,
  photoPath,
  WORKFLOW_FIELDS,
} from './mappers.js'
import { getSyncState, hasPendingChanges, setSyncState } from './outbox.js'

// Brings the server's changes since the last pull into Dexie: reports and
// photos by other people, status changes by Estates, deletions.

const PAGE_SIZE = 200
// Each pull starts a minute before the cursor. A change whose transaction
// started earlier but committed later is still caught; reading a row twice
// does no harm, because merging is the same every time.
const OVERLAP_MS = 60 * 1000
const DOWNLOADS_PER_RUN = 20
const THUMB_SIZE = 320

// Reads every page of one "changed since" query.
async function fetchAll(fetchPage, since) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await fetchPage(since, from, from + PAGE_SIZE - 1)
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

function later(a, b) {
  if (!a) return b
  if (!b) return a
  return Date.parse(b) > Date.parse(a) ? b : a
}

// Also used by the push to undo a change the server refused.
export async function mergeReport(row) {
  const server = fromReportRow(row)

  await db.transaction('rw', db.reports, db.outbox, async () => {
    const local = await db.reports.where('uuid').equals(server.uuid).first()

    if (!local) {
      // Not here but still in the outbox: deleted on this device, the
      // delete is on its way. Do not bring it back.
      if (await hasPendingChanges(server.uuid)) return
      await db.reports.add({ ...server, onServer: true, syncStatus: 'sent', syncError: null })
      return
    }

    if (await hasPendingChanges(server.uuid)) {
      // Our own edits are still on the way: keep them (last write wins is
      // decided by the server when they arrive). The workflow fields are the
      // server's: Estates' decision wins.
      const workflow = Object.fromEntries(WORKFLOW_FIELDS.map((field) => [field, server[field]]))
      await db.reports.update(local.id, { ...workflow, onServer: true })
      return
    }

    // Nothing waiting: the server's copy is the confirmed one.
    await db.reports.update(local.id, { ...server, onServer: true, syncStatus: 'sent' })
  })
}

async function mergePhoto(row) {
  const photo = fromPhotoRow(row)

  await db.transaction('rw', db.reports, db.photos, db.outbox, async () => {
    const local = await db.photos.where('uuid').equals(photo.uuid).first()
    if (local) {
      if (!local.onServer) await db.photos.update(local.id, { onServer: true })
      return
    }

    // Deleted on this device and the delete is on its way: do not bring it back.
    const beingDeleted = await db.outbox
      .where('reportUuid')
      .equals(row.report_id)
      .filter(
        (entry) =>
          entry.op === 'deleteReport' ||
          (entry.op === 'deletePhoto' && entry.photoUuid === photo.uuid),
      )
      .count()
    if (beingDeleted > 0) return

    const report = await db.reports.where('uuid').equals(row.report_id).first()
    // The report was deleted here, or is not visible: nothing to attach to.
    if (!report) return

    // The file itself is downloaded afterwards (downloadMissingPhotos).
    await db.photos.add({
      ...photo,
      reportId: report.id,
      blob: null,
      thumb: null,
      onServer: true,
      needsDownload: true,
    })
  })
}

async function applyDeletion(row) {
  await db.transaction('rw', db.reports, db.photos, db.events, async () => {
    if (row.entity === 'photo') {
      await db.photos.where('uuid').equals(row.entity_id).delete()
      return
    }

    const report = await db.reports.where('uuid').equals(row.entity_id).first()
    if (!report) return
    await db.photos.where('reportId').equals(report.id).delete()
    await db.events.where('reportUuid').equals(report.uuid).delete()
    await db.reports.delete(report.id)
  })
}

async function makeThumbnail(blob) {
  try {
    return await compressImage(blob, { maxSide: THUMB_SIZE })
  } catch {
    // No canvas (or a broken image): the full photo works as a thumbnail too.
    return blob
  }
}

// Fetches the files of photos that arrived as rows only. A failure leaves the
// photo for the next run; it never stops the sync.
async function downloadMissingPhotos() {
  const missing = (await db.photos.filter((photo) => photo.needsDownload === true).toArray()).slice(
    0,
    DOWNLOADS_PER_RUN,
  )

  for (const photo of missing) {
    try {
      const report = await db.reports.get(photo.reportId)
      if (!report) continue
      const blob = await api.downloadPhotoFile(photoPath(report.uuid, photo.uuid))
      const thumb = await makeThumbnail(blob)
      await db.photos.update(photo.id, { blob, thumb, needsDownload: false })
    } catch {
      // Tried again on the next sync.
    }
  }
}

function sinceCursor(cursor) {
  return cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null
}

// Everyone's name and role (a handful of rows), read whole each time.
async function pullProfiles() {
  const rows = await api.fetchProfiles()
  await db.profiles.bulkPut(rows.map(fromProfileRow))
}

// The status history. Lines are only ever added, so they are stored by their
// server id: reading one twice changes nothing. A separate cursor, because
// the lines carry their own time (created_at).
async function pullEvents() {
  const cursor = await getSyncState('eventsCursor')
  const rows = await fetchAll(api.fetchEventsSince, sinceCursor(cursor))
  await db.events.bulkPut(rows.map(fromEventRow))

  let newest = cursor
  for (const row of rows) newest = later(newest, row.created_at)
  await setSyncState('eventsCursor', newest)
}

// Returns { reports, photos, deletions }: how many rows came in.
export async function pullChanges() {
  const cursor = await getSyncState('pullCursor')
  const since = sinceCursor(cursor)
  let newest = cursor

  const reports = await fetchAll(api.fetchReportsChangedSince, since)
  for (const row of reports) {
    await mergeReport(row)
    newest = later(newest, row.server_updated_at)
  }

  const photos = await fetchAll(api.fetchPhotosChangedSince, since)
  for (const row of photos) {
    await mergePhoto(row)
    newest = later(newest, row.server_updated_at)
  }

  const deletions = await fetchAll(api.fetchDeletionsSince, since)
  for (const row of deletions) {
    await applyDeletion(row)
    newest = later(newest, row.deleted_at)
  }

  // The cursor is the server's own clock, never the device's.
  await setSyncState('pullCursor', newest)
  await pullProfiles()
  await pullEvents()
  await downloadMissingPhotos()
  await setSyncState('lastSyncedAt', Date.now())

  return { reports: reports.length, photos: photos.length, deletions: deletions.length }
}
