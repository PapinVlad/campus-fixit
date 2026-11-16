import { X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createReport, findNearbyOpenReport } from '../../db/reportsRepository.js'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import DuplicateWarning from '../reports/DuplicateWarning.jsx'
import ReportForm from '../reports/ReportForm.jsx'
import AddMyLocation from './AddMyLocation.jsx'
import CaptureSummary from './CaptureSummary.jsx'
import EvidenceCamera from './EvidenceCamera.jsx'
import styles from './CaptureScreen.module.css'

// New report: the evidence camera first, then the form.
// Full-screen route without the bottom navigation. Without a camera the
// screen starts at the form, where the file input is the fallback.
export default function CaptureScreen() {
  const navigate = useNavigate()
  const [step, setStep] = useState(() => (isCameraSupported() ? 'camera' : 'form'))
  // The first camera photo: { blob, thumb, createdAt, lat, lng, accuracy, heading, tilt }.
  const [photo, setPhoto] = useState(null)
  // Only for a report without a located photo ("Add my location" button).
  // Nothing is requested until the user presses that button.
  const geolocation = useGeolocation()
  // A similar report nearby, found on Save: { report, distance, draft }.
  // `draft` is the new report, kept until the user decides.
  const [duplicate, setDuplicate] = useState(null)
  const [saveFailed, setSaveFailed] = useState(false)

  function handlePhoto(takenPhoto) {
    setPhoto(takenPhoto)
    setStep('form')
  }

  async function save({ report, photos }) {
    // Saved without a connection → the report waits in the offline queue.
    const id = await createReport(report, photos)
    // replace: Back from the new report should not reopen the filled-in form.
    navigate(`/reports/${id}`, { replace: true })
  }

  // `location` comes from the form: the first located photo, a point set on
  // the map, or the "Add my location" fix. The direction is the camera's.
  async function handleSubmit({ fields, newPhotos, location }) {
    const cameraPhoto = newPhotos.find((item) => item.source === 'camera')
    const draft = {
      report: {
        ...fields,
        ...location,
        heading: cameraPhoto?.heading ?? null,
        headingAbsolute: cameraPhoto?.headingAbsolute ?? false,
        needsCalibration: cameraPhoto?.needsCalibration ?? false,
        tilt: cameraPhoto?.tilt ?? null,
      },
      photos: newPhotos,
    }

    // Same category, still open, within 25 m: probably the same fault.
    // Ask before saving a second report about it.
    const nearby = await findNearbyOpenReport(draft.report)
    if (nearby) {
      setSaveFailed(false)
      setDuplicate({ ...nearby, draft })
      return
    }

    await save(draft)
  }

  async function handleReportAnyway() {
    try {
      await save(duplicate.draft)
    } catch {
      // Most likely the device is out of storage.
      setSaveFailed(true)
    }
  }

  if (step === 'camera') {
    return (
      <EvidenceCamera
        onPhoto={handlePhoto}
        onUseFilePicker={() => setStep('form')}
        onClose={() => navigate('/')}
      />
    )
  }

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <Link to="/" className={styles.close} aria-label="Close">
          <X aria-hidden="true" size={24} />
        </Link>
        <h1 className={styles.title}>New report</h1>
      </header>

      {!isCameraSupported() && (
        <p className={styles.notice}>
          The live camera is not available in this browser. Add a photo with the button below.
        </p>
      )}

      {/* Only what the camera recorded; the location is a row of the form. */}
      {photo && (
        <CaptureSummary
          capturedAt={photo.createdAt}
          heading={photo.heading}
          tilt={photo.tilt}
          showLocation={false}
        />
      )}

      <ReportForm
        initialPhotos={photo ? [photo] : []}
        locationFromPhotos
        baseLocation={
          geolocation.coords ? { ...geolocation.coords, accuracy: geolocation.accuracy } : null
        }
        locationActions={
          <AddMyLocation
            status={geolocation.status}
            permission={geolocation.permission}
            onRequest={geolocation.request}
          />
        }
        submitLabel="Save report"
        cancelTo="/"
        onSubmit={handleSubmit}
      />

      <DuplicateWarning
        duplicate={duplicate}
        saveFailed={saveFailed}
        onReportAnyway={handleReportAnyway}
        onCancel={() => setDuplicate(null)}
      />
    </main>
  )
}
