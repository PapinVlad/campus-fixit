import { createContext } from 'react'

// Shared by AuthProvider: { status, session, user, profile, finishRecovery }.
// status: 'loading' | 'signed_out' | 'signed_in' | 'recovery' | 'not_allowed' | 'not_configured'
// null outside the provider (some component tests render a screen on its own).
export const AuthContext = createContext(null)
