import { useEffect, useRef } from 'react'
import controls from '../../styles/controls.module.css'
import styles from './PermissionGuide.module.css'

// Browser tab: the address bar with the site-settings icon ringed.
function AddressBarPicture() {
  return (
    <svg className={styles.picture} viewBox="0 0 280 64" aria-hidden="true">
      <rect x="4" y="12" width="272" height="40" rx="20" className={styles.panel} />
      {/* the "two sliders" site-settings icon */}
      <path d="M26 27h14M26 37h14" className={styles.line} />
      <circle cx="30" cy="27" r="3" className={styles.knob} />
      <circle cx="36" cy="37" r="3" className={styles.knob} />
      <circle cx="33" cy="32" r="17" className={styles.ring} />
      {/* The address the user really sees in their own address bar. */}
      <text x="62" y="37" className={styles.muted}>
        {window.location.host}
      </text>
    </svg>
  )
}

// Installed app: Chrome's "Site settings" list for this permission,
// with this site ringed in the Blocked section.
function ChromeSettingsPicture({ permissionLabel }) {
  return (
    <svg className={styles.picture} viewBox="0 0 280 124" aria-hidden="true">
      <rect x="4" y="4" width="272" height="116" rx="12" className={styles.panel} />
      {/* Chrome's ⋮ menu button */}
      <circle cx="256" cy="20" r="2" className={styles.dot} />
      <circle cx="256" cy="27" r="2" className={styles.dot} />
      <circle cx="256" cy="34" r="2" className={styles.dot} />
      <text x="20" y="31" className={styles.strong}>
        Site settings › {permissionLabel}
      </text>
      <path d="M4 46h272" className={styles.divider} />
      <text x="20" y="68" className={styles.muted}>
        Blocked
      </text>
      <rect x="14" y="78" width="252" height="30" rx="8" className={styles.ring} />
      <text x="24" y="98" className={styles.label}>
        {window.location.host}
      </text>
    </svg>
  )
}

// A bottom sheet with the steps for un-blocking a permission.
// A page cannot open the browser settings or bring the prompt back, so all
// it can do is show the way. `guide` comes from lib/permissionProblems.js and
// already has the right steps for a browser tab or the installed app.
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
      <p>{guide.intro}</p>

      {guide.standalone ? (
        <ChromeSettingsPicture permissionLabel={guide.permissionLabel} />
      ) : (
        <AddressBarPicture />
      )}

      <ol className={styles.steps}>
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <p>This screen continues by itself once {guide.permissionLabel} is allowed.</p>
      <p className={styles.hint}>{guide.stillBlocked}</p>

      <button type="button" className={controls.button} onClick={onClose}>
        Close
      </button>
    </dialog>
  )
}
