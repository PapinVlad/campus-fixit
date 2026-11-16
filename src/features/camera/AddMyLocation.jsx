import controls from '../../styles/controls.module.css'
import LocationProblem from './LocationProblem.jsx'

// How to get a location when there is none yet: a button, a "finding…"
// note, or the reason it failed. The values come from useGeolocation().
export default function AddMyLocation({ status, permission, onRequest }) {
  return (
    <>
      {status === 'idle' && (
        <button type="button" className={controls.button} onClick={onRequest}>
          Add my location
        </button>
      )}

      {status === 'prompt' && <p role="status">Finding location…</p>}

      <LocationProblem status={status} permission={permission} onRetry={onRequest} />
    </>
  )
}
