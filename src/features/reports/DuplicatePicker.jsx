import { useLiveQuery } from 'dexie-react-hooks'
import BottomSheet from '../../components/BottomSheet.jsx'
import { findNearbyOpenReports } from '../../db/reportsRepository.js'
import { formatRelativeTime } from '../../lib/formatTime.js'
import { hasLocation } from '../../lib/location.js'
import styles from './DuplicatePicker.module.css'

const RADIUS_M = 50

// "Mark as duplicate": the open reports of the same category within 50 m,
// nearest first. Picking one closes this report as its duplicate.
export default function DuplicatePicker({ open, report, onPick, onCancel }) {
  // Live, so a report that is resolved meanwhile disappears from the list.
  const candidates = useLiveQuery(
    () => (open ? findNearbyOpenReports(report, RADIUS_M, report.id) : []),
    [open, report],
  )

  const located = hasLocation(report)

  return (
    <BottomSheet open={open} title="Mark as duplicate" onClose={onCancel}>
      {!located && (
        <p>This report has no location, so reports nearby cannot be found.</p>
      )}

      {located && candidates?.length === 0 && (
        <p>No open report of the same category within {RADIUS_M} m.</p>
      )}

      {candidates?.length > 0 && (
        <>
          <p>Which report is the original? This one will be closed and point to it.</p>
          <ul className={styles.list}>
            {candidates.map(({ report: candidate, distance }) => (
              <li key={candidate.id}>
                <button type="button" className={styles.option} onClick={() => onPick(candidate.id)}>
                  <span className={styles.title}>{candidate.title}</span>
                  <span className={styles.meta}>
                    {Math.round(distance)} m away · reported {formatRelativeTime(candidate.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <button type="button" className={styles.cancel} onClick={onCancel}>
        Cancel
      </button>
    </BottomSheet>
  )
}
