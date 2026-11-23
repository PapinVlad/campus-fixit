import { db } from '../db/db.js'

// Adds a change to the outbox. Must be called inside the same Dexie
// transaction as the change itself (the transaction lists db.outbox), so the
// change and its outbox entry are saved together or not at all.
//
// Entries are merged so the queue stays short:
//   saveReport  one per report: the push sends the report as it is *then*
//   setStatus   one per report: the first `from`, the latest `to`
// Nothing is ever removed here: a delete is queued after an upload and the
// push skips the upload of a row that no longer exists. That way an entry
// that is being sent at this moment cannot be lost.
export async function enqueue(entry) {
  if (entry.op === 'saveReport' || entry.op === 'setStatus') {
    const existing = await db.outbox
      .where('reportUuid')
      .equals(entry.reportUuid)
      .filter((queued) => queued.op === entry.op)
      .first()

    if (existing) {
      if (entry.op === 'setStatus') await db.outbox.update(existing.id, { to: entry.to })
      return
    }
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
