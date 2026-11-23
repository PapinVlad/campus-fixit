import { Check } from 'lucide-react'
import { STATUSES } from './categories.js'
import styles from './StatusStepper.module.css'

// New → In progress → Resolved. Tapping a step sets that status;
// going back is allowed so a mistake can be corrected.
// readOnly: shows the progress only (the user may not change the status).
export default function StatusStepper({ status, onChange, readOnly = false }) {
  const currentIndex = STATUSES.findIndex((item) => item.id === status)

  return (
    <ol className={styles.stepper} aria-label="Report status">
      {STATUSES.map((item, index) => {
        const isCurrent = index === currentIndex
        const isDone = index < currentIndex

        return (
          <li key={item.id} className={styles.step}>
            <button
              type="button"
              className={styles.button}
              aria-current={isCurrent ? 'step' : undefined}
              data-done={isDone}
              disabled={isCurrent || readOnly}
              onClick={() => onChange(item.id)}
            >
              <span className={styles.marker} aria-hidden="true">
                {isDone ? <Check size={16} /> : index + 1}
              </span>
              {item.label}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
