import { useCallback, useEffect, useState } from 'react'
import { readStorageStatus, requestPersistentStorage } from '../lib/storage.js'

const UNSUPPORTED = { status: 'unsupported', persisted: false, usage: null, quota: null }

// readStorageStatus() gives null when the browser has no Storage API.
function toState(result) {
  return result ? { status: 'ready', ...result } : UNSUPPORTED
}

// Is the app's data protected from being cleared, and how much space is used?
// status: loading | ready | unsupported
// persisted: true = the browser will not delete the data on its own
// usage / quota: bytes, or null where the browser gives no estimate
// requestPersist(): ask again (from a button); refresh(): read the numbers again
export function useStorageStatus() {
  const [state, setState] = useState({
    status: 'loading',
    persisted: false,
    usage: null,
    quota: null,
  })

  useEffect(() => {
    // The answer may arrive after the screen was left; then it is ignored.
    let ignore = false
    readStorageStatus().then((result) => {
      if (!ignore) setState(toState(result))
    })
    return () => {
      ignore = true
    }
  }, [])

  const refresh = useCallback(async () => {
    setState(toState(await readStorageStatus()))
  }, [])

  const requestPersist = useCallback(async () => {
    await requestPersistentStorage()
    await refresh()
  }, [refresh])

  return { ...state, requestPersist, refresh }
}
