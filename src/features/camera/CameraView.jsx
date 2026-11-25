import { useState } from 'react'
import { HAPTICS, vibrate } from '../../lib/haptics.js'
import CameraProblem from './CameraProblem.jsx'
import styles from './CameraView.module.css'

const PROBLEM_STATUSES = ['denied', 'unavailable', 'error']

// The full-screen viewfinder: video, shutter button and, when the camera
// did not start, the problem panel. `status` and `permission` come from useCamera;
// `children` is the HUD drawn over the live picture.
export default function CameraView({
  videoRef,
  status,
  permission,
  onShutter,
  onRetry,
  onUseFilePicker,
  children,
}) {
  // Each shot replays a short white flash (a new key restarts the animation).
  const [shots, setShots] = useState(0)

  function handleShutter() {
    vibrate(HAPTICS.shutter)
    setShots((count) => count + 1)
    onShutter()
  }

  return (
    <div className={styles.camera}>
      {/* playsInline: iOS would otherwise open the video in its own player.
          muted + autoPlay: browsers only autoplay silent video. */}
      <video ref={videoRef} className={styles.video} autoPlay playsInline muted />

      {status === 'starting' && (
        <p className={styles.starting} role="status">
          Starting camera…
        </p>
      )}

      {status === 'live' && (
        <>
          {children}
          <button
            type="button"
            className={styles.shutter}
            aria-label="Take photo"
            onClick={handleShutter}
          >
            <span className={styles.shutterCore} />
          </button>
        </>
      )}

      {shots > 0 && <span key={shots} className={styles.flash} aria-hidden="true" />}

      {PROBLEM_STATUSES.includes(status) && (
        <CameraProblem
          status={status}
          permission={permission}
          onRetry={onRetry}
          onUseFilePicker={onUseFilePicker}
        />
      )}
    </div>
  )
}
