// DEMO MODE ONLY (screenshots, never in a production build).
// A stand-in for src/lib/supabase.js: one signed-in demo user whose role
// comes from ?role=reporter|estates. No network calls.
import { DEMO_PEOPLE } from './demoReports.js'

const role = sessionStorage.getItem('demo-role') === 'estates' ? 'estates' : 'reporter'
const person = DEMO_PEOPLE[role]

const user = { id: person.id, email: person.email }
const session = { user, access_token: 'demo-token' }
const profile = { id: person.id, email: person.email, full_name: person.full_name, role }

const listeners = new Set()

export const isSupabaseConfigured = true

export const supabase = {
  auth: {
    onAuthStateChange(listener) {
      listeners.add(listener)
      listener('INITIAL_SESSION', session)
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
    },
    async signInWithPassword() {
      return { data: { session }, error: null }
    },
    async signUp() {
      return { data: { session: null }, error: null }
    },
    async resetPasswordForEmail() {
      return { data: {}, error: null }
    },
    async updateUser() {
      return { data: {}, error: null }
    },
    async signOut() {
      listeners.forEach((listener) => listener('SIGNED_OUT', null))
      return { error: null }
    },
  },
  // Only the query AuthProvider makes: from('profiles').select().eq().maybeSingle()
  from() {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: profile, error: null }),
    }
    return query
  },
}
