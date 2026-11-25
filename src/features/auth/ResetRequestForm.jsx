import { useState } from 'react'
import { isValidEmail, toFriendlyAuthError } from '../../lib/authErrors.js'
import controls from '../../styles/controls.module.css'
import styles from './AuthScreen.module.css'
import { sendPasswordReset } from './authService.js'
import TextField from './TextField.jsx'

// "Forgot password": sends the reset link.
export default function ResetRequestForm({ online }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setServerError('')
    if (!isValidEmail(email)) {
      setError('Enter your email address.')
      return
    }
    setError('')

    setBusy(true)
    const result = await sendPasswordReset(email)
    setBusy(false)
    if (result.error) setServerError(toFriendlyAuthError(result.error))
    else setSentTo(email.trim())
  }

  if (sentTo) {
    // Supabase does not say whether the account exists, and neither do we.
    return (
      <p role="status" className={styles.notice}>
        If there is an account for <strong>{sentTo}</strong>, a link to choose a new password is
        on its way. Open it on this device.
      </p>
    )
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <TextField
        label="UWS email"
        type="email"
        spellCheck={false}
        autoComplete="email"
        inputMode="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={error}
      />

      {serverError && (
        <p role="alert" className={styles.noticeError}>
          {serverError}
        </p>
      )}

      <button type="submit" className={controls.primary} disabled={busy || !online}>
        {busy ? 'Sending…' : 'Send reset link'}
      </button>
    </form>
  )
}
