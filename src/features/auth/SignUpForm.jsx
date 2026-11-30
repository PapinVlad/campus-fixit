import { useState } from 'react'
import {
  isUwsEmail,
  isValidEmail,
  MIN_PASSWORD_LENGTH,
  NOT_UWS_MESSAGE,
  toFriendlyAuthError,
} from '../../lib/authErrors.js'
import controls from '../../styles/controls.module.css'
import styles from './AuthScreen.module.css'
import { signUp } from './authService.js'
import TextField from './TextField.jsx'

function validate({ fullName, email, password }) {
  const errors = {}
  if (!fullName.trim()) errors.fullName = 'Enter your name.'
  if (!isValidEmail(email)) errors.email = 'Enter your email address.'
  else if (!isUwsEmail(email)) errors.email = NOT_UWS_MESSAGE
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  return errors
}

export default function SignUpForm({ online }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  // The address the confirmation link went to, once the account is made.
  const [sentTo, setSentTo] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    const found = validate({ fullName, email, password })
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length > 0) return

    setBusy(true)
    const { error, needsConfirmation } = await signUp({ fullName, email, password })
    setBusy(false)
    if (error) setServerError(toFriendlyAuthError(error))
    else if (needsConfirmation) setSentTo(email.trim())
    // Without e-mail confirmation the user is signed in straight away and
    // AuthProvider replaces this screen.
  }

  // "Back to sign in" under the form takes the user on from here.
  // Supabase can answer a sign-up for an address that already has an account
  // exactly like a new one (so nobody can test which addresses are
  // registered). The message therefore covers both cases.
  if (sentTo) {
    return (
      <p role="status" className={styles.notice}>
        Check your inbox at <strong>{sentTo}</strong>. If this address is new, open the link we sent
        to confirm your account, then sign in. If you already have an account, no new link comes:
        go back and sign in, or use &ldquo;Forgot your password?&rdquo;.
      </p>
    )
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <TextField
        label="Full name"
        autoComplete="name"
        value={fullName}
        onChange={(event) => setFullName(event.target.value)}
        error={errors.fullName}
      />
      <TextField
        label="UWS email"
        hint="@studentmail.uws.ac.uk or @uws.ac.uk"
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
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        type="password"
        autoComplete="new-password"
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
        {busy ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  )
}
