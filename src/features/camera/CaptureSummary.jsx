import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatDateTime } from '../../lib/formatTime.js'
import { formatLocation } from '../../lib/location.js'
import AddMyLocation from './AddMyLocation.jsx'
import styles from './CaptureSummary.module.css'

const NOT_RECORDED = 'Not recorded'

// Read-only list of what was recorded with the photo.
// When there is no location and `onRequestLocation` is given, it also shows
// how to get one: a button, a "finding…" note, or the reason it failed.
// showLocation={false} leaves the location out: on the new-report form the
// form's own "Location" row shows it, because there it can also be set on the map.
export default function CaptureSummary({
  capturedAt,
  lat,
  lng,
  accuracy,
  heading,
  tilt,
  showLocation = true,
  locationStatus,
  locationPermission,
  onRequestLocation,
}) {
  const hasLocation = lat !== null && lng !== null
  const canAskForLocation = showLocation && !hasLocation && Boolean(onRequestLocation)

  return (
    <section className={styles.summary} aria-label="Recorded with the photo">
      <dl className={styles.list}>
        {capturedAt !== null && (
          <>
            <dt>Taken</dt>
            <dd>{formatDateTime(capturedAt)}</dd>
          </>
        )}
        {showLocation && (
          <>
            <dt>Location</dt>
            <dd>{formatLocation({ lat, lng, accuracy })}</dd>
          </>
        )}
        <dt>Heading</dt>
        <dd>{heading !== null ? formatHeading(heading) : NOT_RECORDED}</dd>
        <dt>Tilt</dt>
        <dd>{tilt !== null ? formatTilt(tilt) : NOT_RECORDED}</dd>
      </dl>

      {canAskForLocation && (
        <AddMyLocation
          status={locationStatus}
          permission={locationPermission}
          onRequest={onRequestLocation}
        />
      )}
    </section>
  )
}
