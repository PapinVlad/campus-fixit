import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import controls from '../../styles/controls.module.css'
import LocationProblem from './LocationProblem.jsx'
import styles from './CaptureSummary.module.css'

const NOT_RECORDED = 'Not recorded'

// Read-only list of what was recorded with the photo.
// When there is no location and `onRequestLocation` is given, it also shows
// how to get one: a button, a "finding…" note, or the reason it failed.
export default function CaptureSummary({
  capturedAt,
  lat,
  lng,
  accuracy,
  heading,
  tilt,
  locationStatus,
  locationPermission,
  onRequestLocation,
}) {
  const hasLocation = lat !== null && lng !== null
  const canAskForLocation = !hasLocation && Boolean(onRequestLocation)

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

      {canAskForLocation && locationStatus === 'idle' && (
        <button type="button" className={controls.button} onClick={onRequestLocation}>
          Add my location
        </button>
      )}

      {canAskForLocation && locationStatus === 'prompt' && <p role="status">Finding location…</p>}

      {canAskForLocation && (
        <LocationProblem
          status={locationStatus}
          permission={locationPermission}
          onRetry={onRequestLocation}
        />
      )}
    </section>
  )
}
