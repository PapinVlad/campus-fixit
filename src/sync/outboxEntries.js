// The shape of one outbox entry: a change made on this device that the
// server has not confirmed yet. Pure functions, no database: used by the
// repository (through enqueue) and by the Dexie upgrade in db.js.
//
// op            what to do on the server
// reportUuid    the report it belongs to (indexed: "is this report waiting?")
// attempts      failed tries so far
// nextAttemptAt not before this time (ms), after a failure (backoff)

function makeEntry(op, fields) {
  return { op, ...fields, attempts: 0, nextAttemptAt: 0, createdAt: Date.now() }
}

// Create the report on the server, or send its edited content.
export function saveReportEntry(reportUuid) {
  return makeEntry('saveReport', { reportUuid })
}

// Status change from → to. `from` is what the device believed the server
// had: the server only accepts the change if it still has `from`.
export function setStatusEntry(reportUuid, from, to) {
  return makeEntry('setStatus', { reportUuid, from, to })
}

export function uploadPhotoEntry(reportUuid, photoUuid) {
  return makeEntry('uploadPhoto', { reportUuid, photoUuid })
}

export function deletePhotoEntry(reportUuid, photoUuid) {
  return makeEntry('deletePhoto', { reportUuid, photoUuid })
}

// The photo ids are kept because the rows are already gone on the device,
// and the server's files must be removed before the report.
export function deleteReportEntry(reportUuid, photoUuids) {
  return makeEntry('deleteReport', { reportUuid, photoUuids })
}
