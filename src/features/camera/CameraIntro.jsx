import { Camera, Compass, MapPin } from 'lucide-react'
import controls from '../../styles/controls.module.css'
import styles from './CameraIntro.module.css'

// Explains what will be asked for and why, before the browser shows its
// permission prompts. The button click is the user gesture the prompts need.
export default function CameraIntro({ onOpenCamera, onUseFilePicker }) {
  return (
    <div className={styles.intro}>
      <p>To record a fault as evidence, Campus FixIt will ask for:</p>

      <ul className={styles.list}>
        <li className={styles.item}>
          <Camera aria-hidden="true" size={24} className={styles.icon} />
          <div>
            <h2 className={styles.name}>Camera</h2>
            <p className={styles.reason}>to take the photo of the fault.</p>
          </div>
        </li>
        <li className={styles.item}>
          <MapPin aria-hidden="true" size={24} className={styles.icon} />
          <div>
            <h2 className={styles.name}>Location</h2>
            <p className={styles.reason}>so the repair team knows where it is.</p>
          </div>
        </li>
        <li className={styles.item}>
          <Compass aria-hidden="true" size={24} className={styles.icon} />
          <div>
            <h2 className={styles.name}>Compass and tilt</h2>
            <p className={styles.reason}>to record which way the camera was pointing.</p>
          </div>
        </li>
      </ul>

      <p className={styles.privacy}>
        Everything stays on this phone until you choose to send a report.
      </p>

      <div className={styles.actions}>
        <button type="button" className={controls.primary} onClick={onOpenCamera}>
          <Camera aria-hidden="true" size={20} />
          Open camera
        </button>
        <button type="button" className={controls.button} onClick={onUseFilePicker}>
          Choose a photo instead
        </button>
      </div>
    </div>
  )
}
