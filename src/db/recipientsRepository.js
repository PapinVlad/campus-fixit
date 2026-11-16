import { db } from './db.js'

// Who gets the reports of each category. The category id is the primary
// key, so there is at most one recipient per category.

// put() adds the row, or replaces the one already stored for this category.
export async function saveRecipient(category, { name, email = '', tel = '' }) {
  return db.recipients.put({ category, name, email, tel })
}

export async function getRecipient(category) {
  return db.recipients.get(category)
}

export async function deleteRecipient(category) {
  return db.recipients.delete(category)
}
