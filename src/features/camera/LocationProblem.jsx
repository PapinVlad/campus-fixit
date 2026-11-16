import { describeLocationProblem } from '../../lib/permissionProblems.js'
import controls from '../../styles/controls.module.css'
import styles from './LocationProblem.module.css'

// Explains why there is no location and what to do about it.
// Renders nothing when there is no problem.
export default function LocationProblem({ status, permission, onRetry }) {
  const problem = describeLocationProblem(status, permission)
  if (!problem) return null

  return (
    <div className={styles.problem} role="alert">
      <p>{problem.text}</p>
      {problem.steps && (
        <ol className={styles.steps}>
          {problem.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {problem.hint && <p className={styles.hint}>{problem.hint}</p>}
      {problem.canRetry && (
        <button type="button" className={controls.button} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
