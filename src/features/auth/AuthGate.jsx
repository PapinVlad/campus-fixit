import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth.js'
import { NOT_UWS_MESSAGE } from '../../lib/authErrors.js'
import controls from '../../styles/controls.module.css'
import AuthLayout from './AuthLayout.jsx'
import AuthScreen from './AuthScreen.jsx'
import styles from './AuthScreen.module.css'
import { signOut } from './authService.js'
import NewPasswordForm from './NewPasswordForm.jsx'

// Shows the app only to a signed-in, allowed user; otherwise the right
// screen for the auth status. This only decides what is SHOWN: the data on
// the server is protected by the RLS policies, not by this component.
export default function AuthGate({ online, children }) {
  const { status } = useAuth()

  switch (status) {
    case 'signed_in':
      return children
    case 'signed_out':
      return <AuthScreen online={online} />
    case 'recovery':
      return <NewPasswordForm />
    case 'not_allowed':
      return <NotAllowed />
    case 'not_configured':
      return (
        <AuthLayout title="App not configured">
          <p className={styles.text}>
            This copy of Campus FixIt has no server settings (VITE_SUPABASE_URL and
            VITE_SUPABASE_ANON_KEY), so nobody can sign in.
          </p>
        </AuthLayout>
      )
    default:
      return (
        <AuthLayout title="Checking your account…">
          <p role="status" className={styles.text}>
            One moment.
          </p>
        </AuthLayout>
      )
  }
}

// Signed in, but the server says this email may not use the app.
function NotAllowed() {
  const [busy, setBusy] = useState(false)

  async function handleSignOut() {
    setBusy(true)
    await signOut()
    // The SIGNED_OUT event brings the sign-in screen back.
  }

  return (
    <AuthLayout title="This account cannot use Campus FixIt">
      <p className={styles.text}>{NOT_UWS_MESSAGE}</p>
      <button type="button" className={controls.primary} onClick={handleSignOut} disabled={busy}>
        Sign out
      </button>
    </AuthLayout>
  )
}
