import { LogOut } from 'lucide-react'
import { useState } from 'react'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import controls from '../../styles/controls.module.css'
import { signOut } from '../auth/authService.js'
import styles from './AccountSection.module.css'

const ROLE_LABELS = {
  reporter: 'Reporter',
  estates: 'Estates team',
}

// "Account" in Settings: who is signed in, their role, and sign out.
export default function AccountSection() {
  const auth = useAuth()
  const [confirming, setConfirming] = useState(false)

  // Nothing to show outside AuthProvider or when nobody is signed in.
  if (!auth?.user) return null

  const { user, profile } = auth

  async function handleSignOut() {
    setConfirming(false)
    await signOut()
    // The SIGNED_OUT event makes AuthGate show the sign-in screen.
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading}>Account</h2>

      <dl className={styles.card}>
        <div>
          <dt>Name</dt>
          <dd>{profile?.full_name || '—'}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt>Role</dt>
          {/* The profile comes from the server: unknown until the app has been online. */}
          <dd>{profile ? ROLE_LABELS[profile.role] : 'Shown when online'}</dd>
        </div>
      </dl>

      <button type="button" className={controls.button} onClick={() => setConfirming(true)}>
        <LogOut aria-hidden="true" size={20} />
        Sign out
      </button>

      <ConfirmDialog
        open={confirming}
        title="Sign out?"
        message="Reports saved on this device stay here. You will need a connection to sign in again."
        confirmLabel="Sign out"
        onConfirm={handleSignOut}
        onCancel={() => setConfirming(false)}
      />
    </section>
  )
}
