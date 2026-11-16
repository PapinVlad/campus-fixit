import { useState } from 'react'
import { isStandalone } from '../../lib/displayMode.js'
import { describeLocationProblem } from '../../lib/permissionProblems.js'
import controls from '../../styles/controls.module.css'
import PermissionGuide from './PermissionGuide.jsx'
import styles from './LocationProblem.module.css'

// Explains why there is no location and what to do about it.
// Renders nothing when there is no problem.
// Blocked permission: "Allow location" opens the steps for the site settings
// (asking again would be refused without a prompt); the location then
// arrives by itself once it is allowed.
export default function LocationProblem({ status, permission, onRetry }) {
  const [guideOpen, setGuideOpen] = useState(false)
  const problem = describeLocationProblem(status, permission, { standalone: isStandalone() })
  if (!problem) return null

  return (
    <div className={styles.problem} role="alert">
      <p>{problem.text}</p>
      {problem.canRetry && (
        <button type="button" className={controls.button} onClick={onRetry}>
          Try again
        </button>
      )}
      {problem.guide && (
        <>
          <button type="button" className={controls.button} onClick={() => setGuideOpen(true)}>
            {problem.guide.buttonLabel}
          </button>
          <PermissionGuide
            open={guideOpen}
            guide={problem.guide}
            onClose={() => setGuideOpen(false)}
          />
        </>
      )}
    </div>
  )
}
