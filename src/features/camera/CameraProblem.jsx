import controls from '../../styles/controls.module.css'
import styles from './CameraProblem.module.css'

const PROBLEMS = {
  denied: {
    title: 'Camera access is blocked',
    text: 'Campus FixIt cannot open the camera until you allow it:',
    steps: [
      'Tap the icon to the left of the address bar (a lock or two sliders).',
      'Open Permissions and set Camera to Allow.',
      'Come back here and tap Try again.',
    ],
    hint: 'Installed app: Android Settings → Apps → Campus FixIt → Permissions → Camera.',
  },
  unavailable: {
    title: 'No camera found',
    text: 'This device has no camera that the browser can use.',
  },
  error: {
    title: 'The camera could not start',
    text: 'Another app may be using it. Close that app and try again.',
  },
}

// Shown instead of the picture when the camera did not start.
export default function CameraProblem({ status, onRetry, onUseFilePicker }) {
  const problem = PROBLEMS[status]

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
        <button type="button" className={controls.primary} onClick={onRetry}>
          Try again
        </button>
        <button type="button" className={controls.button} onClick={onUseFilePicker}>
          Choose a photo instead
        </button>
      </div>
    </div>
  )
}
