import 'leaflet/dist/leaflet.css'
import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import BottomSheet from '../../components/BottomSheet.jsx'
import controls from '../../styles/controls.module.css'
import styles from './LocationPicker.module.css'
import {
  DEFAULT_ZOOM,
  PAISLEY_CAMPUS,
  TILE_ATTRIBUTION,
  TILE_MAX_ZOOM,
  TILE_URL,
} from './mapConfig.js'

// Inside <MapContainer>: reports taps, and measures the map again once the
// sheet is on screen. Leaflet reads the size of its box when it is created,
// which here happens a moment before the dialog opens (size 0).
function PickerEvents({ onTap }) {
  const map = useMap()
  useMapEvents({ click: (event) => onTap({ lat: event.latlng.lat, lng: event.latlng.lng }) })

  useEffect(() => {
    const timerId = setTimeout(() => map.invalidateSize(), 0)
    return () => clearTimeout(timerId)
  }, [map])

  return null
}

// The map and its buttons. Mounted only while the sheet is open, so every
// opening starts from `initialPoint` again.
function PickerMap({ initialPoint, onPick, onClose }) {
  const [point, setPoint] = useState(initialPoint)

  return (
    <>
      <MapContainer
        center={initialPoint ? [initialPoint.lat, initialPoint.lng] : PAISLEY_CAMPUS}
        zoom={DEFAULT_ZOOM}
        className={styles.map}
      >
        <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={TILE_MAX_ZOOM} />
        <PickerEvents onTap={setPoint} />
        {point && (
          <CircleMarker
            center={[point.lat, point.lng]}
            radius={9}
            className={styles.point}
            interactive={false}
          />
        )}
      </MapContainer>

      <p className={styles.hint} role="status">
        {point
          ? `Selected: ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`
          : 'Tap the map where the fault is.'}
      </p>

      <div className={styles.actions}>
        <button type="button" className={controls.button} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={controls.primary}
          disabled={!point}
          onClick={() => onPick(point)}
        >
          Use this point
        </button>
      </div>
    </>
  )
}

// "Set on map": a location chosen by hand, for a report or photo without GPS.
// onPick({ lat, lng }) – the user confirmed a point
// onClose()            – the sheet closed (also fires after a pick)
export default function LocationPicker({ open, initialPoint = null, onPick, onClose }) {
  return (
    <BottomSheet open={open} title="Set the location on the map" onClose={onClose}>
      {open && <PickerMap initialPoint={initialPoint} onPick={onPick} onClose={onClose} />}
    </BottomSheet>
  )
}
