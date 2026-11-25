// Turns the raw error the sync engine stored (from the browser or Supabase)
// into one plain sentence for Settings. The raw text is kept in the database
// for debugging; people only see this. Status codes are matched as whole
// numbers (\b), so a "401" inside an id is not read as an expired sign-in.
const RULES = [
  { test: /failed to fetch|networkerror|load failed|network request failed/i, text: "Couldn't reach the server." },
  { test: /jwt|expired|\b401\b|not authenticated|refresh token/i, text: 'Your sign-in has expired. Sign out and sign in again.' },
  { test: /row-level security|permission|42501|\b403\b/i, text: 'The server did not accept a change.' },
  { test: /timeout|timed out|\b408\b|\b429\b|\b50\d\b|bad gateway|service unavailable/i, text: 'The server is busy or not answering.' },
  // Only the browser's quota error: a Supabase *Storage* error is not this.
  { test: /quota/i, text: 'This device is out of storage.' },
]

export function describeSyncError(message) {
  if (!message) return null
  return RULES.find((rule) => rule.test.test(message))?.text ?? 'Something went wrong while syncing.'
}
