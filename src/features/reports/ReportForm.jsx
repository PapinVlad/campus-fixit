import { Camera, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { usePermissionState } from '../../hooks/usePermissionState.js'
import { getCurrentLocation } from '../../lib/location.js'
import EvidenceCamera from '../camera/EvidenceCamera.jsx'
import { preparePhoto } from '../../lib/compressImage.js'
import controls from '../../styles/controls.module.css'
import { CATEGORIES } from './categories.js'
import styles from './ReportForm.module.css'

const TITLE_MAX_LENGTH = 80

function validate({ title, category }) {
  const errors = {}
  if (!category) errors.category = 'Choose a category.'
  if (!title.trim()) errors.title = 'Enter a short title.'
  return errors
}

// Used for both "new report" and "edit report".
// onSubmit receives { fields, newPhotos, removedPhotoIds } and does the saving.
export default function ReportForm({
  initialValues = { title: '', description: '', category: '' },
  existingPhotos = [],
  // Photos taken before the form opened (the evidence camera), already compressed.
  initialPhotos = [],
  submitLabel,
  cancelTo,
  onSubmit,
}) {
  const [title, setTitle] = useState(initialValues.title)
  const [description, setDescription] = useState(initialValues.description)
  const [category, setCategory] = useState(initialValues.category)
  // Photos not saved yet, already compressed: { key, blob, thumb, source }.
  // A camera photo also carries location, heading, tilt and createdAt;
  // an uploaded one carries a location only if location is allowed.
  const [newPhotos, setNewPhotos] = useState(() =>
    initialPhotos.map((photo) => ({ key: crypto.randomUUID(), ...photo })),
  )
  // Saved photos the user removed. They are only deleted on Save.
  const [removedPhotoIds, setRemovedPhotoIds] = useState([])
  const [errors, setErrors] = useState({})
  const [photoStatus, setPhotoStatus] = useState('idle') // idle | processing | error | cancelled
  const locationPermission = usePermissionState('geolocation')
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
      const { blob, thumb } = await preparePhoto(file)
      // Attach the current position, but only when location is already
      // allowed: picking a file must never cause a permission prompt.
      // The compass and tilt belong to the live camera, so they stay null.
      const location = locationPermission === 'granted' ? await getCurrentLocation() : null
      setNewPhotos((photos) => [
        ...photos,
        { key: crypto.randomUUID(), blob, thumb, source: 'upload', ...location },
      ])
      setPhotoStatus('idle')
    } catch {
      setPhotoStatus('error')
    }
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
      })
    } catch {
      // Most likely the device is out of storage.
      setSaveStatus('error')
    }
  }

  return (
    // noValidate: our own messages are shown instead of the browser bubbles.
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={controls.field}>
        <label className={controls.label} htmlFor="report-form-category">
          Category
        </label>
        <select
          id="report-form-category"
          className={controls.input}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-invalid={Boolean(errors.category)}
          aria-describedby={errors.category ? 'report-form-category-error' : undefined}
        >
          <option value="">Choose a category</option>
          {CATEGORIES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        {errors.category && (
          <p id="report-form-category-error" className={controls.error}>
            {errors.category}
          </p>
        )}
      </div>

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

      {/* A fixed full-screen layer; all its buttons are type="button",
          so they never submit the form. */}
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
