import Dexie from 'dexie'
import {
  saveReportEntry,
  setStatusEntry,
  uploadPhotoEntry,
} from '../sync/outboxEntries.js'

// One IndexedDB database for the whole app: reports, their photos (Blobs),
// recipients, and the sync bookkeeping (outbox + syncState).
export const db = new Dexie('campus-fixit')

// Each string lists the primary key first, then the indexed fields.
// Other fields (title, blob, ...) are stored too, they just have no index.
// A released version is never edited: schema changes go into a new version.
db.version(1).stores({
  reports: '++id, category, status, createdAt, syncStatus',
  photos: '++id, reportId',
  recipients: 'category',
})

// Version 2 (S4a-2): server sync.
//   uuid       the id on the server ('&' = unique). The local ++id stays, so
//              routes and links keep working.
//   outbox     changes waiting for the server, oldest first
//   syncState  small key/value rows: pull cursor, last sync time, last error
db.version(2)
  .stores({
    reports: '++id, &uuid, category, status, createdAt, syncStatus',
    photos: '++id, reportId, &uuid',
    recipients: 'category',
    outbox: '++id, reportUuid',
    syncState: 'key',
  })
  .upgrade(async (tx) => {
    // Existing data is kept and queued for its first upload. Reports are not
    // assigned to anyone yet: the first sync gives them to the signed-in user.
    const entries = []
    const reportUuids = new Map()

    await tx
      .table('reports')
      .toCollection()
      .modify((report) => {
        report.uuid = crypto.randomUUID()
        report.reporterId = null
        report.onServer = false
        report.assignedTo = null
        report.duplicateOf = null
        report.resolvedBy = null
        report.syncError = null
        report.syncStatus = 'pending'
        reportUuids.set(report.id, report.uuid)

        entries.push(saveReportEntry(report.uuid))
        // The server creates every report as 'new'; any other status follows.
        if (report.status !== 'new') entries.push(setStatusEntry(report.uuid, 'new', report.status))
      })

    await tx
      .table('photos')
      .toCollection()
      .modify((photo) => {
        photo.uuid = crypto.randomUUID()
        photo.onServer = false
        photo.needsDownload = false
        const reportUuid = reportUuids.get(photo.reportId)
        // A photo whose report is missing has nothing to be uploaded with.
        if (reportUuid) entries.push(uploadPhotoEntry(reportUuid, photo.uuid))
      })

    // Photos after all reports, so each report reaches the server first.
    entries.sort((a, b) => (a.op === 'uploadPhoto') - (b.op === 'uploadPhoto'))
    await tx.table('outbox').bulkAdd(entries)
  })

// Version 3 (S4b): copies of server data the screens need offline.
//   profiles  everyone's name and role (who handles a report, timeline names,
//             and the signed-in user's own role)
//   events    the status history (report_events), by report
// New tables only: nothing to upgrade.
db.version(3).stores({
  reports: '++id, &uuid, category, status, createdAt, syncStatus',
  photos: '++id, reportId, &uuid',
  recipients: 'category',
  outbox: '++id, reportUuid',
  syncState: 'key',
  profiles: 'id',
  events: 'id, reportUuid',
})
