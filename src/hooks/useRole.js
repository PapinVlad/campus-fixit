import { useAuth } from './useAuth.js'

// The signed-in user's role: 'reporter' | 'estates', or null while it is not
// known (no profile yet, or outside AuthProvider in a screen test).
// It only decides what the screens offer; the server checks every change.
export function useRole() {
  return useAuth()?.profile?.role ?? null
}
