import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import controls from '../../styles/controls.module.css'
import styles from './CaptureSummary.module.css'

const NOT_RECORDED = 'Not recorded'

const LOCATION_PROBLEMS = {
  denied: 'Location is blocked for this site. Allow it in the site permissions, then try again.',
  unavailable: 'The location could not be found.',
  timeout: 'Finding the location took too long.',
}

// Read-only list of what was recorded with the photo.
// onRequestLocation (optional) adds a button for when there is no location yet.
export default function CaptureSummary({
  capturedAt,
  lat,
  lng,
  accuracy,
  heading,
  tilt,
  locationStatus,
  onRequestLocation,
}) {
  const hasLocation = lat !== null && lng !== null
  const isLocating = locationStatus === 'prompt'

  return (
    <section className={styles.summary} aria-label="Recorded with the photo">
      <dl className={styles.list}>
        {capturedAt !== null && (
          <>
            <dt>Taken</dt>
            <dd>{formatDateTime(capturedAt)}</dd>
          </>
        )}
        <dt>Location</dt>
        <dd>
          {hasLocation
            ? `${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(accuracy)} m)`
            : NOT_RECORDED}
        </dd>
        <dt>Heading</dt>
        <dd>{heading !== null ? formatHeading(heading) : NOT_RECORDED}</dd>
        <dt>Tilt</dt>
        <dd>{tilt !== null ? formatTilt(tilt) : NOT_RECORDED}</dd>
      </dl>

      {!hasLocation && LOCATION_PROBLEMS[locationStatus] && (
        <p className={controls.error} role="alert">
          {LOCATION_PROBLEMS[locationStatus]}
        </p>
      )}

      {!hasLocation && onRequestLocation && (
        <button
          type="button"
          className={controls.button}
          onClick={onRequestLocation}
          disabled={isLocating}
        >
          {isLocating ? 'Finding location…' : 'Add my location'}
        </button>
      )}
    </section>
  )
}
