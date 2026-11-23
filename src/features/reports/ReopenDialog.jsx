import { useId, useState } from 'react'
import BottomSheet from '../../components/BottomSheet.jsx'
import controls from '../../styles/controls.module.css'
import styles from './ReopenDialog.module.css'

// "Reopen" (Estates): a resolved report goes back to "In progress". The
// reason is required (the server refuses a reopen without one) and is shown
// in the status history.
export default function ReopenDialog({ open, onReopen, onCancel }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const id = useId()

  function close() {
    setNote('')
    setError('')
    onCancel()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!note.trim()) {
      setError('Say why the report is reopened.')
      return
    }
    await onReopen(note)
    setNote('')
    setError('')
  }

  return (
    <BottomSheet open={open} title="Reopen report" onClose={close}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={controls.field}>
          <label htmlFor={id} className={controls.label}>
            Why is it reopened?
          </label>
          <textarea
            id={id}
            className={controls.input}
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          {error && (
            <p id={`${id}-error`} className={controls.error}>
              {error}
            </p>
          )}
        </div>
        <button type="submit" className={controls.primary}>
          Reopen
        </button>
        <button type="button" className={controls.button} onClick={close}>
          Cancel
        </button>
      </form>
    </BottomSheet>
  )
}
