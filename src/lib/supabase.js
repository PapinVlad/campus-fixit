import { createClient } from '@supabase/supabase-js'

// The only place the Supabase client is made. Both values are public by
// design (the anon key only does what the RLS policies allow); they come from
// .env locally and from the Vercel project settings when deployed.
// The service-role key must never appear in the client.
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// false when the build has no Supabase settings: AuthGate then explains it
// instead of the whole app crashing.
export const isSupabaseConfigured = Boolean(url && anonKey)

// The session is kept in localStorage (the library's default), so it
// survives closing the installed app and is there when the device is offline.
export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null
