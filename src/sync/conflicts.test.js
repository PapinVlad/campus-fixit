import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport, setStatus, updateReport } from '../db/reportsRepository.js'
import { fakeServer } from '../test/fakeSyncServer.js'
import { runSync } from './syncEngine.js'

const USER = 'user-1'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

async function syncedReport(fields = {}) {
  const id = await createReport({ title: 'Lamp out', category: 'lighting', ...fields })
  await runSync({ userId: USER })
  return { id, uuid: (await db.reports.get(id)).uuid }
}

describe('conflicts: the server wins for the workflow fields', () => {
  it('an offline status change loses to a change Estates made first', async () => {
    const { id, uuid } = await syncedReport()

    // Offline here: new → resolved. Meanwhile Estates: new → in_progress.
    await setStatus(id, 'resolved')
    fakeServer.editReport(uuid, { status: 'in_progress', assigned_to: 'estates-1' })

    await runSync({ userId: USER })

    // The compare-and-set found 'in_progress', not 'new': nothing changed there…
    expect(fakeServer.reports.get(uuid).status).toBe('in_progress')
    // …and the pull put the server's value back here.
    expect(await db.reports.get(id)).toMatchObject({
      status: 'in_progress',
      assignedTo: 'estates-1',
      syncStatus: 'sent',
    })
  })

  it('a status change goes through when nobody changed it meanwhile', async () => {
    const { id, uuid } = await syncedReport()

    await setStatus(id, 'in_progress')
    await runSync({ userId: USER })

    expect(fakeServer.reports.get(uuid).status).toBe('in_progress')
    expect((await db.reports.get(id)).status).toBe('in_progress')
  })

  it('pending content edits are kept while the workflow fields come from the server', async () => {
    const { id, uuid } = await syncedReport()
    await updateReport(id, { title: 'Edited here' })
    // The edit is still queued (the push failed), the pull runs anyway.
    fakeServer.failNext('updateReportContent', new Error('Failed to fetch'))
    fakeServer.editReport(uuid, { status: 'in_progress' })

    await runSync({ userId: USER })

    expect(await db.reports.get(id)).toMatchObject({
      title: 'Edited here',
      status: 'in_progress',
      syncStatus: 'pending',
    })
  })
})

describe('conflicts: last write wins for the content', () => {
  it('a later edit on the server beats an earlier edit made here offline', async () => {
    const { id, uuid } = await syncedReport()
    await updateReport(id, { title: 'Edited here first' })
    const localTime = (await db.reports.get(id)).updatedAt

    // Someone saved a later edit before this device came back online.
    fakeServer.editReport(uuid, {
      title: 'Edited on the server later',
      updated_at: new Date(localTime + 60_000).toISOString(),
    })

    await runSync({ userId: USER })

    expect(fakeServer.reports.get(uuid).title).toBe('Edited on the server later')
    expect(await db.reports.get(id)).toMatchObject({
      title: 'Edited on the server later',
      syncStatus: 'sent',
    })
  })

  it('a later edit made here beats an earlier edit on the server', async () => {
    const { id, uuid } = await syncedReport()
    fakeServer.editReport(uuid, {
      title: 'Edited on the server',
      updated_at: new Date(Date.now() - 60_000).toISOString(),
    })
    await updateReport(id, { title: 'Edited here later' })

    await runSync({ userId: USER })

    expect(fakeServer.reports.get(uuid).title).toBe('Edited here later')
    expect((await db.reports.get(id)).title).toBe('Edited here later')
  })
})
