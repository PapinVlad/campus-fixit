import { useEffect, useRef } from 'react'
import controls from '../styles/controls.module.css'
import styles from './ConfirmDialog.module.css'

// A modal question before a destructive action. Uses the native <dialog>:
// showModal() traps focus, dims the page and closes on Esc without extra code.
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null)

  // <dialog> is opened and closed through methods, so sync it with the prop.
  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // onClose also fires when the user presses Esc.
    <dialog ref={dialogRef} className={styles.dialog} onClose={onCancel}>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.message}>{message}</p>
      <div className={styles.actions}>
        <button type="button" className={controls.button} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={controls.dangerFilled} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
