import { useState } from 'react'
import styles from './Badge.module.css'
import { getStatusLabel } from './categories.js'
import { STATUS_ICONS } from './CategoryIcon.jsx'

// The label always carries the meaning; the icon shape and the colour are
// second and third cues.
export default function StatusBadge({ status }) {
  // Animate only a change made while the pill is on screen (e.g. "Take on"),
  // never on first render. key={status} restarts the animation per change.
  const [firstStatus] = useState(status)
  const changed = status !== firstStatus
  const Icon = STATUS_ICONS[status]

  return (
    <span
      key={status}
      className={`${styles.badge} ${styles.status} ${styles[status] ?? ''} ${changed ? styles.changed : ''}`}
    >
      {Icon && <Icon aria-hidden="true" size={14} strokeWidth={2.5} />}
      {getStatusLabel(status)}
    </span>
  )
}
