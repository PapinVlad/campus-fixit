import { ArrowLeft, Camera, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { addPhoto, deleteReport, setStatus } from '../../db/reportsRepository.js'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { useReport } from '../../hooks/useReport.js'
import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import controls from '../../styles/controls.module.css'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import CategoryChip from './CategoryChip.jsx'
import styles from './ReportDetailScreen.module.css'
import ReportNotFound from './ReportNotFound.jsx'
import StatusBadge from './StatusBadge.jsx'
import StatusStepper from './StatusStepper.jsx'

const NOT_RECORDED = 'Not recorded'

// "NE 47° · 12° down · ±8 m" for a camera photo.
// `!= null` also covers photos saved before these fields existed (undefined).
function describePhoto(photo) {
  const parts = []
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
  parts.push(photo.accuracy != null ? `±${Math.round(photo.accuracy)} m` : 'no location')
  return parts.join(' · ')
}

export default function ReportDetailScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { report, photos, loading } = useReport(id)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)

  if (loading) return null
  if (!report) return <ReportNotFound />

  async function handleDelete() {
    await deleteReport(report.id)
    // replace: the Back button must not return to a report that is gone.
    navigate('/reports', { replace: true })
  }

  // The photo arrives with its own location and direction and is saved at once.
  async function handleCameraPhoto(photo) {
    await addPhoto(report.id, photo)
    setCameraOpen(false)
  }

  const editPath = `/reports/${report.id}/edit`
  const hasLocation = report.lat !== null && report.lng !== null

  return (
    <article className={styles.screen}>
      <Link to="/reports" className={styles.back}>
        <ArrowLeft aria-hidden="true" size={20} />
        All reports
      </Link>

      {photos.length > 0 ? (
        <ul className={styles.photos}>
          {photos.map((photo, index) => (
            <li key={photo.id} className={styles.photo}>
              <BlobImage
                blob={photo.blob}
                alt={`Photo ${index + 1} of ${photos.length}`}
                className={styles.image}
              />
              <p className={styles.caption}>{describePhoto(photo)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.noPhotos}>No photos attached.</p>
      )}

      {/* Without a live camera the edit form has the file picker. */}
      {isCameraSupported() ? (
        <button type="button" className={controls.button} onClick={() => setCameraOpen(true)}>
          <Camera aria-hidden="true" size={18} />
          Take photo
        </button>
      ) : (
        <Link to={editPath} className={controls.button}>
          <Camera aria-hidden="true" size={18} />
          Add photo
        </Link>
      )}

      {cameraOpen && (
        <EvidenceCamera
          onPhoto={handleCameraPhoto}
          onUseFilePicker={() => navigate(editPath)}
          onClose={() => setCameraOpen(false)}
        />
      )}

      <header className={styles.header}>
        <h1 className={styles.heading}>{report.title}</h1>
        <div className={styles.badges}>
          <CategoryChip category={report.category} />
          <StatusBadge status={report.status} />
        </div>
      </header>

      {report.description && <p className={styles.description}>{report.description}</p>}

      <section className={styles.section}>
        <h2 className={styles.subheading}>Status</h2>
        <StatusStepper status={report.status} onChange={(status) => setStatus(report.id, status)} />
      </section>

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
          <dd>
            {hasLocation ? `${report.lat.toFixed(5)}, ${report.lng.toFixed(5)}` : NOT_RECORDED}
            {hasLocation && report.accuracy !== null && ` (±${Math.round(report.accuracy)} m)`}
          </dd>
          <dt>Camera heading</dt>
          <dd>{report.heading !== null ? formatHeading(report.heading) : NOT_RECORDED}</dd>
          <dt>Camera tilt</dt>
          <dd>{report.tilt !== null ? formatTilt(report.tilt) : NOT_RECORDED}</dd>
        </dl>
      </section>

      <div className={styles.actions}>
        <Link to={editPath} className={controls.button}>
          <Pencil aria-hidden="true" size={18} />
          Edit
        </Link>
        <button type="button" className={controls.danger} onClick={() => setConfirmingDelete(true)}>
          <Trash2 aria-hidden="true" size={18} />
          Delete
        </button>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this report?"
        message="The report and its photos will be removed from this device. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </article>
  )
}
