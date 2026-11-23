import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { db } from '../../db/db.js'
import { supabase } from '../../lib/supabase.js'
import { fromProfileRow } from '../../sync/mappers.js'
import { AuthContext } from './authContext.js'

// Follows the Supabase session and shares it with the whole app.
export default function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    status: supabase ? 'loading' : 'not_configured',
    session: null,
  })
  // The answer of the last profile request: { userId, found }. found false
  // means the server returned no row: RLS hides profiles from an email that
  // is not allowed, so the account is signed in but may not use the app.
  const [profileCheck, setProfileCheck] = useState(null)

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
        setProfileCheck({ userId, found: data !== null })
        // Kept in Dexie, so the role is known when the app starts offline.
        if (data) db.profiles.put(fromProfileRow(data))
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

  // The signed-in user's profile { id, email, fullName, role } from Dexie
  // (saved above, and refreshed by every sync), or null until known.
  const profile = useLiveQuery(
    () => (userId ? db.profiles.get(userId) : undefined),
    [userId],
  )
  const notAllowed =
    auth.status === 'signed_in' && profileCheck?.userId === userId && !profileCheck.found

  const value = {
    status: notAllowed ? 'not_allowed' : auth.status,
    session: auth.session,
    user: auth.session?.user ?? null,
    profile: profile ?? null,
    finishRecovery,
  }

  return <AuthContext value={value}>{children}</AuthContext>
}
