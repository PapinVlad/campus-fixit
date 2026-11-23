import { useState } from 'react'
import AuthLayout from './AuthLayout.jsx'
import styles from './AuthScreen.module.css'
import ResetRequestForm from './ResetRequestForm.jsx'
import SignInForm from './SignInForm.jsx'
import SignUpForm from './SignUpForm.jsx'

const TITLES = {
  sign_in: 'Sign in',
  sign_up: 'Create an account',
  forgot: 'Reset your password',
}

// Shown when nobody is signed in. One screen, three forms.
export default function AuthScreen({ online }) {
  const [mode, setMode] = useState('sign_in')

  return (
    <AuthLayout title={TITLES[mode]}>
      {!online && (
        <p role="status" className={styles.notice}>
          You are offline. Connect to the internet to sign in the first time; after that the app
          also works offline.
        </p>
      )}

      {mode === 'sign_in' && <SignInForm online={online} />}
      {mode === 'sign_up' && <SignUpForm online={online} />}
      {mode === 'forgot' && <ResetRequestForm online={online} />}

      <div className={styles.links}>
        {mode !== 'sign_in' && (
          <button type="button" className={styles.linkButton} onClick={() => setMode('sign_in')}>
            Back to sign in
          </button>
        )}
        {mode === 'sign_in' && (
          <>
            <button type="button" className={styles.linkButton} onClick={() => setMode('sign_up')}>
              New here? Create an account
            </button>
            <button type="button" className={styles.linkButton} onClick={() => setMode('forgot')}>
              Forgot your password?
            </button>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
