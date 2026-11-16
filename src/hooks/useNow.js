import { useEffect, useState } from 'react'

// The current time, refreshed every `intervalMs`. Used by the camera clock.
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const intervalId = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(intervalId)
  }, [intervalMs])

  return now
}
