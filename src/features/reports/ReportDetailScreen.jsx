import { ArrowLeft, Camera, Pencil, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { addPhoto, deleteReport, resolveReport, setStatus } from '../../db/reportsRepository.js'
import { useAuth } from '../../hooks/useAuth.js'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { useReport } from '../../hooks/useReport.js'
import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import { formatLocation } from '../../lib/location.js'
import { canAddPhoto, canChangeStatus, canEditReport, isMine } from '../../lib/permissions.js'
import controls from '../../styles/controls.module.css'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import BeforeAfterSlider from './BeforeAfterSlider.jsx'
import CategoryChip from './CategoryChip.jsx'
import styles from './ReportDetailScreen.module.css'
import ReportNotFound from './ReportNotFound.jsx'
import ResolveDialog from './ResolveDialog.jsx'
import SendReport from './SendReport.jsx'
import StatusBadge from './StatusBadge.jsx'
import StatusStepper from './StatusStepper.jsx'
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

export default function ReportDetailScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { report, photos, loading } = useReport(id)
  // null outside AuthProvider (screen tests): treated as a reporter.
  const auth = useAuth()
  const userId = auth?.user?.id ?? null
  const role = auth?.profile?.role ?? null
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // Why the evidence camera is open: 'add' (one more photo), 'resolve'
  // (the "after" photo of "Mark resolved"), or null when it is closed.
  const [cameraFor, setCameraFor] = useState(null)
  const [resolving, setResolving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  if (loading) return null
  if (!report) return <ReportNotFound />

  // Photos saved before `kind` existed count as "before". Photos still
  // downloading from the server (no blob yet) cannot be compared.
  const beforePhoto = photos.find((photo) => photo.kind !== 'after' && photo.blob) ?? null
  const afterPhoto = photos.findLast((photo) => photo.kind === 'after' && photo.blob) ?? null

  // What this user may do here (the server checks the same rules).
  const editable = canEditReport(report, userId)
  const statusEditable = canChangeStatus(role)
  const photoAllowed = canAddPhoto(report, userId, role)

  // "Resolved" first asks for the "after" photo; the other steps save at once.
  function handleStatusChange(status) {
    setSaveFailed(false)
    if (status === 'resolved') {
      setResolving(true)
    } else {
      setStatus(report.id, status)
    }
  }

  // Ends "Mark resolved", with the "after" photo or without one (null).
  // Throws if saving fails, so the dialog can say so.
  async function handleResolve(photo = null) {
    setSaveFailed(false)
    await resolveReport(report.id, photo)
    setResolving(false)
  }

  async function handleDelete() {
    await deleteReport(report.id)
    // replace: the Back button must not return to a report that is gone.
    navigate('/reports', { replace: true })
  }

  // The photo arrives with its own location and direction and is saved at once.
  async function handleCameraPhoto(photo) {
    setSaveFailed(false)
    try {
      if (cameraFor === 'resolve') {
        await resolveReport(report.id, photo)
      } else {
        // A photo added to a resolved report shows the result, so it is an "after".
        await addPhoto(report.id, {
          ...photo,
          kind: report.status === 'resolved' ? 'after' : 'before',
        })
      }
    } catch {
      // Most likely the device is out of storage.
      setSaveFailed(true)
    }
    setCameraFor(null)
  }

  // "Upload a photo instead" inside the camera.
  function handleUseFilePicker() {
    if (cameraFor === 'resolve') {
      // Back to the sheet, which has the upload button.
      setCameraFor(null)
      setResolving(true)
    } else {
      navigate(editPath)
    }
  }

  const editPath = `/reports/${report.id}/edit`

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

      {/* Without a live camera the edit form has the file picker. An "after"
          photo needs the camera (or the resolve sheet's upload). */}
      {photoAllowed &&
        (isCameraSupported() ? (
          <button type="button" className={controls.button} onClick={() => setCameraFor('add')}>
            <Camera aria-hidden="true" size={18} />
            Take photo
          </button>
        ) : (
          editable && (
            <Link to={editPath} className={controls.button}>
              <Upload aria-hidden="true" size={18} />
              Upload photo
            </Link>
          )
        ))}

      {cameraFor && (
        <EvidenceCamera
          onPhoto={handleCameraPhoto}
          onUseFilePicker={handleUseFilePicker}
          onClose={() => setCameraFor(null)}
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
      </header>

      {report.description && <p className={styles.description}>{report.description}</p>}

      <section className={styles.section}>
        <h2 className={styles.subheading}>Status</h2>
        <StatusStepper
          status={report.status}
          onChange={handleStatusChange}
          readOnly={!statusEditable}
        />
        {!statusEditable && (
          <p className={styles.hint}>
            Only the Estates team changes the status. Their updates appear here.
          </p>
        )}
      </section>

      <ResolveDialog
        open={resolving}
        onTakePhoto={() => {
          setResolving(false)
          setCameraFor('resolve')
        }}
        onPhoto={handleResolve}
        onSkip={() =>
          handleResolve().catch(() => {
            setResolving(false)
            setSaveFailed(true)
          })
        }
        onCancel={() => setResolving(false)}
      />

      <SendReport report={report} photos={photos} />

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

      {editable ? (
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
      ) : (
        <p className={styles.hint}>
          {isMine(report, userId)
            ? 'Work on this report has started, so it can no longer be edited or deleted.'
            : 'Reported by someone else. Only they can edit it while it is new.'}
        </p>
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
