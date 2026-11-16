import { X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createReport } from '../../db/reportsRepository.js'
import { isCameraSupported, useCamera } from '../../hooks/useCamera.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useOrientation } from '../../hooks/useOrientation.js'
import { preparePhoto } from '../../lib/compressImage.js'
import ReportForm from '../reports/ReportForm.jsx'
import CameraHud from './CameraHud.jsx'
import CameraIntro from './CameraIntro.jsx'
import CameraView from './CameraView.jsx'
import CaptureSummary from './CaptureSummary.jsx'
import PhotoReview from './PhotoReview.jsx'
import styles from './CaptureScreen.module.css'

const TITLES = {
  intro: 'New report',
  camera: 'Take a photo',
  review: 'Check the photo',
  form: 'New report',
}

// Full-screen route without the bottom navigation.
// Steps: intro (explain the permissions) → camera (viewfinder + HUD)
// → review (retake / use photo) → form. Without a camera the screen
// starts at the form, where the file input is the fallback.
export default function CaptureScreen() {
  const navigate = useNavigate()
  const camera = useCamera()
  const geolocation = useGeolocation({ watch: true })
  const orientation = useOrientation()

  const [step, setStep] = useState(() => (isCameraSupported() ? 'intro' : 'form'))
  // What the shutter recorded: { blob, capturedAt, lat, lng, accuracy, heading, tilt }.
  const [shot, setShot] = useState(null)
  // The shot compressed for storage: { blob, thumb, heading, tilt, createdAt }.
  const [photo, setPhoto] = useState(null)
  const [reviewStatus, setReviewStatus] = useState('idle') // idle | processing | error

  // Called from a button click: the click is the user gesture that the
  // permission prompts (and the iOS sensor prompt) require.
  function openCamera() {
    setShot(null)
    setReviewStatus('idle')
    setStep('camera')
    camera.start()
    geolocation.request()
    orientation.request()
  }

  function stopSensors() {
    camera.stop()
    geolocation.stop()
    orientation.stop()
  }

  async function handleShutter() {
    let blob
    try {
      blob = await camera.capture()
    } catch {
      return // the first video frame has not arrived yet; the user can tap again
    }

    // Freeze the readings at the moment of the photo.
    setShot({
      blob,
      capturedAt: Date.now(),
      lat: geolocation.coords?.lat ?? null,
      lng: geolocation.coords?.lng ?? null,
      accuracy: geolocation.accuracy,
      heading: orientation.heading,
      tilt: orientation.tilt,
    })
    stopSensors()
    setStep('review')
  }

  async function handleUsePhoto() {
    setReviewStatus('processing')
    try {
      const { blob, thumb } = await preparePhoto(shot.blob)
      setPhoto({ blob, thumb, heading: shot.heading, tilt: shot.tilt, createdAt: shot.capturedAt })
      setStep('form')
    } catch {
      setReviewStatus('error')
    }
  }

  function handleUseFilePicker() {
    stopSensors()
    setStep('form')
  }

  // Location: the one frozen with the photo, or (no camera photo, or no fix
  // at that moment) the one from the "Add my location" button.
  const hasShotLocation = shot !== null && shot.lat !== null
  const metadata = {
    lat: hasShotLocation ? shot.lat : (geolocation.coords?.lat ?? null),
    lng: hasShotLocation ? shot.lng : (geolocation.coords?.lng ?? null),
    accuracy: hasShotLocation ? shot.accuracy : geolocation.accuracy,
    heading: shot?.heading ?? null,
    tilt: shot?.tilt ?? null,
  }

  async function handleSubmit({ fields, newPhotos }) {
    const id = await createReport({ ...fields, ...metadata }, newPhotos)
    // replace: Back from the new report should not reopen the filled-in form.
    navigate(`/reports/${id}`, { replace: true })
  }

  const summary = (
    <CaptureSummary
      capturedAt={shot?.capturedAt ?? null}
      {...metadata}
      locationStatus={geolocation.status}
      onRequestLocation={step === 'form' ? geolocation.request : undefined}
    />
  )

  return (
    <main className={step === 'camera' ? styles.cameraScreen : styles.screen}>
      <header className={styles.header}>
        <Link to="/" className={styles.close} aria-label="Close">
          <X aria-hidden="true" size={24} />
        </Link>
        <h1 className={styles.title}>{TITLES[step]}</h1>
      </header>

      {step === 'intro' && (
        <CameraIntro onOpenCamera={openCamera} onUseFilePicker={handleUseFilePicker} />
      )}

      {step === 'camera' && (
        <CameraView
          videoRef={camera.videoRef}
          status={camera.status}
          onShutter={handleShutter}
          onRetry={openCamera}
          onUseFilePicker={handleUseFilePicker}
        >
          <CameraHud
            heading={orientation.heading}
            tilt={orientation.tilt}
            isAbsolute={orientation.isAbsolute}
            orientationStatus={orientation.status}
            needsCalibration={orientation.needsCalibration}
            accuracy={geolocation.accuracy}
            locationStatus={geolocation.status}
          />
        </CameraView>
      )}

      {step === 'review' && (
        <PhotoReview
          blob={shot.blob}
          status={reviewStatus}
          onRetake={openCamera}
          onUsePhoto={handleUsePhoto}
        >
          {summary}
        </PhotoReview>
      )}

      {step === 'form' && (
        <>
          {!isCameraSupported() && (
            <p className={styles.notice}>
              The live camera is not available in this browser. Add a photo with the button below.
            </p>
          )}
          {summary}
          <ReportForm
            initialPhotos={photo ? [photo] : []}
            submitLabel="Save report"
            cancelTo="/"
            onSubmit={handleSubmit}
          />
        </>
      )}
    </main>
  )
}
