import { distanceMetres } from './location.js'

// Orders the Estates queue. Pure, so it is easy to test.
//   no position  oldest first (the longest waiting fault comes first)
//   a position   nearest first; reports without a location go last, oldest first
// Returns [{ report, distance }]; distance in metres or null.
export function sortQueue(reports, position = null) {
  const items = reports.map((report) => ({
    report,
    distance:
      position && report.lat != null && report.lng != null
        ? distanceMetres(position, report)
        : null,
  }))

  return items.sort((a, b) => {
    if (position) {
      if (a.distance === null && b.distance !== null) return 1
      if (b.distance === null && a.distance !== null) return -1
      if (a.distance !== null && b.distance !== null) return a.distance - b.distance
    }
    return a.report.createdAt - b.report.createdAt
  })
}
