import { Check, Clock, Smartphone } from 'lucide-react'
import { useState } from 'react'
import styles from './SyncBadge.module.css'

const SYNC_STATES = {
  pending: { label: 'Waiting to send', Icon: Clock },
  sent: { label: 'Sent', Icon: Check },
  // Reports saved before the queue existed.
  local: { label: 'On device', Icon: Smartphone },
}

// Shows where a report is in the offline queue.
// The icon and the text carry the meaning; colour is only a second cue.
export default function SyncBadge({ syncStatus }) {
  // The status this badge was first drawn with. If the current one differs,
  // it changed while the badge was on screen, so the change is animated.
  const [firstStatus] = useState(syncStatus)
  const hasChanged = syncStatus !== firstStatus

  const { label, Icon } = SYNC_STATES[syncStatus] ?? SYNC_STATES.local

  return (
    <span
      className={`${styles.badge} ${styles[syncStatus] ?? styles.local} ${hasChanged ? styles.changed : ''}`}
    >
      <Icon aria-hidden="true" size={12} />
      {label}
    </span>
  )
}
