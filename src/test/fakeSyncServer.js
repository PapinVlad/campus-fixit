import { SyncError } from '../sync/errors.js'

// An in-memory stand-in for src/sync/api.js, installed for every test by
// setup.js. It keeps the server rules the sync engine relies on:
//   insertReport        ON CONFLICT DO NOTHING
//   updateReportContent only when the server copy is older (last write wins)
//   compareAndSetStatus only when the status is still `from`; the 0006 rules
//                       ("after" photo to resolve, note to reopen)
//   report_events       written on insert and on every status change
//   profiles            everyone's name and role
//   server_updated_at   a server clock that moves on every change
//   sync_deletions      written for every deleted report / photo
// Permissions (RLS) are not simulated; a test injects a refusal with failNext().
//
//   fakeServer.failNext('uploadPhotoFile', networkError())
//   fakeServer.editReport(id, { status: 'in_progress' })   // someone else's change
//   fakeServer.calls                                       // ['insertReport', ...]

export function networkError() {
  return new SyncError('Failed to fetch', { transient: true })
}

export function refusal(code = '42501', message = 'new row violates row-level security policy') {
  return new SyncError(message, { transient: false, code, status: 403 })
}

function createState() {
  return {
    reports: new Map(),
    photos: new Map(),
    files: new Map(),
    deletions: [],
    events: [],
    profiles: new Map(),
    actingUser: 'user-1', // auth.uid() of the requests: the signed-in test user
    calls: [],
    failures: new Map(), // function name → [errors to throw, in order]
    clock: Date.parse('2026-11-23T12:00:00.000Z'),
  }
}

let state = createState()

// Each change gets a later server time, like clock_timestamp().
function tick() {
  state.clock += 1000
  return new Date(state.clock).toISOString()
}

function changedSince(rows, column, since, from, to) {
  return rows
    .filter((row) => !since || Date.parse(row[column]) > Date.parse(since))
    .sort((a, b) => Date.parse(a[column]) - Date.parse(b[column]))
    .slice(from, to + 1)
    .map((row) => ({ ...row }))
}

// What the log_report_status trigger does.
function logEvent(reportId, fromStatus, toStatus, note = null) {
  state.events.push({
    id: state.events.length + 1,
    report_id: reportId,
    from_status: fromStatus,
    to_status: toStatus,
    changed_by: state.actingUser,
    note,
    created_at: tick(),
  })
}

function logDeletion(entity, entityId, reportId) {
  state.deletions.push({ id: state.deletions.length + 1, entity, entity_id: entityId, report_id: reportId, deleted_at: tick() })
}

// Removes a report with ON DELETE CASCADE for its photos and history.
function removeReport(id) {
  if (!state.reports.delete(id)) return
  for (const [photoId, photo] of state.photos) {
    if (photo.report_id === id) {
      state.photos.delete(photoId)
      logDeletion('photo', photoId, id)
    }
  }
  state.events = state.events.filter((event) => event.report_id !== id)
  logDeletion('report', id, id)
}

// Wraps each api function: records the call and throws an injected failure.
function endpoint(name, handler) {
  return async (...args) => {
    state.calls.push(name)
    const queued = state.failures.get(name)
    if (queued?.length) throw queued.shift()
    return handler(...args)
  }
}

