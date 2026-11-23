import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Camera, Lock, Pencil, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { db } from '../../db/db.js'
import { addPhoto, deleteReport } from '../../db/reportsRepository.js'
import { useAuth } from '../../hooks/useAuth.js'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { useReport } from '../../hooks/useReport.js'
import { useRole } from '../../hooks/useRole.js'
import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import { formatLocation } from '../../lib/location.js'
import { nameOf } from '../../lib/people.js'
import { canChangeStatus, canEditReport, isMine } from '../../lib/permissions.js'
import controls from '../../styles/controls.module.css'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import BeforeAfterSlider from './BeforeAfterSlider.jsx'
import CategoryChip from './CategoryChip.jsx'
import EstatesActions from './EstatesActions.jsx'
import styles from './ReportDetailScreen.module.css'
import ReportNotFound from './ReportNotFound.jsx'
import StatusBadge from './StatusBadge.jsx'
import StatusStepper from './StatusStepper.jsx'
import StatusTimeline from './StatusTimeline.jsx'
import SyncBadge from './SyncBadge.jsx'

const NOT_RECORDED = 'Not recorded'

// "Before · NE 47° · 12° down · ±8 m" for a camera photo; an uploaded one
// ends with "location set manually" or "no location" as the user chose.
// `!= null` also covers photos saved before these fields existed (undefined).
function describePhoto(photo) {
  const parts = [photo.kind === 'after' ? 'After' : 'Before']
  if (photo.heading != null) parts.push(formatHeading(photo.heading))
  if (photo.tilt != null) parts.push(formatTilt(photo.tilt))
  if (photo.heading == null && photo.tilt == null) {
    // Only the live camera reads the compass; an uploaded file has no direction.
    parts.push(
      photo.source === 'upload'
        ? 'Direction not recorded (uploaded photo)'
        : 'Direction not recorded',
    )
  }
  if (photo.locationSource === 'manual') {
    parts.push('location set manually')
  } else {
    parts.push(photo.accuracy != null ? `±${Math.round(photo.accuracy)} m` : 'no location')
  }
  return parts.join(' · ')
}

// "Handled by Sam Estates", from the profiles the sync keeps on the device.
function HandledBy({ assignedTo }) {
  const profile = useLiveQuery(() => db.profiles.get(assignedTo), [assignedTo])
  return <>{nameOf(profile, 'the Estates team')}</>
}

// "Duplicate of “Lamp out” — view original", when the report was closed as
// a duplicate. The original may not be on this device (e.g. deleted).
function DuplicateLink({ originalUuid }) {
  const original = useLiveQuery(
    () => db.reports.where('uuid').equals(originalUuid).first(),
    [originalUuid],
  )
  if (original === undefined) {
    return <p className={styles.duplicate}>Closed as a duplicate. The original is not on this device.</p>
  }
  return (
    <p className={styles.duplicate}>
      Duplicate of “{original.title}” —{' '}
      <Link to={`/reports/${original.id}`}>view original</Link>
    </p>
  )
}

