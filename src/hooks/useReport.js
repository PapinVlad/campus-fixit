import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db.js'

// Live single report with its photos. `id` may be the string from the URL.
export function useReport(id) {
  const reportId = Number(id)

  const result = useLiveQuery(async () => {
    const report = await db.reports.get(reportId)
    if (!report) return { report: null, photos: [] }

    const photos = await db.photos.where('reportId').equals(reportId).toArray()
    return { report, photos }
  }, [reportId])

  // undefined = still loading; report: null = no report with this id.
  if (result === undefined) return { report: null, photos: [], loading: true }
  return { ...result, loading: false }
}
