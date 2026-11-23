import { toSyncError } from './errors.js'
import { setSyncState } from './outbox.js'
import { pullChanges } from './pull.js'
import { pushOutbox } from './push.js'

// One sync = push our changes, then pull everyone else's.
// Push first: the pull then sees the server with our changes in it.
export async function runSync({ userId }) {
  const push = await pushOutbox({ userId })

  let pullError = null
  try {
    await pullChanges()
  } catch (thrown) {
    pullError = toSyncError(thrown).message
  }

  const error = push.error ?? pullError
  // Read live by Settings → "Sync".
  await setSyncState('lastError', error)
  await setSyncState('nextRetryAt', push.retryAt)

  return { sentIds: push.sentIds, sentCount: push.sentCount, retryAt: push.retryAt, error }
}

// Only one sync at a time. A request that arrives during a sync is not
// dropped: one more sync runs right after, so its change is not left waiting.
let running = null
let runAgain = false

export function requestSync(userId) {
  if (running) {
    runAgain = true
    return running
  }

  running = (async () => {
    // A report confirmed in two runs (e.g. created, then changed) is one report.
    const sentIds = new Set()
    let last
    do {
      runAgain = false
      last = await runSync({ userId })
      last.sentIds.forEach((id) => sentIds.add(id))
      // The extra run is skipped if the connection dropped meanwhile; the
      // "online" event starts a new sync when it is back.
    } while (runAgain && navigator.onLine !== false)
    return { ...last, sentCount: sentIds.size }
  })().finally(() => {
    running = null
  })

  return running
}

// Resolves when no sync is running (used by tests between test cases).
export async function whenSyncIdle() {
  while (running) await running.catch(() => {})
}
