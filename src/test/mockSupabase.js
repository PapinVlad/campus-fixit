import { vi } from 'vitest'

// A stand-in for the Supabase client, installed for every test by setup.js
// (vi.mock of src/lib/supabase.js). By default a UWS student is signed in,
// so screens behind AuthGate render as before.
//
//   setFakeSession(null)               // nobody signed in
//   setFakeProfile(null)               // server returns no profile (email not allowed)
//   emitAuthEvent('PASSWORD_RECOVERY') // what supabase-js sends for a reset link
//   fakeSupabase.auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error })

export const TEST_USER = { id: 'user-1', email: 'student@studentmail.uws.ac.uk' }
export const TEST_PROFILE = {
  id: TEST_USER.id,
  email: TEST_USER.email,
  full_name: 'Test Student',
  role: 'reporter',
}

const state = { session: null, profile: null, profileError: null, listeners: new Set() }

export function setFakeSession(session) {
  state.session = session
}

export function setFakeProfile(profile, error = null) {
  state.profile = profile
  state.profileError = error
}

// The signed-in user is in the Estates team. The profile is also put where
// AuthProvider keeps it (Dexie), so the role is known before the request
// answers. Call it after the test has reset the database.
export async function signInAsEstates() {
  const profile = { ...TEST_PROFILE, role: 'estates' }
  setFakeProfile(profile)
  const { db } = await import('../db/db.js')
  await db.profiles.put({ id: profile.id, email: profile.email, fullName: profile.full_name, role: 'estates' })
}

// Sends an auth event to every subscriber, like supabase-js does.
export function emitAuthEvent(event, session = state.session) {
  state.session = session
  state.listeners.forEach((listener) => listener(event, session))
}

export const fakeSupabase = {
  auth: {
    // Like the real client: the saved session arrives at once as INITIAL_SESSION.
    onAuthStateChange: vi.fn((listener) => {
      state.listeners.add(listener)
      listener('INITIAL_SESSION', state.session)
      return { data: { subscription: { unsubscribe: () => state.listeners.delete(listener) } } }
    }),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
  },
  // Only the query AuthProvider makes: from('profiles').select().eq().maybeSingle()
  from: vi.fn(() => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: state.profile, error: state.profileError }),
    }
    return query
  }),
}

// Back to the default (signed in, with a profile). Called before every test.
export function resetFakeSupabase() {
  state.session = { user: TEST_USER, access_token: 'test-token' }
  state.profile = TEST_PROFILE
  state.profileError = null
  state.listeners.clear()

  const { auth } = fakeSupabase
  auth.onAuthStateChange.mockClear()
  fakeSupabase.from.mockClear()
  auth.signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null })
  auth.signUp.mockReset().mockResolvedValue({ data: { session: null }, error: null })
  auth.resetPasswordForEmail.mockReset().mockResolvedValue({ data: {}, error: null })
  auth.updateUser.mockReset().mockResolvedValue({ data: {}, error: null })
  auth.signOut.mockReset().mockImplementation(async () => {
    emitAuthEvent('SIGNED_OUT', null)
    return { error: null }
  })
}

resetFakeSupabase()
