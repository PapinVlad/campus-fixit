import { describeCameraProblem } from '../../lib/permissionProblems.js'
import controls from '../../styles/controls.module.css'
import styles from './CameraProblem.module.css'

// Shown instead of the picture when the camera did not start.
// "Try again" is hidden when the permission is blocked: the browser would
// refuse without asking. The camera then starts by itself once it is allowed.
export default function CameraProblem({ status, permission, onRetry, onUseFilePicker }) {
  const problem = describeCameraProblem(status, permission)

  return (
    <div className={styles.problem} role="alert">
      <h2 className={styles.title}>{problem.title}</h2>
      <p>{problem.text}</p>
      {problem.steps && (
        <ol className={styles.steps}>
          {problem.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {problem.hint && <p className={styles.hint}>{problem.hint}</p>}

      <div className={styles.actions}>
        {problem.canRetry && (
          <button type="button" className={controls.primary} onClick={onRetry}>
            Try again
          </button>
        )}
        <button type="button" className={controls.button} onClick={onUseFilePicker}>
          Choose a photo instead
        </button>
      </div>
    </div>
  )
}
