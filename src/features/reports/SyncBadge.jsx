import { AlertTriangle, Check, Clock, Smartphone } from 'lucide-react'
import { useState } from 'react'
import styles from './SyncBadge.module.css'

const SYNC_STATES = {
  pending: { label: 'Waiting to sync', Icon: Clock },
  sent: { label: 'Sent', Icon: Check },
  // The server refused the last change (the report shows why).
  rejected: { label: 'Not accepted', Icon: AlertTriangle },
  // Reports saved before the queue existed.
  local: { label: 'On device', Icon: Smartphone },
}

// Shows where a report is in the sync: waiting, confirmed by the server, or
// refused. The icon and the text carry the meaning; colour is only a second cue.
export default function SyncBadge({ syncStatus, syncError = null }) {
  const state = syncError ? 'rejected' : syncStatus

  // The state this badge was first drawn with. If the current one differs,
  // it changed while the badge was on screen, so the change is animated.
  const [firstState] = useState(state)
  const hasChanged = state !== firstState

  const { label, Icon } = SYNC_STATES[state] ?? SYNC_STATES.local

  return (
    // key={state}: each new state remounts the pill, so the change animation
    // plays again for every step (pending → sent → pending …).
    <span
      key={state}
      className={`${styles.badge} ${styles[state] ?? styles.local} ${hasChanged ? styles.changed : ''}`}
    >
      <Icon aria-hidden="true" size={14} strokeWidth={2.5} />
      {label}
    </span>
  )
}