export const fakeApi = {
  insertReport: endpoint('insertReport', (row) => {
    if (state.reports.has(row.id)) return false
    state.reports.set(row.id, {
      assigned_to: null,
      duplicate_of: null,
      resolved_at: null,
      resolved_by: null,
      ...row,
      server_updated_at: tick(),
    })
    logEvent(row.id, null, row.status)
    return true
  }),

  updateReportContent: endpoint('updateReportContent', (id, content) => {
    const row = state.reports.get(id)
    if (!row || Date.parse(row.updated_at) >= Date.parse(content.updated_at)) return 0
    Object.assign(row, content, { server_updated_at: tick() })
    return 1
  }),

  compareAndSetStatus: endpoint('compareAndSetStatus', (id, from, update) => {
    const row = state.reports.get(id)
    if (!row || row.status !== from) return 0

    const to = update.status
    const duplicateOf = update.duplicate_of !== undefined ? update.duplicate_of : row.duplicate_of
    const hasAfterPhoto = [...state.photos.values()].some(
      (photo) => photo.report_id === id && photo.kind === 'after',
    )
    if (to === 'resolved' && from !== 'resolved' && !duplicateOf && !hasAfterPhoto) {
      throw refusal('23514', 'An "after" photo is needed to resolve a report.')
    }
    if (from === 'resolved' && to !== 'resolved' && !update.status_note?.trim()) {
      throw refusal('23514', 'A note is needed to reopen a report.')
    }

    Object.assign(row, update)
    if (to === 'resolved') {
      row.resolved_at = new Date(state.clock).toISOString()
      row.resolved_by = state.actingUser
    } else {
      row.resolved_at = null
      row.resolved_by = null
      row.duplicate_of = null
    }
    row.server_updated_at = tick()
    if (to !== from) logEvent(id, from, to, update.status_note)
    return 1
  }),

  fetchReportById: endpoint('fetchReportById', (id) => {
    const row = state.reports.get(id)
    return row ? { ...row } : null
  }),

  fetchProfiles: endpoint('fetchProfiles', () => [...state.profiles.values()].map((row) => ({ ...row }))),

  fetchEventsSince: endpoint('fetchEventsSince', (since, from, to) =>
    changedSince(state.events, 'created_at', since, from, to),
  ),

  // Like the RLS delete policy (0002): only the reporter, only while "new".
  // Returns whether a row was deleted (0 rows is not an error).
  deleteReportRow: endpoint('deleteReportRow', (id) => {
    const row = state.reports.get(id)
    if (!row || row.reporter_id !== state.actingUser || row.status !== 'new') return false
    removeReport(id)
    return true
  }),

  uploadPhotoFile: endpoint('uploadPhotoFile', (path, blob) => {
    state.files.set(path, blob)
  }),

  insertPhotoRow: endpoint('insertPhotoRow', (row) => {
    if (!state.reports.has(row.report_id)) {
      throw new SyncError('violates foreign key constraint', { transient: false, code: '23503' })
    }
    if (!state.photos.has(row.id)) state.photos.set(row.id, { ...row, server_updated_at: tick() })
  }),

  deletePhotoRow: endpoint('deletePhotoRow', (id) => {
    const photo = state.photos.get(id)
    if (!photo) return false
    state.photos.delete(id)
    logDeletion('photo', id, photo.report_id)
    return true
  }),

  removePhotoFiles: endpoint('removePhotoFiles', (paths) => {
    paths.forEach((path) => state.files.delete(path))
  }),

  downloadPhotoFile: endpoint('downloadPhotoFile', (path) => {
    const blob = state.files.get(path)
    if (!blob) throw new SyncError('Object not found', { transient: false, status: 404 })
    return blob
  }),

  fetchReportsChangedSince: endpoint('fetchReportsChangedSince', (since, from, to) =>
    changedSince([...state.reports.values()], 'server_updated_at', since, from, to),
  ),

  fetchPhotosChangedSince: endpoint('fetchPhotosChangedSince', (since, from, to) =>
    changedSince([...state.photos.values()], 'server_updated_at', since, from, to),
  ),

  fetchDeletionsSince: endpoint('fetchDeletionsSince', (since, from, to) =>
    changedSince(state.deletions, 'deleted_at', since, from, to),
  ),
}

// Helpers for tests: look at the server and change it "as someone else".
export const fakeServer = {
  get calls() {
    return state.calls
  },
  get reports() {
    return state.reports
  },
  get photos() {
    return state.photos
  },
  get files() {
    return state.files
  },
  get deletions() {
    return state.deletions
  },
  get events() {
    return state.events
  },

  // Whose requests the server sees (auth.uid()).
  actAs(userId) {
    state.actingUser = userId
  },

  addProfile(row) {
    state.profiles.set(row.id, { email: `${row.id}@uws.ac.uk`, full_name: null, role: 'reporter', ...row })
  },

  failNext(name, error) {
    state.failures.set(name, [...(state.failures.get(name) ?? []), error])
  },

  // A report made by another user (reporter_id differs from the test user).
  addReport(fields) {
    const now = new Date(state.clock).toISOString()
    const row = {
      id: crypto.randomUUID(),
      reporter_id: 'someone-else',
      category: 'lighting',
      title: 'Lamp out',
      description: null,
      lat: null,
      lng: null,
      accuracy: null,
      location_source: null,
      heading: null,
      heading_absolute: false,
      needs_calibration: false,
      tilt: null,
      status: 'new',
      assigned_to: null,
      duplicate_of: null,
      created_at: now,
      updated_at: now,
      resolved_at: null,
      resolved_by: null,
      ...fields,
      server_updated_at: tick(),
    }
    state.reports.set(row.id, row)
    return row
  },

  addPhoto(reportId, blob, fields = {}) {
    const id = crypto.randomUUID()
    const path = `${reportId}/${id}.jpg`
    state.files.set(path, blob)
    const row = {
      id,
      report_id: reportId,
      kind: 'before',
      storage_path: path,
      source: 'camera',
      lat: null,
      lng: null,
      accuracy: null,
      location_source: null,
      heading: null,
      heading_absolute: false,
      needs_calibration: false,
      tilt: null,
      taken_at: new Date(state.clock).toISOString(),
      uploaded_by: 'someone-else',
      ...fields,
      server_updated_at: tick(),
    }
    state.photos.set(id, row)
    return row
  },

  // A change made on the server by someone else (e.g. Estates).
  // A status in `changes` is logged like the trigger would, by `changedBy`.
  editReport(id, changes, changedBy = 'estates-1') {
    const row = state.reports.get(id)
    const oldStatus = row.status
    Object.assign(row, changes, { server_updated_at: tick() })
    if (changes.status && changes.status !== oldStatus) {
      const acting = state.actingUser
      state.actingUser = changedBy
      logEvent(id, oldStatus, changes.status, changes.status_note ?? null)
      state.actingUser = acting
    }
  },

  // A delete on the server by someone with the right to do it.
  deleteReport(id) {
    removeReport(id)
  },

  reset() {
    state = createState()
  },
}
