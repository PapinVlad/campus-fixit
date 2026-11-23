import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db.js'

// A database as S3.5 left it on a phone: version 1, numeric ids, no uuids.
async function createVersion1Database() {
  const old = new Dexie('campus-fixit')
  old.version(1).stores({
    reports: '++id, category, status, createdAt, syncStatus',
    photos: '++id, reportId',
    recipients: 'category',
  })
  await old.open()

  const newId = await old.reports.add({
    title: 'Lamp out',
    category: 'lighting',
    status: 'new',
    syncStatus: 'sent',
    createdAt: 1000,
    updatedAt: 1000,
  })
  const resolvedId = await old.reports.add({
    title: 'Bench fixed',
    category: 'furniture',
    status: 'resolved',
    syncStatus: 'pending',
    createdAt: 2000,
    updatedAt: 3000,
  })
  await old.photos.bulkAdd([
    { reportId: newId, kind: 'before', blob: new Blob(['a']), thumb: new Blob(['a']) },
    { reportId: resolvedId, kind: 'after', blob: new Blob(['b']), thumb: new Blob(['b']) },
  ])
  await old.recipients.put({ category: 'lighting', name: 'Estates', email: 'e@uws.ac.uk' })
  old.close()

  return { newId, resolvedId }
}

beforeEach(async () => {
  db.close()
  await Dexie.delete('campus-fixit')
})

afterEach(async () => {
  db.close()
  await Dexie.delete('campus-fixit')
  await db.open()
})

describe('Dexie version 1 → 3 (the version 2 upgrade runs on the way)', () => {
  it('keeps every report, photo and recipient, with their ids', async () => {
    const { newId, resolvedId } = await createVersion1Database()

    await db.open()

    expect(db.verno).toBe(3)
    expect(await db.reports.get(newId)).toMatchObject({ title: 'Lamp out', createdAt: 1000 })
    expect(await db.reports.get(resolvedId)).toMatchObject({ title: 'Bench fixed', status: 'resolved' })
    expect(await db.photos.count()).toBe(2)
    expect(await db.recipients.get('lighting')).toMatchObject({ name: 'Estates' })
  })

  it('gives every report and photo a uuid, unowned and waiting for its first upload', async () => {
    await createVersion1Database()
    await db.open()

    const reports = await db.reports.toArray()
    const photos = await db.photos.toArray()
    for (const row of [...reports, ...photos]) {
      expect(row.uuid).toMatch(/^[0-9a-f-]{36}$/)
      expect(row.onServer).toBe(false)
    }
    for (const report of reports) {
      expect(report).toMatchObject({ reporterId: null, syncStatus: 'pending' })
    }
    expect(new Set([...reports, ...photos].map((row) => row.uuid)).size).toBe(4)
  })

  it('queues both reports, the status of the resolved one, and then the photos', async () => {
    const { resolvedId } = await createVersion1Database()
    await db.open()

    const entries = await db.outbox.orderBy('id').toArray()
    const resolvedUuid = (await db.reports.get(resolvedId)).uuid

    expect(entries.map((entry) => entry.op)).toEqual([
      'saveReport',
      'saveReport',
      'setStatus',
      'uploadPhoto',
      'uploadPhoto',
    ])
    expect(entries[2]).toMatchObject({ reportUuid: resolvedUuid, from: 'new', to: 'resolved' })
  })
})
