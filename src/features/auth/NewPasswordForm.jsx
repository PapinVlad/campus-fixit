import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth.js'
import { MIN_PASSWORD_LENGTH, toFriendlyAuthError } from '../../lib/authErrors.js'
import controls from '../../styles/controls.module.css'
import AuthLayout from './AuthLayout.jsx'
import styles from './AuthScreen.module.css'
import { setNewPassword } from './authService.js'
import TextField from './TextField.jsx'

// Shown after the user opens the link from the password-reset e-mail.
export default function NewPasswordForm() {
  const { finishRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const found = {}
    if (password.length < MIN_PASSWORD_LENGTH) {
      found.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    } else if (repeat !== password) {
      found.repeat = 'The two passwords are not the same.'
    }
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length > 0) return

    setBusy(true)
    const { error } = await setNewPassword(password)
    setBusy(false)
    if (error) setServerError(toFriendlyAuthError(error))
    else finishRecovery()
  }

  return (
    <AuthLayout title="Choose a new password">
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          label="New password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <TextField
          label="Repeat the new password"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(event) => setRepeat(event.target.value)}
          error={errors.repeat}
        />

        {serverError && (
          <p role="alert" className={styles.noticeError}>
            {serverError}
          </p>
        )}

        <button type="submit" className={controls.primary} disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </AuthLayout>
  )
}
