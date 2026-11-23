import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { AuthContext } from './authContext.js'

// The last profile loaded, kept so the role is known when the app starts
// offline (Estates must still see the status buttons). It is only used for
// the same user id, so another account on the device never gets it.
const PROFILE_KEY = 'campus-fixit:profile'

function readSavedProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY))
  } catch {
    return null
  }
}

// Follows the Supabase session and shares it with the whole app.
export default function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    status: supabase ? 'loading' : 'not_configured',
    session: null,
  })
  // The profile row and whose it is: { userId, data }. data === null means
  // the server returned no row: RLS hides profiles from an email that is not
  // allowed, so the account is signed in but may not use the app.
  const [loadedProfile, setLoadedProfile] = useState(readSavedProfile)

  useEffect(() => {
    if (!supabase) return

    // Fires at once with the session saved in localStorage (INITIAL_SESSION),
    // then on every sign-in, sign-out, token refresh and reset link.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setAuth((current) => {
        if (!session) return { status: 'signed_out', session: null }
        // Opened from a password-reset link: ask for the new password first.
        if (event === 'PASSWORD_RECOVERY') return { status: 'recovery', session }
        // Stay on the new-password form until it is saved.
        if (current.status === 'recovery') return { status: 'recovery', session }
        return { status: 'signed_in', session }
      })
    })

    return () => data.subscription.unsubscribe()
  }, [])

  const userId = auth.session?.user.id

  useEffect(() => {
    if (!userId) return
    let ignore = false

    supabase
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        // Offline or a server error: carry on without the profile. The app
        // works on the device; the role is simply not known yet.
        if (ignore || error) return
        setLoadedProfile({ userId, data })
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ userId, data }))
      })

    return () => {
      ignore = true
    }
  }, [userId])

  // Called by the new-password form once the password is saved.
  const finishRecovery = useCallback(() => {
    setAuth((current) => ({
      status: current.session ? 'signed_in' : 'signed_out',
      session: current.session,
    }))
  }, [])

  // Only a profile loaded for the current user counts.
  const profile = loadedProfile?.userId === userId ? loadedProfile : null
  const notAllowed = auth.status === 'signed_in' && profile !== null && profile.data === null

  const value = {
    status: notAllowed ? 'not_allowed' : auth.status,
    session: auth.session,
    user: auth.session?.user ?? null,
    profile: profile?.data ?? null,
    finishRecovery,
  }

  return <AuthContext value={value}>{children}</AuthContext>
}
