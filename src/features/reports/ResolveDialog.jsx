import { Camera, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import BottomSheet from '../../components/BottomSheet.jsx'
import { isCameraSupported } from '../../hooks/useCamera.js'
import { usePermissionState } from '../../hooks/usePermissionState.js'
import { preparePhoto } from '../../lib/compressImage.js'
import { getCurrentLocation } from '../../lib/location.js'
import controls from '../../styles/controls.module.css'
import styles from './ResolveDialog.module.css'

// "Mark resolved": asks for an "after" photo before the status changes.
// onTakePhoto()  – open the evidence camera (the screen owns it)
// onPhoto(photo) – an uploaded photo is ready: { blob, thumb, source, lat, ... }
// onSkip()       – resolve without a photo (e.g. the camera is blocked)
// onCancel()     – leave the status as it was
export default function ResolveDialog({ open, onTakePhoto, onPhoto, onSkip, onCancel }) {
  const [uploadStatus, setUploadStatus] = useState('idle') // idle | processing | error
  const locationPermission = usePermissionState('geolocation')
  // True once the sheet was closed while a photo was still being prepared.
  const cancelledRef = useRef(false)

  async function handleFileChange(event) {
    const file = event.target.files[0]
    // Clear the input so the same file can be picked again.
    event.target.value = ''
    if (!file) return

    cancelledRef.current = false
    setUploadStatus('processing')
    try {
      const { blob, thumb } = await preparePhoto(file)
      // As in the report form: the position is added only when location is
      // already allowed, so picking a file never causes a permission prompt.
      const location = locationPermission === 'granted' ? await getCurrentLocation() : null
      // Preparing takes a moment. If the user cancelled meanwhile, stop
      // here: the report must not be resolved behind their back.
      if (cancelledRef.current) return
      await onPhoto({ blob, thumb, source: 'upload', ...location })
      setUploadStatus('idle')
    } catch {
      setUploadStatus('error')
    }
  }

  // Cancel button, Esc, or the sheet closing for any other reason.
  // Also clears an old error, so the sheet opens clean next time.
  function handleCancel() {
    cancelledRef.current = true
    setUploadStatus('idle')
    onCancel()
  }

  const busy = uploadStatus === 'processing'

  return (
    <BottomSheet open={open} title="Mark as resolved" onClose={handleCancel}>
      <p>Add an “after” photo to show the fault has been fixed. It is compared with the first photo.</p>

      {isCameraSupported() && (
        <button type="button" className={controls.primary} onClick={onTakePhoto} disabled={busy}>
          <Camera aria-hidden="true" size={20} />
          Take the after photo
        </button>
      )}

      <input
        id="resolve-photo"
        type="file"
        accept="image/*"
        className={`visually-hidden ${styles.fileInput}`}
        onChange={handleFileChange}
        disabled={busy}
      />
      <label htmlFor="resolve-photo" className={`${controls.button} ${styles.fileLabel}`}>
        <Upload aria-hidden="true" size={20} />
        {busy ? 'Processing photo…' : 'Upload an after photo'}
      </label>

      {uploadStatus === 'error' && (
        <p className={controls.error} role="alert">
          That photo could not be saved. Try another one.
        </p>
      )}

      <button type="button" className={controls.button} onClick={onSkip} disabled={busy}>
        Resolve without a photo
      </button>
      <button type="button" className={styles.cancel} onClick={handleCancel}>
        Cancel
      </button>
    </BottomSheet>
  )
}
