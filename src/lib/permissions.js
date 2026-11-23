// What the signed-in user may do with a report. These mirror the server's
// RLS policies (supabase/migrations 0002–0003) so the app does not offer a
// change the server will refuse. They only decide what is SHOWN: the server
// still checks every request.

// A report with no reporter yet was made on this device and has not been
// synced: it will become the signed-in user's on the first sync.
export function isMine(report, userId) {
  return !report.reporterId || report.reporterId === userId
}

// Reporters edit and delete their own report while it is new.
export function canEditReport(report, userId) {
  return isMine(report, userId) && report.status === 'new'
}

// Only the Estates team moves a report through its statuses.
export function canChangeStatus(role) {
  return role === 'estates'
}

// A "before" photo: the reporter, while their report is new.
// An "after" photo (the report is resolved): Estates.
export function canAddPhoto(report, userId, role) {
  if (report.status === 'resolved') return canChangeStatus(role)
  return canEditReport(report, userId)
}
