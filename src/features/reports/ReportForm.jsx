import { Camera, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import { isCameraSupported } from '../../hooks/useCamera.js'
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
  // Photos not saved yet, already compressed: { key, blob, thumb }.
  // A camera photo also carries heading, tilt and createdAt.
  const [newPhotos, setNewPhotos] = useState(() =>
    initialPhotos.map((photo) => ({ key: crypto.randomUUID(), ...photo })),
  )
  // Saved photos the user removed. They are only deleted on Save.
  const [removedPhotoIds, setRemovedPhotoIds] = useState([])
  const [errors, setErrors] = useState({})
  const [photoStatus, setPhotoStatus] = useState('idle') // idle | processing | error
  const [saveStatus, setSaveStatus] = useState('idle') // idle | saving | error
  // The evidence camera opens on top of the form; the form stays mounted,
  // so what the user has typed is still there afterwards.
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileInputRef = useRef(null)

  const keptPhotos = existingPhotos.filter((photo) => !removedPhotoIds.includes(photo.id))

  async function handleFileChange(event) {
    const file = event.target.files[0]
    // Clear the input so the same file can be picked again.
    event.target.value = ''
    if (!file) return

    setPhotoStatus('processing')
    try {
      const photo = await preparePhoto(file)
      setNewPhotos((photos) => [...photos, { key: crypto.randomUUID(), ...photo }])
      setPhotoStatus('idle')
    } catch {
      setPhotoStatus('error')
    }
  }

  // A photo from the evidence camera: it carries its own location and direction.
  function handleCameraPhoto(photo) {
    setNewPhotos((photos) => [...photos, { key: crypto.randomUUID(), ...photo }])
    setCameraOpen(false)
  }

  // "Choose a photo instead" in the camera: close it and open the file picker.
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

        {/* The fallback: a file picker. capture="environment" opens the phone's
            own camera app; on desktop it is ignored. A photo picked this way
            has no location or direction. */}
        <input
          ref={fileInputRef}
          id="report-form-photo"
          type="file"
          accept="image/*"
          capture="environment"
          className={`visually-hidden ${styles.fileInput}`}
          onChange={handleFileChange}
          disabled={photoStatus === 'processing'}
        />
        {isCameraSupported() ? (
          <button
            type="button"
            className={`${controls.button} ${styles.fileLabel}`}
            onClick={() => setCameraOpen(true)}
            disabled={photoStatus === 'processing'}
          >
            <Camera aria-hidden="true" size={20} />
            {photoStatus === 'processing' ? 'Processing photo…' : 'Add photo'}
          </button>
        ) : (
          <label htmlFor="report-form-photo" className={`${controls.button} ${styles.fileLabel}`}>
            <Camera aria-hidden="true" size={20} />
            {photoStatus === 'processing' ? 'Processing photo…' : 'Add photo'}
          </label>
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
