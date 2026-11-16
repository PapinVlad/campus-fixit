import { MapPin } from 'lucide-react'
import { useNow } from '../../hooks/useNow.js'
import { formatHeading, formatTilt } from '../../lib/compass.js'
import { formatClock } from '../../lib/formatTime.js'
import styles from './CameraHud.module.css'

const COMPASS_TEXT = {
  idle: 'Compass…',
  granted: 'Compass…',
  denied: 'Compass blocked',
  unavailable: 'No compass',
}

function locationText(accuracy, status) {
  if (accuracy !== null) return `GPS ±${Math.round(accuracy)} m`
  if (status === 'denied') return 'Location off'
  if (status === 'unavailable' || status === 'timeout') return 'No location'
  return 'Locating…'
}

// The compass rose turns so that its N mark points to real north;
// the fixed triangle at the top is where the camera looks.
function CompassDial({ heading }) {
  return (
    <svg className={styles.dial} viewBox="0 0 64 64" aria-hidden="true">
      <g style={{ transform: `rotate(${-heading}deg)` }} className={styles.rose}>
        <circle cx="32" cy="32" r="24" className={styles.ring} />
        <path d="M32 8v7M32 49v7M8 32h7M49 32h7" className={styles.ticks} />
        <text x="32" y="27" textAnchor="middle" className={styles.north}>
          N
        </text>
      </g>
      <path d="M32 1l5 8H27z" className={styles.pointer} />
    </svg>
  )
}

// Live readings drawn over the camera picture.
export default function CameraHud({
  heading,
  tilt,
  isAbsolute,
  orientationStatus,
  needsCalibration,
  accuracy,
  locationStatus,
}) {
  const now = useNow()

  return (
    <div className={styles.hud}>
      <div className={styles.top}>
        <time className={styles.clock}>{formatClock(now)}</time>

        <div className={styles.row}>
          <div className={styles.compass}>
            {heading !== null && <CompassDial heading={heading} />}
            <div>
              <p className={styles.heading}>
                {heading !== null ? formatHeading(heading) : COMPASS_TEXT[orientationStatus]}
              </p>
              {heading !== null && !isAbsolute && (
                <p className={styles.note}>Not referenced to north</p>
              )}
            </div>
          </div>

          <p className={styles.gps}>
            <MapPin aria-hidden="true" size={16} />
            {locationText(accuracy, locationStatus)}
          </p>
        </div>

        {needsCalibration && (
          <p className={styles.note}>Compass needs calibrating: move the phone in a figure-eight.</p>
        )}
      </div>

      {tilt !== null && (
        <div className={styles.tilt}>
          <div className={styles.tiltTrack}>
            {/* +90° (up) is the top of the track, −90° (down) the bottom. */}
            <span className={styles.tiltMarker} style={{ top: `${50 - (tilt / 90) * 50}%` }} />
          </div>
          <p className={styles.tiltText}>{formatTilt(tilt)}</p>
        </div>
      )}
    </div>
  )
}
