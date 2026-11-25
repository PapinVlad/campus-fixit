import { Camera, MapPin, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import BottomSheet from '../../components/BottomSheet.jsx'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { preparePhoto } from '../../lib/compressImage.js'
import { formatLocation, pickReportLocation } from '../../lib/location.js'
import controls from '../../styles/controls.module.css'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import LocationPicker from '../map/LocationPicker.jsx'
import { CATEGORIES } from './categories.js'
import CategoryIcon from './CategoryIcon.jsx'
import PhotoLocationChoice from './PhotoLocationChoice.jsx'
import styles from './ReportForm.module.css'

const TITLE_MAX_LENGTH = 80

function validate({ title, category }) {
  const errors = {}
  if (!category) errors.category = 'Choose a category.'
  if (!title.trim()) errors.title = 'Enter a short title.'
  return errors
}

// Used for both "new report" and "edit report".
// onSubmit receives { fields, newPhotos, removedPhotoIds, location,
// manualLocation } and does the saving.
//
// The "Location" row shows where the report is and lets the user set a point
// on the map when there is no GPS location:
//   baseLocation        – what the screen already knows: the saved location
//                         (edit) or the "Add my location" fix (new report)
//   locationFromPhotos  – new report: the first photo with a location decides
//   locationActions     – extra controls shown while there is no location
//                         (the "Add my location" button on a new report)
export default function ReportForm({
  initialValues = { title: '', description: '', category: '' },
  existingPhotos = [],
  // Photos taken before the form opened (the evidence camera), already compressed.
  initialPhotos = [],
  baseLocation = null,
  locationFromPhotos = false,
  locationActions = null,
  submitLabel,
  cancelTo,
  onSubmit,
}) {
  const [title, setTitle] = useState(initialValues.title)
  const [description, setDescription] = useState(initialValues.description)
  const [category, setCategory] = useState(initialValues.category)
  // Photos not saved yet, already compressed: { key, blob, thumb, source }.
  // A camera photo also carries location, heading, tilt and createdAt;
  // an uploaded one carries a location only if the user chose one.
  const [newPhotos, setNewPhotos] = useState(() =>
    initialPhotos.map((photo) => ({ key: crypto.randomUUID(), ...photo })),
  )
  // Saved photos the user removed. They are only deleted on Save.
  const [removedPhotoIds, setRemovedPhotoIds] = useState([])
  const [errors, setErrors] = useState({})
  const [photoStatus, setPhotoStatus] = useState('idle') // idle | processing | error | cancelled
  // An uploaded photo that is compressed and waits for the answer to
  // "where does it belong?": { blob, thumb }, or null.
  const [pendingUpload, setPendingUpload] = useState(null)
  // A point the user set on the map: { lat, lng }, or null.
  const [manualLocation, setManualLocation] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle') // idle | saving | error
  // The evidence camera opens on top of the form; the form stays mounted,
  // so what the user has typed is still there afterwards.
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileInputRef = useRef(null)

  // The file input fires "cancel" when the picker is closed without a file.
  // React's onCancel prop is only wired up for <dialog>, so listen directly.
  useEffect(() => {
    const input = fileInputRef.current
    function handleCancel() {
      setPhotoStatus('cancelled')
    }
    input.addEventListener('cancel', handleCancel)
    return () => input.removeEventListener('cancel', handleCancel)
  }, [])

  const keptPhotos = existingPhotos.filter((photo) => !removedPhotoIds.includes(photo.id))

  // An uploaded photo: a file the user chose in the system picker.
  async function handleFileChange(event) {
    const file = event.target.files[0]
    // Clear the input so the same file can be picked again.
    event.target.value = ''
    if (!file) {
      // Older browsers report a closed picker as a change with no file.
      setPhotoStatus('cancelled')
      return
    }

    setPhotoStatus('processing')
    try {
      // The phone's position is not attached silently: the file may have
      // been taken somewhere else. The sheet below asks the user instead.
      setPendingUpload(await preparePhoto(file))
      setPhotoStatus('idle')
    } catch {
      setPhotoStatus('error')
    }
  }

  // The answer from the sheet: { lat, lng, accuracy, locationSource }, or
  // null for "No location" (also when the sheet is closed with Esc).
  // The compass and tilt belong to the live camera, so they stay empty.
  function finishUpload(location) {
    if (!pendingUpload) return
    setNewPhotos((photos) => [
      ...photos,
      { key: crypto.randomUUID(), ...pendingUpload, source: 'upload', ...location },
    ])
    setPendingUpload(null)
  }

  // A photo from the evidence camera: it carries its own location and direction.
  function handleCameraPhoto(photo) {
    setNewPhotos((photos) => [...photos, { key: crypto.randomUUID(), ...photo }])
    setPhotoStatus('idle')
    setCameraOpen(false)
  }

  // "Upload a photo instead" in the camera: close it and open the file picker.
  // This runs inside the click, which browsers require for opening a picker.
  function handleUseFilePicker() {
    setCameraOpen(false)
    fileInputRef.current.click()
  }

  const photoIsLocated =
    locationFromPhotos && newPhotos.some((photo) => photo.lat != null && photo.lng != null)
  const location = pickReportLocation({
    photos: locationFromPhotos ? newPhotos : [],
    manual: manualLocation,
    current: baseLocation,
  })
  const hasLocation = location.lat !== null
  // A GPS location is a measurement and is not replaced by a guess.
  const canSetOnMap = !photoIsLocated && location.locationSource !== 'gps'

  async function handleSubmit(event) {
    event.preventDefault()

    const foundErrors = validate({ title, category })
    setErrors(foundErrors)
    if (Object.keys(foundErrors).length > 0) return

    setSaveStatus('saving')
    try {
      await onSubmit({
        fields: { title: title.trim(), description: description.trim(), category },
        // The repository picks the fields it stores; `key` is only for React.
        newPhotos,
        removedPhotoIds,
        location,
        manualLocation,
      })
      // Still here: the screen did not leave (e.g. it is asking about a
      // possible duplicate), so the button must work again.
      setSaveStatus('idle')
    } catch {
      // Most likely the device is out of storage.
      setSaveStatus('error')
    }
  }

  return (
    // noValidate: our own messages are shown instead of the browser bubbles.
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {/* Categories as big icon tiles (radio buttons): faster to hit than a
          drop-down, and the icon is the same one the map and lists use. */}
      <fieldset
        className={styles.categories}
        aria-invalid={Boolean(errors.category)}
        aria-describedby={errors.category ? 'report-form-category-error' : undefined}
      >
        <legend className={controls.label}>Category</legend>
        <div className={styles.tiles}>
          {CATEGORIES.map((item) => (
            <label key={item.id} className={styles.tile} data-category={item.id}>
              <input
                type="radio"
                name="category"
                value={item.id}
                checked={category === item.id}
                onChange={() => setCategory(item.id)}
                // On each radio too: screen readers announce these on the
                // focused input, not reliably on the fieldset.
                aria-invalid={Boolean(errors.category)}
                aria-describedby={errors.category ? 'report-form-category-error' : undefined}
              />
              <CategoryIcon category={item.id} size="lg" />
              <span className={styles.tileLabel}>{item.label}</span>
            </label>
          ))}
        </div>
        {errors.category && (
          <p id="report-form-category-error" className={controls.error}>
            {errors.category}
          </p>
        )}
      </fieldset>

      <div className={controls.field}>
        <label className={controls.label} htmlFor="report-form-title">
          Title
        </label>
        <input
          id="report-form-title"
          type="text"
          className={controls.input}
          value={title}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'report-form-title-error' : undefined}
        />
        {errors.title && (
          <p id="report-form-title-error" className={controls.error}>
            {errors.title}
          </p>
        )}
      </div>

      <div className={controls.field}>
        <label className={controls.label} htmlFor="report-form-description">
          Description (optional)
        </label>
        <textarea
          id="report-form-description"
          className={controls.input}
          rows={4}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <div className={controls.field}>
        <span className={controls.label}>Photos</span>

        {(keptPhotos.length > 0 || newPhotos.length > 0) && (
          <ul className={styles.photos}>
            {keptPhotos.map((photo, index) => (
              <li key={photo.id} className={styles.photo}>
                <BlobImage blob={photo.thumb} alt={`Saved photo ${index + 1}`} className={styles.image} />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove saved photo ${index + 1}`}
                  onClick={() => setRemovedPhotoIds((ids) => [...ids, photo.id])}
                >
                  <X aria-hidden="true" size={18} />
                </button>
              </li>
            ))}
            {newPhotos.map((photo, index) => (
              <li key={photo.key} className={styles.photo}>
                <BlobImage blob={photo.thumb} alt={`New photo ${index + 1}`} className={styles.image} />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove new photo ${index + 1}`}
                  onClick={() =>
                    setNewPhotos((photos) => photos.filter((item) => item.key !== photo.key))
                  }
                >
                  <X aria-hidden="true" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.photoActions}>
          {isCameraSupported() && (
            <button
              type="button"
              className={controls.button}
              onClick={() => setCameraOpen(true)}
              disabled={photoStatus === 'processing'}
            >
              <Camera aria-hidden="true" size={20} />
              Take photo
            </button>
          )}

          {/* The fallback when the camera is blocked or missing: the system
              file picker (gallery / files; the user may also pick the system
              camera app there). No `capture` attribute, so it does not jump
              straight into a camera.
              This does not get around a denied camera permission: the picker
              belongs to the operating system and hands the page one file the
              user chose. The page never gets camera access or a live picture. */}
          <input
            ref={fileInputRef}
            id="report-form-photo"
            type="file"
            accept="image/*"
            className={`visually-hidden ${styles.fileInput}`}
            onChange={handleFileChange}
            disabled={photoStatus === 'processing'}
          />
          <label htmlFor="report-form-photo" className={`${controls.button} ${styles.fileLabel}`}>
            <Upload aria-hidden="true" size={20} />
            {photoStatus === 'processing' ? 'Processing photo…' : 'Upload a photo from your device'}
          </label>
        </div>

        {photoStatus === 'cancelled' && (
          <p className={styles.note} role="status">
            No photo added. You can still save the report without a photo.
          </p>
        )}

        {photoStatus === 'error' && (
          <p className={controls.error} role="alert">
            That file could not be read as a photo. Try another one.
          </p>
        )}
      </div>

      <div className={controls.field}>
        <span className={controls.label}>Location</span>
        <p className={styles.location}>{formatLocation(location)}</p>
        {!hasLocation && locationActions}
        {canSetOnMap && (
          <button type="button" className={controls.button} onClick={() => setPickerOpen(true)}>
            <MapPin aria-hidden="true" size={20} />
            {hasLocation ? 'Change the point on the map' : 'Set on map'}
          </button>
        )}
      </div>

      {saveStatus === 'error' && (
        <p className={controls.error} role="alert">
          The report could not be saved. The device may be out of storage.
        </p>
      )}

      <div className={styles.actions}>
        <Link to={cancelTo} className={controls.button}>
          Cancel
        </Link>
        <button
          type="submit"
          className={controls.primary}
          disabled={saveStatus === 'saving' || photoStatus === 'processing'}
        >
          {saveStatus === 'saving' ? 'Saving…' : submitLabel}
        </button>
      </div>

      {/* The sheets and the camera sit inside the form, so all their buttons
          are type="button": they never submit it. */}
      <BottomSheet
        open={pendingUpload !== null}
        title="Where was this photo taken?"
        onClose={() => finishUpload(null)}
      >
        {pendingUpload && <PhotoLocationChoice onChoose={finishUpload} />}
      </BottomSheet>

      <LocationPicker
        open={pickerOpen}
        initialPoint={hasLocation ? { lat: location.lat, lng: location.lng } : null}
        onPick={(point) => {
          setManualLocation(point)
          setPickerOpen(false)
        }}
        onClose={() => setPickerOpen(false)}
      />

      {cameraOpen && (
        <EvidenceCamera
          onPhoto={handleCameraPhoto}
          onUseFilePicker={handleUseFilePicker}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </form>
  )
}
