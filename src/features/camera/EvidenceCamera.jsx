import { X } from 'lucide-react'
import { useState } from 'react'
import { useCamera } from '../../hooks/useCamera.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useOrientation } from '../../hooks/useOrientation.js'
import { preparePhoto } from '../../lib/compressImage.js'
import CameraHud from './CameraHud.jsx'
import CameraIntro from './CameraIntro.jsx'
import CameraView from './CameraView.jsx'
import CaptureSummary from './CaptureSummary.jsx'
import PhotoReview from './PhotoReview.jsx'
import styles from './EvidenceCamera.module.css'

const TITLES = {
  intro: 'Evidence photo',
  camera: 'Take a photo',
  review: 'Check the photo',
}

// The evidence camera, used wherever a photo is added to a report.
// A full-screen layer with three steps: intro (explain the permissions)
// → camera (viewfinder + HUD) → review (retake / use photo).
//
// onPhoto(photo)    – the user accepted a photo:
//                     { blob, thumb, source: 'camera', createdAt,
//                       lat, lng, accuracy, heading, headingAbsolute,
//                       needsCalibration, tilt }
// onUseFilePicker() – the user prefers (or needs) to pick a file instead
// onClose()         – the user closed the camera without a photo
export default function EvidenceCamera({ onPhoto, onUseFilePicker, onClose }) {
  const camera = useCamera()
  const geolocation = useGeolocation({ watch: true })
  const orientation = useOrientation()

  const [step, setStep] = useState('intro')
  // What the shutter recorded: { blob, capturedAt, lat, lng, accuracy, heading, tilt }.
  const [shot, setShot] = useState(null)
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
      // How far the heading can be trusted (used for the cone on the map).
      headingAbsolute: orientation.isAbsolute,
      needsCalibration: orientation.needsCalibration,
      tilt: orientation.tilt,
    })
    camera.stop()
    geolocation.stop()
    orientation.stop()
    setStep('review')
  }

  // Location for the photo: the one frozen at the shutter. If there was no
  // fix yet (or location was blocked and then allowed), a later one is used.
  const hasShotLocation = shot !== null && shot.lat !== null
  const location = hasShotLocation
    ? { lat: shot.lat, lng: shot.lng, accuracy: shot.accuracy }
    : {
        lat: geolocation.coords?.lat ?? null,
        lng: geolocation.coords?.lng ?? null,
        accuracy: geolocation.accuracy,
      }

  async function handleUsePhoto() {
    setReviewStatus('processing')
    try {
      const { blob, thumb } = await preparePhoto(shot.blob)
      onPhoto({
        blob,
        thumb,
        source: 'camera',
        createdAt: shot.capturedAt,
        ...location,
        heading: shot.heading,
        headingAbsolute: shot.headingAbsolute,
        needsCalibration: shot.needsCalibration,
        tilt: shot.tilt,
      })
    } catch {
      setReviewStatus('error')
    }
  }

  return (
    <div
      className={step === 'camera' ? styles.cameraLayer : styles.layer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-camera-title"
    >
      <header className={styles.header}>
        <button type="button" className={styles.close} aria-label="Close camera" onClick={onClose}>
          <X aria-hidden="true" size={24} />
        </button>
        <h2 id="evidence-camera-title" className={styles.title}>
          {TITLES[step]}
        </h2>
      </header>

      {step === 'intro' && (
        <CameraIntro onOpenCamera={openCamera} onUseFilePicker={onUseFilePicker} />
      )}

      {step === 'camera' && (
        <CameraView
          videoRef={camera.videoRef}
          status={camera.status}
          permission={camera.permission}
          onShutter={handleShutter}
          onRetry={openCamera}
          onUseFilePicker={onUseFilePicker}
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
          <CaptureSummary
            capturedAt={shot.capturedAt}
            {...location}
            heading={shot.heading}
            tilt={shot.tilt}
            locationStatus={geolocation.status}
            locationPermission={geolocation.permission}
            onRequestLocation={geolocation.request}
          />
        </PhotoReview>
      )}
    </div>
  )
}
