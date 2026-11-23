// Dexie (camelCase, times in ms) ⇄ Postgres (snake_case, ISO times).
// Pure functions, so the rules can be tested without a server.

export const BUCKET = 'report-photos'

// Where a photo lives in Storage. The first folder is the report id: the
// Storage policies find the report from it (migration 0003).
export function photoPath(reportUuid, photoUuid) {
  return `${reportUuid}/${photoUuid}.jpg`
}

function toIso(ms) {
  return ms == null ? null : new Date(ms).toISOString()
}

function toMs(iso) {
  return iso == null ? null : Date.parse(iso)
}

// A location is all or nothing on the server (check constraint). Rows saved
// before S3.5 may have coordinates without a source: those were GPS.
function locationOf(item) {
  const has = item.lat != null && item.lng != null
  return {
    lat: has ? item.lat : null,
    lng: has ? item.lng : null,
    accuracy: has ? (item.accuracy ?? null) : null,
    location_source: has ? (item.locationSource ?? 'gps') : null,
  }
}

function directionOf(item) {
  return {
    heading: item.heading ?? null,
    heading_absolute: Boolean(item.headingAbsolute),
    needs_calibration: Boolean(item.needsCalibration),
    tilt: item.tilt ?? null,
  }
}

// What the reporter may change: everything except status and assignment.
export function toReportContent(report) {
  return {
    category: report.category,
    title: report.title,
    description: report.description || null,
    ...locationOf(report),
    ...directionOf(report),
    updated_at: toIso(report.updatedAt),
  }
}

// A report seen by the server for the first time is always 'new' (RLS).
// A different local status follows as its own setStatus entry.
export function toNewReportRow(report, userId) {
  return {
    id: report.uuid,
    reporter_id: userId,
    ...toReportContent(report),
    status: 'new',
    created_at: toIso(report.createdAt),
  }
}

// The fields the server decides. On a conflict the server's value wins.
export const WORKFLOW_FIELDS = ['status', 'assignedTo', 'duplicateOf', 'resolvedAt', 'resolvedBy']

export function fromReportRow(row) {
  return {
    uuid: row.id,
    reporterId: row.reporter_id,
    category: row.category,
    title: row.title,
    description: row.description ?? '',
    lat: row.lat,
    lng: row.lng,
    accuracy: row.accuracy,
    locationSource: row.location_source,
    heading: row.heading,
    headingAbsolute: row.heading_absolute,
    needsCalibration: row.needs_calibration,
    tilt: row.tilt,
    status: row.status,
    assignedTo: row.assigned_to,
    duplicateOf: row.duplicate_of,
    resolvedAt: toMs(row.resolved_at),
    resolvedBy: row.resolved_by,
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
  }
}

export function toPhotoRow(photo, reportUuid, userId) {
  return {
    id: photo.uuid,
    report_id: reportUuid,
    kind: photo.kind ?? 'before',
    storage_path: photoPath(reportUuid, photo.uuid),
    source: photo.source ?? 'upload',
    ...locationOf(photo),
    ...directionOf(photo),
    taken_at: toIso(photo.createdAt),
    uploaded_by: userId,
  }
}

export function fromPhotoRow(row) {
  return {
    uuid: row.id,
    kind: row.kind,
    source: row.source,
    lat: row.lat,
    lng: row.lng,
    accuracy: row.accuracy,
    locationSource: row.location_source,
    heading: row.heading,
    headingAbsolute: row.heading_absolute,
    needsCalibration: row.needs_calibration,
    tilt: row.tilt,
    createdAt: toMs(row.taken_at),
  }
}

// One workflow step as the server update: the status, the note (always sent,
// so an old note is never copied into the next history line), and only the
// other fields the step sets.
export function toWorkflowUpdate(entry) {
  const update = { status: entry.to, status_note: entry.note ?? null }
  if (entry.assignedTo !== undefined) update.assigned_to = entry.assignedTo
  if (entry.duplicateOf !== undefined) update.duplicate_of = entry.duplicateOf
  return update
}

export function fromProfileRow(row) {
  return { id: row.id, email: row.email, fullName: row.full_name, role: row.role }
}

export function fromEventRow(row) {
  return {
    id: row.id,
    reportUuid: row.report_id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    changedBy: row.changed_by,
    note: row.note,
    createdAt: toMs(row.created_at),
  }
}
