import { useState } from 'react'
import { isValidEmail, toFriendlyAuthError } from '../../lib/authErrors.js'
import controls from '../../styles/controls.module.css'
import styles from './AuthScreen.module.css'
import { signIn } from './authService.js'
import TextField from './TextField.jsx'

export default function SignInForm({ online }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const found = {}
    if (!isValidEmail(email)) found.email = 'Enter your email address.'
    if (!password) found.password = 'Enter your password.'
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length > 0) return

    setBusy(true)
    const { error } = await signIn(email, password)
    setBusy(false)
    // On success AuthProvider gets the new session and the app replaces this screen.
    if (error) setServerError(toFriendlyAuthError(error))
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
        error={errors.email}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
      />

      {serverError && (
        <p role="alert" className={styles.noticeError}>
          {serverError}
        </p>
      )}

      <button type="submit" className={controls.primary} disabled={busy || !online}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