export default function ReportDetailScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { report, photos, loading } = useReport(id)
  // null outside AuthProvider (screen tests): treated as a reporter.
  const userId = useAuth()?.user?.id ?? null
  const role = useRole()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // The evidence camera for one more "before" photo.
  const [cameraOpen, setCameraOpen] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  if (loading) return null
  if (!report) return <ReportNotFound />

  // Photos saved before `kind` existed count as "before". Photos still
  // downloading from the server (no blob yet) cannot be compared.
  const beforePhoto = photos.find((photo) => photo.kind !== 'after' && photo.blob) ?? null
  const afterPhoto = photos.findLast((photo) => photo.kind === 'after' && photo.blob) ?? null

  // What this user may do here. The server checks the same rules (RLS).
  const editable = canEditReport(report, userId)
  const isEstates = canChangeStatus(role)
  const editPath = `/reports/${report.id}/edit`

  async function handleDelete() {
    await deleteReport(report.id)
    // replace: the Back button must not return to a report that is gone.
    navigate('/reports', { replace: true })
  }

  // The photo arrives with its own location and direction and is saved at once.
  async function handleCameraPhoto(photo) {
    setSaveFailed(false)
    try {
      await addPhoto(report.id, { ...photo, kind: 'before' })
    } catch {
      // Most likely the device is out of storage.
      setSaveFailed(true)
    }
    setCameraOpen(false)
  }

  return (
    <article className={styles.screen}>
      <Link to="/reports" className={styles.back}>
        <ArrowLeft aria-hidden="true" size={20} />
        All reports
      </Link>

      {beforePhoto && afterPhoto && (
        <BeforeAfterSlider before={beforePhoto.blob} after={afterPhoto.blob} />
      )}

      {photos.length > 0 ? (
        <ul className={styles.photos}>
          {photos.map((photo, index) => (
            <li key={photo.id} className={styles.photo}>
              {photo.blob ? (
                <BlobImage
                  blob={photo.blob}
                  alt={`${photo.kind === 'after' ? 'After' : 'Before'} photo, ${index + 1} of ${photos.length}`}
                  className={styles.image}
                />
              ) : (
                // A photo from the server whose file has not arrived yet.
                <p className={styles.photoPending}>Photo downloading…</p>
              )}
              <p className={styles.caption}>{describePhoto(photo)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.noPhotos}>No photos attached.</p>
      )}

      {/* More "before" photos: the reporter, while the report is new. Without
          a live camera the edit form has the file picker. */}
      {editable &&
        (isCameraSupported() ? (
          <button type="button" className={controls.button} onClick={() => setCameraOpen(true)}>
            <Camera aria-hidden="true" size={18} />
            Take photo
          </button>
        ) : (
          <Link to={editPath} className={controls.button}>
            <Upload aria-hidden="true" size={18} />
            Upload photo
          </Link>
        ))}

      {cameraOpen && (
        <EvidenceCamera
          onPhoto={handleCameraPhoto}
          onUseFilePicker={() => navigate(editPath)}
          onClose={() => setCameraOpen(false)}
        />
      )}

      {saveFailed && (
        <p className={controls.error} role="alert">
          That could not be saved. The device may be out of storage.
        </p>
      )}

      <header className={styles.header}>
        <h1 className={styles.heading}>{report.title}</h1>
        <div className={styles.badges}>
          <CategoryChip category={report.category} />
          <StatusBadge status={report.status} />
          <SyncBadge syncStatus={report.syncStatus} syncError={report.syncError} />
        </div>
        {report.syncError && (
          <p className={styles.syncError} role="status">
            {report.syncError} This device now shows the server&apos;s version.
          </p>
        )}
        {report.duplicateOf && <DuplicateLink originalUuid={report.duplicateOf} />}
      </header>

      {report.description && <p className={styles.description}>{report.description}</p>}

      <section className={styles.section}>
        <h2 className={styles.subheading}>Status</h2>
        <StatusStepper status={report.status} readOnly />
        {report.assignedTo && (
          <p className={styles.handledBy}>
            Handled by <HandledBy assignedTo={report.assignedTo} />
          </p>
        )}
        <StatusTimeline reportUuid={report.uuid} />
      </section>

      {isEstates && <EstatesActions report={report} photos={photos} userId={userId} />}

      <section className={styles.section}>
        <h2 className={styles.subheading}>Details</h2>
        <dl className={styles.details}>
          <dt>Reported</dt>
          <dd>{formatDateTime(report.createdAt)}</dd>
          <dt>Last updated</dt>
          <dd>{formatDateTime(report.updatedAt)}</dd>
          {report.resolvedAt && (
            <>
              <dt>Resolved</dt>
              <dd>{formatDateTime(report.resolvedAt)}</dd>
            </>
          )}
          <dt>Location</dt>
          <dd>{formatLocation(report)}</dd>
          <dt>Camera heading</dt>
          <dd>
            {report.heading !== null ? formatHeading(report.heading) : NOT_RECORDED}
            {/* === false: reports saved before this was recorded say nothing. */}
            {report.heading !== null &&
              report.headingAbsolute === false &&
              ' (not north-referenced)'}
          </dd>
          <dt>Camera tilt</dt>
          <dd>{report.tilt !== null ? formatTilt(report.tilt) : NOT_RECORDED}</dd>
        </dl>
      </section>

      {editable && (
        <div className={styles.actions}>
          <Link to={editPath} className={controls.button}>
            <Pencil aria-hidden="true" size={18} />
            Edit
          </Link>
          <button
            type="button"
            className={controls.danger}
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 aria-hidden="true" size={18} />
            Delete
          </button>
        </div>
      )}
      {!editable && isMine(report, userId) && (
        <p className={styles.lock}>
          <Lock aria-hidden="true" size={16} />
          Locked — Estates is handling this report
        </p>
      )}
      {!editable && !isMine(report, userId) && !isEstates && (
        <p className={styles.hint}>Reported by someone else. Only they can edit it while it is new.</p>
      )}

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this report?"
        message="The report and its photos will be deleted for everyone once the device is online. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </article>
  )
}
