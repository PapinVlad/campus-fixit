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

  return { sentCount: push.sentCount, retryAt: push.retryAt, error }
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
    let sentCount = 0
    let last
    do {
      runAgain = false
      last = await runSync({ userId })
      sentCount += last.sentCount
    } while (runAgain)
    return { ...last, sentCount }
  })().finally(() => {
    running = null
  })

  return running
}

// Resolves when no sync is running (used by tests between test cases).
export async function whenSyncIdle() {
  while (running) await running.catch(() => {})
}
