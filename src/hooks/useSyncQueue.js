import { useEffect, useRef, useState } from 'react'
import { sendPendingReports } from '../db/reportsRepository.js'

const MESSAGE_TIME = 4000 // how long "N reports sent" stays on screen, ms

// Empties the offline queue whenever there is a connection: when the app
// starts online, and every time `online` turns true again.
// Returns how many reports were just sent (0 again after a few seconds), so
// the banner can say so.
export function useSyncQueue(online) {
  const [sentCount, setSentCount] = useState(0)
  const timerRef = useRef(null)

  useEffect(() => {
    if (!online) return

    sendPendingReports()
      .then((count) => {
        if (count === 0) return
        setSentCount(count)
        // The timer is not tied to `online`: if the connection drops again
        // straight away, the message must still be cleared.
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setSentCount(0), MESSAGE_TIME)
      })
      .catch(() => {
        // The reports stay 'pending' and are tried again on the next "online".
      })
  }, [online])

  // Stop the timer when the app goes away.
  useEffect(() => () => clearTimeout(timerRef.current), [])

  return sentCount
}
