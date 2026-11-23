import { supabase } from '../../lib/supabase.js'

// Every call to Supabase Auth goes through here. Each function returns
// { error } (null on success): supabase-js reports problems, including a
// lost connection, as an error value instead of throwing.

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  return { error }
}

// With "Confirm email" switched on, Supabase returns no session: the user
// must open the link in their inbox first.
export async function signUp({ fullName, email, password }) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      // Read by the sign-up trigger to fill profiles.full_name.
      data: { full_name: fullName.trim() },
      // Where the confirmation link brings the user back to.
      emailRedirectTo: window.location.origin,
    },
  })
  return { error, needsConfirmation: !error && !data.session }
}

// The link in the e-mail opens the app; supabase-js reads it from the URL and
// sends the PASSWORD_RECOVERY event, which shows the new-password form.
export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin,
  })
  return { error }
}

export async function setNewPassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  return { error }
}

// scope 'local': signs out this device only. It clears the saved session
// even without a connection, so it always works.
export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  return { error }
}
