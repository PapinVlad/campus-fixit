import { Link } from 'react-router'
import BottomSheet from '../../components/BottomSheet.jsx'
import controls from '../../styles/controls.module.css'
import styles from './DuplicateWarning.module.css'
import StatusBadge from './StatusBadge.jsx'

// Shown on Save when an open report of the same category already exists
// close by: the same fault may have been reported already.
// duplicate: { report, distance } (distance in metres), or null = closed.
// "View" opens the existing report (the new one is dropped);
// "Report anyway" saves the new one.
export default function DuplicateWarning({ duplicate, saveFailed, onReportAnyway, onCancel }) {
  return (
    <BottomSheet open={duplicate !== null} title="Already reported?" onClose={onCancel}>
      {duplicate && (
        <>
          <p>Possible duplicate, {Math.round(duplicate.distance)} m away:</p>

          <div className={styles.existing}>
            <strong className={styles.title}>{duplicate.report.title}</strong>
            <StatusBadge status={duplicate.report.status} />
          </div>

          <p className={styles.note}>
            “View” opens that report and does not save the new one.
          </p>

          {saveFailed && (
            <p className={controls.error} role="alert">
              The report could not be saved. The device may be out of storage.
            </p>
          )}

          <Link to={`/reports/${duplicate.report.id}`} className={controls.primary}>
            View
          </Link>
          <button type="button" className={controls.button} onClick={onReportAnyway}>
            Report anyway
          </button>
          <button type="button" className={styles.cancel} onClick={onCancel}>
            Back to the form
          </button>
        </>
      )}
    </BottomSheet>
  )
}
