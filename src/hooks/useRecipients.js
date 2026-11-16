import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db.js'

// Live recipients, keyed by category id:
// { lighting: { category, name, email, tel }, ... }
export function useRecipients() {
  const rows = useLiveQuery(() => db.recipients.toArray(), [])

  const recipients = {}
  for (const row of rows ?? []) {
    recipients[row.category] = row
  }

  // useLiveQuery returns undefined until the first result arrives.
  return { recipients, loading: rows === undefined }
}
