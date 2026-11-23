import { db } from '../db/db.js'

// Adds a change to the outbox. Must be called inside the same Dexie
// transaction as the change itself (the transaction lists db.outbox), so the
// change and its outbox entry are saved together or not at all.
//
// saveReport entries are merged (one per report: the push sends the report
// as it is *then*). Workflow steps (setStatus) are not merged: "Take on" then
// "Resolve" offline are two steps and two lines in the history.
// Nothing is ever removed here: a delete is queued after an upload and the
// push skips the upload of a row that no longer exists. That way an entry
// that is being sent at this moment cannot be lost.
export async function enqueue(entry) {
  if (entry.op === 'saveReport') {
    const existing = await db.outbox
      .where('reportUuid')
      .equals(entry.reportUuid)
      .filter((queued) => queued.op === 'saveReport')
      .first()
    if (existing) return
  }

  await db.outbox.add(entry)
}

// Is anything of this report still waiting for the server?
export async function hasPendingChanges(reportUuid) {
  return (await db.outbox.where('reportUuid').equals(reportUuid).count()) > 0
}

export async function getSyncState(key) {
  return (await db.syncState.get(key))?.value ?? null
}

export async function setSyncState(key, value) {
  await db.syncState.put({ key, value })
}
