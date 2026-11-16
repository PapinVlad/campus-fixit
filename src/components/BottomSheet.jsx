import { useId } from 'react'
import { useModalDialog } from '../hooks/useModalDialog.js'
import styles from './BottomSheet.module.css'

// A panel attached to the bottom edge of the screen, for a short task that
// belongs to the screen behind it. Uses the native <dialog>, like ConfirmDialog.
export default function BottomSheet({ open, title, onClose, children }) {
  const dialogRef = useModalDialog(open)
  const titleId = useId()

  return (
    // onClose also fires when the user presses Esc.
    <dialog ref={dialogRef} className={styles.sheet} onClose={onClose} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {children}
    </dialog>
  )
}
