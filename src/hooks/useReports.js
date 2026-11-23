import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db.js'
import { isMine } from '../lib/permissions.js'

function matchesSearch(report, search) {
  const text = `${report.title} ${report.description}`.toLowerCase()
  return text.includes(search.trim().toLowerCase())
}

async function queryReports({ category, status, search, mineOf, hideResolved }) {
  // Start from an index when a filter is set, so IndexedDB does that part.
  let reports
  if (category) {
    reports = await db.reports.where('category').equals(category).toArray()
  } else if (status) {
    reports = await db.reports.where('status').equals(status).toArray()
  } else {
    reports = await db.reports.toArray()
  }

  // The rest is filtered in memory: a phone holds a few hundred reports at most.
  const filtered = reports
    .filter((report) => !status || report.status === status)
    .filter((report) => !hideResolved || report.status !== 'resolved')
    .filter((report) => mineOf === undefined || isMine(report, mineOf))
    .filter((report) => !search || matchesSearch(report, search))
    .sort((a, b) => b.createdAt - a.createdAt)

  // Attach the first photo's thumbnail for the list card.
  return Promise.all(
    filtered.map(async (report) => {
      const firstPhoto = await db.photos.where('reportId').equals(report.id).first()
      return { ...report, thumb: firstPhoto?.thumb ?? null }
    }),
  )
}

// Live list of reports. useLiveQuery re-runs the query whenever the reports
// or photos tables change, so the screen updates without refetching by hand.
//   mineOf        a user id: only that user's reports ("Mine"); undefined = all
//   hideResolved  leave resolved reports out (the map's default)
export function useReports({
  category = '',
  status = '',
  search = '',
  mineOf = undefined,
  hideResolved = false,
} = {}) {
  const reports = useLiveQuery(
    () => queryReports({ category, status, search, mineOf, hideResolved }),
    [category, status, search, mineOf, hideResolved],
  )

  // useLiveQuery returns undefined until the first result arrives.
  return { reports: reports ?? [], loading: reports === undefined }
}
