import { CircleCheck, WifiOff } from 'lucide-react'
import styles from './OfflineBanner.module.css'

// A bar across the top of every screen. Shown while the device is offline,
// and for a few seconds after the queued reports have been sent.
// role="status" makes screen readers announce the text when it appears.
export default function OfflineBanner({ online, sentCount }) {
  if (!online) {
    return (
      <p className={styles.offline} role="status" data-network-banner>
        <WifiOff aria-hidden="true" size={16} />
        Offline. Reports are saved on this device.
      </p>
    )
  }

  if (sentCount > 0) {
    return (
      <p className={styles.online} role="status" data-network-banner>
        <CircleCheck aria-hidden="true" size={16} />
        Back online. {sentCount === 1 ? '1 report sent.' : `${sentCount} reports sent.`}
      </p>
    )
  }

  return null
}
