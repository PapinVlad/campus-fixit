import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '../test/mockSupabase.js'

// setup.js replaces api.js with the in-memory server for every other test;
// here the real module runs against a Supabase client that records each
// query, to check the exact conditions it sends.
const api = await vi.importActual('./api.js')

// A query builder that accepts any chain (.update().eq().lt()…), remembers
// it, and resolves like supabase-js to { data, error, status }.
function recordQuery(result) {
  const calls = []
  const query = new Proxy(
    {},
    {
      get(_, name) {
        if (name === 'then') {
          return (resolve, reject) => Promise.resolve(result).then(resolve, reject)
        }
        return (...args) => {
          calls.push([name, ...args])
          return query
        }
      },
    },
  )
  return { query, calls }
}

let recorded

function answerWith(result) {
  recorded = recordQuery(result)
  fakeSupabase.from.mockImplementation((table) => {
    recorded.calls.push(['from', table])
    return recorded.query
  })
}

beforeEach(() => {
  fakeSupabase.storage = {
    from: vi.fn(() => ({
      upload: vi.fn(async () => ({ data: null, error: { status: 409, message: 'The resource already exists' } })),
      remove: vi.fn(async () => ({ data: [], error: null })),
    })),
  }
})

afterEach(() => {
  delete fakeSupabase.storage
})

describe('api: the conditions behind the conflict rules', () => {
  it('content update only where the server copy is older (last write wins)', async () => {
    answerWith({ data: [{ id: 'r1' }], error: null, status: 200 })
    const content = { title: 'New', updated_at: '2026-11-23T12:00:00.000Z' }

    const changed = await api.updateReportContent('r1', content)

    expect(changed).toBe(1)
    expect(recorded.calls).toEqual([
      ['from', 'reports'],
      ['update', content],
      ['eq', 'id', 'r1'],
      ['lt', 'updated_at', '2026-11-23T12:00:00.000Z'],
      ['select', 'id'],
    ])
  })

  it('status change only where the server still has the old status (compare-and-set)', async () => {
    answerWith({ data: [], error: null, status: 200 })

    const changed = await api.compareAndSetStatus('r1', 'new', { status: 'resolved', status_note: null })

    expect(changed).toBe(0)
    expect(recorded.calls).toContainEqual(['update', { status: 'resolved', status_note: null }])
    expect(recorded.calls).toContainEqual(['eq', 'status', 'new'])
  })

  it('creates a report with ON CONFLICT DO NOTHING, so a retry is harmless', async () => {
    answerWith({ data: [], error: null, status: 201 })

    const created = await api.insertReport({ id: 'r1' })

    expect(created).toBe(false)
    expect(recorded.calls).toContainEqual([
      'upsert',
      { id: 'r1' },
      { onConflict: 'id', ignoreDuplicates: true },
    ])
  })

  it('asks for changes after the cursor, oldest first, one page at a time', async () => {
    answerWith({ data: [], error: null, status: 200 })

    await api.fetchReportsChangedSince('2026-11-23T12:00:00.000Z', 0, 199)

    expect(recorded.calls).toEqual([
      ['from', 'reports'],
      ['select', '*'],
      ['gt', 'server_updated_at', '2026-11-23T12:00:00.000Z'],
      ['order', 'server_updated_at', { ascending: true }],
      ['range', 0, 199],
    ])
  })
})

describe('api: errors', () => {
  it('turns an RLS refusal into a permanent SyncError', async () => {
    answerWith({ data: null, error: { code: '42501', message: 'row-level security' }, status: 403 })

    await expect(api.insertReport({ id: 'r1' })).rejects.toMatchObject({
      name: 'SyncError',
      transient: false,
      code: '42501',
    })
  })

  it('turns a lost connection into a transient SyncError', async () => {
    answerWith({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 })

    await expect(api.deleteReportRow('r1')).rejects.toMatchObject({ transient: true })
  })

  it('treats "file already exists" as a finished upload (the retry of a lost answer)', async () => {
    await expect(api.uploadPhotoFile('r1/p1.jpg', new Blob(['x']))).resolves.toBeUndefined()
  })
})
