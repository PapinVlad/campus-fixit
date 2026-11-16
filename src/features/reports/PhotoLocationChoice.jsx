import { LocateFixed, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getCurrentLocation } from '../../lib/location.js'
import controls from '../../styles/controls.module.css'
import LocationPicker from '../map/LocationPicker.jsx'
import styles from './PhotoLocationChoice.module.css'

// Asked after a photo was uploaded from the device. The file may have been
// taken anywhere, so the app does not attach the phone's position by itself:
// the user says where the photo belongs.
// onChoose(location) – { lat, lng, accuracy, locationSource } or null
// Render it only while the question is open (it is shown inside a sheet).
export default function PhotoLocationChoice({ onChoose }) {
  const [status, setStatus] = useState('idle') // idle | finding | failed
  const [pickerOpen, setPickerOpen] = useState(false)

  // Finding the position takes a moment. If the question went away in the
  // meantime (sheet closed), the late answer must be dropped.
  const activeRef = useRef(true)
  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  // Runs inside the click, so the browser may show its permission prompt.
  async function handleUseCurrent() {
    setStatus('finding')
    const location = await getCurrentLocation()
    if (!activeRef.current) return

    if (location) {
      onChoose({ ...location, locationSource: 'gps' })
    } else {
      setStatus('failed')
    }
  }

  function handlePick(point) {
    setPickerOpen(false)
    // A point set by hand has no measured accuracy.
    onChoose({ lat: point.lat, lng: point.lng, accuracy: null, locationSource: 'manual' })
  }

  const finding = status === 'finding'

  return (
    <div className={styles.choice}>
      <p className={styles.note}>
        An uploaded photo does not say where it was taken. Where does it belong?
      </p>

      <button type="button" className={controls.button} onClick={handleUseCurrent} disabled={finding}>
        <LocateFixed aria-hidden="true" size={20} />
        {finding ? 'Finding your location…' : 'Use my current location'}
      </button>

      {status === 'failed' && (
        <p className={controls.error} role="alert">
          Your location could not be found (it may be blocked or switched off). Set it on the map,
          or continue without a location.
        </p>
      )}

      <button
        type="button"
        className={controls.button}
        onClick={() => setPickerOpen(true)}
        disabled={finding}
      >
        <MapPin aria-hidden="true" size={20} />
        Set on map
      </button>

      <button type="button" className={controls.button} onClick={() => onChoose(null)}>
        No location
      </button>

      <LocationPicker open={pickerOpen} onPick={handlePick} onClose={() => setPickerOpen(false)} />
    </div>
  )
}
