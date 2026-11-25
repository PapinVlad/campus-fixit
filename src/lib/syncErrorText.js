// Turns the raw error the sync engine stored (from the browser or Supabase)
// into one plain sentence for Settings. The raw text is kept in the database
// for debugging; people only see this.
const RULES = [
  { test: /failed to fetch|networkerror|load failed|network request failed/i, text: "Couldn't reach the server." },
  { test: /jwt|expired|401|not authenticated|refresh token/i, text: 'Your sign-in has expired. Sign out and sign in again.' },
  { test: /row-level security|permission|42501|403/i, text: 'The server did not accept a change.' },
  { test: /timeout|timed out|408|429|50\d|bad gateway|service unavailable/i, text: 'The server is busy or not answering.' },
  { test: /quota|storage/i, text: 'This device is out of storage.' },
]

export function describeSyncError(message) {
  if (!message) return null
  return RULES.find((rule) => rule.test.test(message))?.text ?? 'Something went wrong while syncing.'
}
