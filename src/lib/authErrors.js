// Pure helpers for the sign-in screens. No React, no Supabase client.

// Mirrors public.allowed_domains in Supabase. Only used for an early hint on
// the sign-up form: the server (sign-up hook + RLS) makes the real decision,
// and demo accounts from public.allowed_emails can use other addresses.
export const UWS_DOMAINS = ['studentmail.uws.ac.uk', 'uws.ac.uk']

export const MIN_PASSWORD_LENGTH = 8

export function isUwsEmail(email) {
  const domain = email.trim().toLowerCase().split('@')[1]
  return UWS_DOMAINS.includes(domain)
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export const NOT_UWS_MESSAGE =
  'Campus FixIt is for UWS accounts. Use your @studentmail.uws.ac.uk or @uws.ac.uk email.'

// Turns a Supabase auth error into one sentence for the user.
// error.code is checked first (stable across library versions); the message
// text is the fallback for errors that have no code.
export function toFriendlyAuthError(error) {
  if (!error) return ''

  const code = error.code ?? ''
  const message = (error.message ?? '').toLowerCase()

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'The email or password is not right.'
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'Confirm your email first: open the link we sent to your inbox.'
  }
  if (code === 'user_already_exists' || message.includes('already registered')) {
    return 'An account with this email already exists. Sign in instead.'
  }
  if (code === 'weak_password' || message.includes('password should be')) {
    return `Choose a longer password (at least ${MIN_PASSWORD_LENGTH} characters).`
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'Too many attempts. Wait a few minutes and try again.'
  }
  if (code === 'same_password') {
    return 'The new password must be different from the old one.'
  }
  // The sign-up hook refuses an email outside the UWS domains.
  if (message.includes('uws accounts')) {
    return NOT_UWS_MESSAGE
  }
  // fetch() failed: no connection, or the server could not be reached.
  if (error.name === 'AuthRetryableFetchError' || message.includes('failed to fetch')) {
    return 'Could not reach the server. Check your connection and try again.'
  }
  return 'Something went wrong. Please try again.'
}
