import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../db/db.js'
import { requestSync } from '../sync/syncEngine.js'

const MESSAGE_TIME = 4000 // how long "N reports sent" stays on screen, ms
const AFTER_WRITE_DELAY = 300 // ms: several quick writes become one sync
const PULL_INTERVAL = 60 * 1000 // look for other people's changes every minute
const RETRY_MARGIN = 50 // ms after a backoff ends, so the retry is never early

// Keeps Dexie and the server in step while the user is signed in and online:
//   * when the app starts and every time the connection comes back
//   * shortly after every local write (the outbox grows)
//   * when the app comes back to the foreground, and once a minute
//   * when a failed upload's backoff time is over
// Returns how many reports were just confirmed (0 again after a few
// seconds), so the banner can say "N reports sent".
export function useSync({ online, userId }) {
  const [sentCount, setSentCount] = useState(0)
  const [retryAt, setRetryAt] = useState(null)
  const messageTimerRef = useRef(null)
  const lastOutboxCountRef = useRef(0)
  const canSync = online && Boolean(userId)

  // Live: re-renders whenever an entry is added to or removed from the outbox.
  const outboxCount = useLiveQuery(() => db.outbox.count(), [], 0)

  const syncNow = useCallback(() => {
    if (!canSync) return

    requestSync(userId)
      .then((result) => {
        setRetryAt(result.retryAt)
        if (result.sentCount === 0) return
        setSentCount(result.sentCount)
        clearTimeout(messageTimerRef.current)
        messageTimerRef.current = setTimeout(() => setSentCount(0), MESSAGE_TIME)
      })
      .catch(() => {
        // A local error (e.g. storage). The outbox keeps everything; the next
        // trigger tries again.
      })
  }, [canSync, userId])

  // At start, and every time the connection comes back (or the user signs in).
  useEffect(() => {
    if (canSync) syncNow()
  }, [canSync, syncNow])

  // After each write. Only a growing outbox counts as a write: the push
  // itself makes it shrink. The ref is updated when the timer fires, so a
  // cleared timer (quick second write, React StrictMode) is simply re-set.
  useEffect(() => {
    if (!canSync || outboxCount <= lastOutboxCountRef.current) {
      lastOutboxCountRef.current = outboxCount
      return
    }

    const timer = setTimeout(() => {
      lastOutboxCountRef.current = outboxCount
      syncNow()
    }, AFTER_WRITE_DELAY)
    return () => clearTimeout(timer)
  }, [canSync, syncNow, outboxCount])

  // Other people's changes: on return to the app and once a minute.
  useEffect(() => {
    if (!canSync) return

    function handleVisibility() {
      if (document.visibilityState === 'visible') syncNow()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    const interval = setInterval(syncNow, PULL_INTERVAL)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      clearInterval(interval)
    }
  }, [canSync, syncNow])

  // Backoff: try again when the failed entry's waiting time is over.
  // RETRY_MARGIN: timers can fire a millisecond early. The push would then
  // find the entry still waiting and return the same retryAt; React ignores
  // an unchanged state, so no new timer would be set until the next minute.
  useEffect(() => {
    if (!canSync || !retryAt) return
    const timer = setTimeout(syncNow, Math.max(0, retryAt - Date.now()) + RETRY_MARGIN)
    return () => clearTimeout(timer)
  }, [canSync, retryAt, syncNow])

  // Stop the message timer when the app goes away.
  useEffect(() => () => clearTimeout(messageTimerRef.current), [])

  return sentCount
}
