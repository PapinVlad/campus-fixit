import { db } from '../db/db.js'
import * as api from './api.js'
import { backoffDelay, describeRejection, toSyncError } from './errors.js'
import {
  photoPath,
  toNewReportRow,
  toPhotoRow,
  toReportContent,
  toWorkflowUpdate,
} from './mappers.js'
import { mergeReport } from './pull.js'

// Sends the outbox to the server, oldest entry first, one at a time.
// Order matters (a report before its photos, a file before its photo row),
// so the push stops at the first failure that may work later.
//
// Each sender returns what it sent (or null when there was nothing to send),
// so finishEntry() can tell whether the user changed something meanwhile.

async function findReport(uuid) {
  return db.reports.where('uuid').equals(uuid).first()
}

async function sendSaveReport(entry, userId) {
  const report = await findReport(entry.reportUuid)
  // Deleted on the device since: the deleteReport entry later in the queue
  // takes care of the server.
  if (!report) return null
  // Someone else's report: there is nothing of ours to send.
  if (report.reporterId && report.reporterId !== userId) return null

  // Reports made before sign-in (or before S4a-2) belong to nobody yet:
  // the first sync gives them to the signed-in user.
  if (!report.reporterId) await db.reports.update(report.id, { reporterId: userId })

  let alreadyOnServer = report.onServer
  if (!alreadyOnServer) {
    const created = await api.insertReport(toNewReportRow(report, userId))
    await db.reports.update(report.id, { onServer: true })
    // A retry after a lost answer: the row is there, the edit may not be.
    alreadyOnServer = !created
  }

  // 0 rows = the server has a newer edit (last write wins) or the report is
  // locked; either way the server's copy stays and the next pull brings it.
  if (alreadyOnServer) await api.updateReportContent(report.uuid, toReportContent(report))

  return { updatedAt: report.updatedAt }
}

async function sendSetStatus(entry) {
  // 0 rows = someone changed the status first: the server wins, the next
  // pull brings its value. A refusal (wrong role, no "after" photo, no note
  // for a reopen) throws and is handled in rejectEntry().
  await api.compareAndSetStatus(entry.reportUuid, entry.from, toWorkflowUpdate(entry))
  return {}
}

async function sendUploadPhoto(entry, userId) {
  const photo = await db.photos.where('uuid').equals(entry.photoUuid).first()
  if (!photo || photo.onServer) return null

  // The file first: a photo row must never point at a missing file.
  await api.uploadPhotoFile(photoPath(entry.reportUuid, photo.uuid), photo.blob)
  await api.insertPhotoRow(toPhotoRow(photo, entry.reportUuid, userId))
  await db.photos.update(photo.id, { onServer: true })
  return {}
}

// Rows first, files only if the row was really deleted. RLS refuses some
// deletes without an error (0 rows: e.g. Estates took the report on while
// the reporter was offline); the files must then stay, or the server would
// keep photo rows pointing at missing files. The worst case the other way
// round is a file left over in Storage, never lost evidence.
async function sendDeletePhoto(entry) {
  const deleted = await api.deletePhotoRow(entry.photoUuid)
  if (deleted) await api.removePhotoFiles([photoPath(entry.reportUuid, entry.photoUuid)])
  return {}
}

async function sendDeleteReport(entry) {
  // Deleting the row also removes its photo rows (ON DELETE CASCADE).
  const deleted = await api.deleteReportRow(entry.reportUuid)
  if (deleted) {
    await api.removePhotoFiles(entry.photoUuids.map((uuid) => photoPath(entry.reportUuid, uuid)))
  }
  return {}
}

const SENDERS = {
  saveReport: sendSaveReport,
  setStatus: sendSetStatus,
  uploadPhoto: sendUploadPhoto,
  deletePhoto: sendDeletePhoto,
  deleteReport: sendDeleteReport,
}

// The server confirmed the entry. It is removed, unless the user changed the
// same thing while it was being sent: then it stays to send the new version.
async function finishEntry(entry, sent) {
  await db.transaction('rw', db.outbox, db.reports, async () => {
    const current = await db.outbox.get(entry.id)
    if (!current) return

    if (entry.op === 'saveReport' && sent) {
      const report = await findReport(entry.reportUuid)
      if (report && report.updatedAt > sent.updatedAt) {
        await db.outbox.update(entry.id, { attempts: 0, nextAttemptAt: 0 })
        return
      }
    }

    await db.outbox.delete(entry.id)
  })
}

// The server said no, and will say no again: drop the entry, tell the user on
// the report, and undo the local change by taking the server's copy of the
// report right away (the next pull would not see it: on the server nothing
// changed). Offline at that moment: the next pull of that report fixes it.
async function rejectEntry(entry, error) {
  await db.transaction('rw', db.outbox, db.reports, async () => {
    await db.outbox.delete(entry.id)
    const report = await findReport(entry.reportUuid)
    if (report) await db.reports.update(report.id, { syncError: describeRejection(error) })
  })

  try {
    const row = await api.fetchReportById(entry.reportUuid)
    if (row) await mergeReport(row)
  } catch {
    // Left for the next sync.
  }
}

// A report becomes 'sent' only here: it was 'pending' and nothing of it is
// left in the outbox, so the server has confirmed every change.
// Returns the ids of the reports confirmed without an error.
async function markConfirmedReports() {
  return db.transaction('rw', db.reports, db.outbox, async () => {
    const pending = await db.reports.where('syncStatus').equals('pending').toArray()
    const confirmed = []

    for (const report of pending) {
      if (!report.uuid) continue
      const waiting = await db.outbox.where('reportUuid').equals(report.uuid).count()
      if (waiting > 0) continue

      await db.reports.update(report.id, { syncStatus: 'sent' })
      if (!report.syncError) confirmed.push(report.id)
    }
    return confirmed
  })
}

// Returns { sentIds, sentCount, rejected, retryAt, error }:
//   sentIds    reports confirmed in this run (for "N reports sent")
//   retryAt    when the head of the queue may be tried again, or null
//   error      the message of the failure that stopped the push, or null
export async function pushOutbox({ userId, now = Date.now() }) {
  const result = { rejected: 0, retryAt: null, error: null }

  for (;;) {
    const entry = await db.outbox.orderBy('id').first()
    if (!entry) break

    // Failed recently: wait for its backoff before trying again.
    if (entry.nextAttemptAt > now) {
      result.retryAt = entry.nextAttemptAt
      break
    }

    try {
      const sent = await SENDERS[entry.op](entry, userId)
      await finishEntry(entry, sent)
    } catch (thrown) {
      const error = toSyncError(thrown)

      if (error.transient) {
        const attempts = entry.attempts + 1
        const nextAttemptAt = now + backoffDelay(attempts)
        await db.outbox.update(entry.id, { attempts, nextAttemptAt, lastError: error.message })
        result.retryAt = nextAttemptAt
        result.error = error.message
        break
      }

      await rejectEntry(entry, error)
      result.rejected += 1
    }
  }

  const sentIds = await markConfirmedReports()
  return { ...result, sentIds, sentCount: sentIds.length }
}
