import { CheckCircle2, Copy, RotateCcw, UserCheck } from 'lucide-react'
import { useState } from 'react'
import {
  markDuplicate,
  reopenReport,
  resolveReport,
  takeOnReport,
} from '../../db/reportsRepository.js'
import { HAPTICS, vibrate } from '../../lib/haptics.js'
import controls from '../../styles/controls.module.css'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import DuplicatePicker from './DuplicatePicker.jsx'
import styles from './EstatesActions.module.css'
import ReopenDialog from './ReopenDialog.jsx'
import ResolveDialog from './ResolveDialog.jsx'
import SendReport from './SendReport.jsx'

// What the Estates team can do with a report, by status:
//   New          Take on · Resolve · Mark as duplicate
//   In progress  Resolve · Mark as duplicate
//   Resolved     Reopen
// and always "Forward to contractor". Each action changes the report on the
// device at once and waits in the outbox ("Waiting to sync") until the
// server confirms; the server checks the role and the rules again.
export default function EstatesActions({ report, photos, userId }) {
  // The open sheet: 'resolve' | 'duplicate' | 'reopen' | null
  const [sheet, setSheet] = useState(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  const isOpen = report.status !== 'resolved'

  // Runs a step; a failure here is local (e.g. storage full), not the server.
  async function run(step) {
    setSaveFailed(false)
    try {
      await step()
      // A short buzz confirms the status change (the pill animates too)
      vibrate(HAPTICS.statusChange)
      setSheet(null)
    } catch {
      setSaveFailed(true)
    }
  }

  // Resolve with the "after" photo (from the camera or the sheet's upload).
  async function handleAfterPhoto(photo) {
    setCameraOpen(false)
    await run(() => resolveReport(report.id, photo, userId))
  }

  return (
    <section className={styles.section} aria-labelledby="estates-actions">
      <h2 id="estates-actions" className={styles.subheading}>
        Estates actions
      </h2>

      <div className={styles.buttons}>
        {report.status === 'new' && (
          <button
            type="button"
            className={controls.primary}
            onClick={() => run(() => takeOnReport(report.id, userId))}
          >
            <UserCheck aria-hidden="true" size={18} />
            Take on
          </button>
        )}
        {/* One hi-vis button: the next step for this report (Take on, then Resolve) */}
        {isOpen && (
          <button
            type="button"
            className={report.status === 'in_progress' ? controls.primary : controls.button}
            onClick={() => setSheet('resolve')}
          >
            <CheckCircle2 aria-hidden="true" size={18} />
            Resolve
          </button>
        )}
        {isOpen && (
          <button type="button" className={controls.button} onClick={() => setSheet('duplicate')}>
            <Copy aria-hidden="true" size={18} />
            Mark as duplicate
          </button>
        )}
        {!isOpen && (
          <button type="button" className={controls.button} onClick={() => setSheet('reopen')}>
            <RotateCcw aria-hidden="true" size={18} />
            Reopen
          </button>
        )}
      </div>

      {saveFailed && (
        <p className={controls.error} role="alert">
          That could not be saved. The device may be out of storage.
        </p>
      )}

      <ResolveDialog
        open={sheet === 'resolve'}
        onTakePhoto={() => {
          setSheet(null)
          setCameraOpen(true)
        }}
        // Errors go back to the sheet, which shows its own message.
        onPhoto={(photo) =>
          resolveReport(report.id, photo, userId).then(() => {
            vibrate(HAPTICS.statusChange)
            setSheet(null)
          })
        }
        onCancel={() => setSheet(null)}
      />

      {cameraOpen && (
        <EvidenceCamera
          onPhoto={handleAfterPhoto}
          // "Upload a photo instead": back to the sheet, which has the upload.
          onUseFilePicker={() => {
            setCameraOpen(false)
            setSheet('resolve')
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}

      <DuplicatePicker
        open={sheet === 'duplicate'}
        report={report}
        onPick={(originalId) => run(() => markDuplicate(report.id, originalId, userId))}
        onCancel={() => setSheet(null)}
      />

      <ReopenDialog
        open={sheet === 'reopen'}
        onReopen={(note) => run(() => reopenReport(report.id, note))}
        onCancel={() => setSheet(null)}
      />

      <SendReport report={report} photos={photos} />
    </section>
  )
}
