import { X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createReport } from '../../db/reportsRepository.js'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import ReportForm from '../reports/ReportForm.jsx'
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
  // Its readings also become the location and direction of the report.
  const [photo, setPhoto] = useState(null)
  // Only for a report without a camera photo ("Add my location" button).
  const geolocation = useGeolocation()

  function handlePhoto(takenPhoto) {
    setPhoto(takenPhoto)
    setStep('form')
  }

  // The user uploads a photo instead of using the camera. If location is
  // already allowed, fetch it now for the report (no prompt appears);
  // otherwise the summary offers the "Add my location" button.
  function handleUseFilePicker() {
    if (geolocation.permission === 'granted') geolocation.request()
    setStep('form')
  }

  const hasPhotoLocation = photo !== null && photo.lat !== null
  const metadata = {
    lat: hasPhotoLocation ? photo.lat : (geolocation.coords?.lat ?? null),
    lng: hasPhotoLocation ? photo.lng : (geolocation.coords?.lng ?? null),
    accuracy: hasPhotoLocation ? photo.accuracy : geolocation.accuracy,
    heading: photo?.heading ?? null,
    tilt: photo?.tilt ?? null,
  }

  async function handleSubmit({ fields, newPhotos }) {
    // Saved without a connection → the report waits in the offline queue.
    const id = await createReport({ ...fields, ...metadata }, newPhotos, {
      online: navigator.onLine,
    })
    // replace: Back from the new report should not reopen the filled-in form.
    navigate(`/reports/${id}`, { replace: true })
  }

  if (step === 'camera') {
    return (
      <EvidenceCamera
        onPhoto={handlePhoto}
        onUseFilePicker={handleUseFilePicker}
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

      <CaptureSummary
        capturedAt={photo?.createdAt ?? null}
        {...metadata}
        locationStatus={geolocation.status}
        locationPermission={geolocation.permission}
        onRequestLocation={geolocation.request}
      />

      <ReportForm
        initialPhotos={photo ? [photo] : []}
        submitLabel="Save report"
        cancelTo="/"
        onSubmit={handleSubmit}
      />
    </main>
  )
}
