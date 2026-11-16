import styles from './Badge.module.css'
import { getStatusLabel } from './categories.js'

// The label always carries the meaning; colour is only a second cue.
export default function StatusBadge({ status }) {
  return <span className={`${styles.badge} ${styles[status]}`}>{getStatusLabel(status)}</span>
}
