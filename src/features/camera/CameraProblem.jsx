import { useState } from 'react'
import { isStandalone } from '../../lib/displayMode.js'
import { describeCameraProblem } from '../../lib/permissionProblems.js'
import controls from '../../styles/controls.module.css'
import PermissionGuide from './PermissionGuide.jsx'
import styles from './CameraProblem.module.css'

// Shown instead of the picture when the camera did not start.
// Blocked permission ("Never allow"): the browser would refuse without asking,
// so instead of "Try again" there is "Allow camera", which opens the steps for
// the site settings. The camera then starts by itself once it is allowed.
export default function CameraProblem({ status, permission, onRetry, onUseFilePicker }) {
  const [guideOpen, setGuideOpen] = useState(false)
  const problem = describeCameraProblem(status, permission, { standalone: isStandalone() })

  return (
    <div className={styles.problem} role="alert">
      <h2 className={styles.title}>{problem.title}</h2>
      <p>{problem.text}</p>

      <div className={styles.actions}>
        {problem.canRetry && (
          <button type="button" className={controls.primary} onClick={onRetry}>
            Try again
          </button>
        )}
        {problem.guide && (
          <button type="button" className={controls.primary} onClick={() => setGuideOpen(true)}>
            {problem.guide.buttonLabel}
          </button>
        )}
        <button type="button" className={controls.button} onClick={onUseFilePicker}>
          Upload a photo instead
        </button>
      </div>

      {problem.guide && (
        <PermissionGuide
          open={guideOpen}
          guide={problem.guide}
          onClose={() => setGuideOpen(false)}
        />
      )}
    </div>
  )
}
