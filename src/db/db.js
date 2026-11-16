import Dexie from 'dexie'

// One IndexedDB database for the whole app: reports, their photos (Blobs) and recipients.
export const db = new Dexie('campus-fixit')

// Each string lists the primary key first, then the indexed fields.
// Other fields (title, blob, ...) are stored too, they just have no index.
// A released version is never edited: schema changes go into db.version(2).
db.version(1).stores({
  reports: '++id, category, status, createdAt, syncStatus',
  photos: '++id, reportId',
  recipients: 'category',
})
