import { useEffect, useRef } from 'react'
import controls from '../../styles/controls.module.css'
import styles from './PermissionGuide.module.css'

// A drawing of the browser's address bar with the site-settings icon ringed.
function AddressBarPicture() {
  return (
    <svg className={styles.picture} viewBox="0 0 280 64" aria-hidden="true">
      <rect x="4" y="12" width="272" height="40" rx="20" className={styles.bar} />
      {/* the "two sliders" site-settings icon */}
      <path d="M26 27h14M26 37h14" className={styles.icon} />
      <circle cx="30" cy="27" r="3" className={styles.knob} />
      <circle cx="36" cy="37" r="3" className={styles.knob} />
      <circle cx="33" cy="32" r="17" className={styles.ring} />
      {/* The address the user really sees in their own address bar. */}
      <text x="62" y="37" className={styles.address}>
        {window.location.host}
      </text>
    </svg>
  )
}

// A bottom sheet with the steps for un-blocking a permission in the browser.
// A page cannot open the browser settings or bring the prompt back, so all
// it can do is show the way. `guide` comes from lib/permissionProblems.js.
// Uses the native <dialog>, like ConfirmDialog.
export default function PermissionGuide({ open, guide, onClose }) {
  const dialogRef = useRef(null)

  // <dialog> is opened and closed through methods, so sync it with the prop.
  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // onClose also fires when the user presses Esc.
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      onClose={onClose}
      aria-labelledby="permission-guide-title"
    >
      <h2 id="permission-guide-title" className={styles.title}>
        {guide.buttonLabel}
      </h2>
      <p>
        You chose not to allow it, so the browser will not ask again, and this page cannot open
        the settings for you. Three steps:
      </p>

      <AddressBarPicture />

      <ol className={styles.steps}>
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <p>This screen continues by itself once {guide.permissionLabel} is allowed.</p>
      <p className={styles.hint}>{guide.hint}</p>

      <button type="button" className={controls.button} onClick={onClose}>
        Close
      </button>
    </dialog>
  )
}
