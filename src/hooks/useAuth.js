import { useContext } from 'react'
import { AuthContext } from '../features/auth/authContext.js'

// The signed-in user, their profile and the auth status (see authContext.js).
export function useAuth() {
  return useContext(AuthContext)
}
