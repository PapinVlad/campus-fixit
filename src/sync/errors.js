// What went wrong with a request to the server, and whether trying again
// later can help. Pure functions, no Supabase client.

export class SyncError extends Error {
  constructor(message, { transient, code = null, status = null } = {}) {
    super(message)
    this.name = 'SyncError'
    this.transient = transient // true: try again later; false: the server said no
    this.code = code // Postgres error code, e.g. '42501'
    this.status = status // HTTP status, when there was an answer
  }
}

// Postgres refusals that will be the same on every try:
// 42501 not allowed (RLS / the update guard), 23xxx a broken rule (check,
// not null, foreign key, unique), 22xxx a value of the wrong type or size.
const PERMANENT_CODES = new Set([
  '42501',
  '23502',
  '23503',
  '23505',
  '23514',
  '22001',
  '22003',
  '22P02',
])

const NETWORK_MESSAGE = /failed to fetch|networkerror|load failed|network request failed/i

function isTransient(code, status, message) {
  if (PERMANENT_CODES.has(code)) return false
  if (NETWORK_MESSAGE.test(message)) return true
  // No HTTP answer at all: the request never reached the server.
  if (!status) return true
  // Server trouble, an expired session (refreshed by supabase-js), a timeout
  // or "too many requests": all may work later. Any other 4xx will not.
  return status >= 500 || status === 401 || status === 408 || status === 429
}

// Turns whatever a Supabase call returned or threw into a SyncError.
export function toSyncError(error, status = error?.status) {
  if (error instanceof SyncError) return error
  const code = error?.code ?? null
  const message = error?.message ?? String(error)
  return new SyncError(message, { transient: isTransient(code, Number(status) || 0, message), code, status })
}

// Storage refuses to upload a file twice. For a retry after a lost answer
// that means the first try worked.
export function isAlreadyExists(error) {
  const status = Number(error?.status ?? error?.statusCode)
  return status === 409 || /already exists|duplicate/i.test(error?.message ?? '')
}

const BASE_DELAY = 2000 // ms before the first retry
const MAX_DELAY = 5 * 60 * 1000 // never wait longer than 5 minutes

// Exponential backoff: 2 s, 4 s, 8 s … up to 5 min, ±20 % so that many
// devices coming back online at once do not retry in step.
export function backoffDelay(attempts, random = Math.random) {
  const delay = Math.min(BASE_DELAY * 2 ** (attempts - 1), MAX_DELAY)
  return Math.round(delay * (0.8 + 0.4 * random()))
}

export const NO_PERMISSION = "You don't have permission to do this."

// The sentence shown on a report when the server refused a change.
// 42501: RLS or the update guard said "not for your role".
// 23514: one of the workflow rules (0006), whose message is written for people.
export function describeRejection(error) {
  if (error.code === '42501') return NO_PERMISSION
  if (error.code === '23514') return error.message
  return `The server did not accept this change (${error.message}).`
}
