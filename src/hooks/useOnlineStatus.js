import { useEffect, useState } from 'react'

// Network Information API: Chrome on Android has it, Safari and Firefox do not.
function readConnectionType() {
  return navigator.connection?.effectiveType ?? null
}

// Is the device connected to a network?
// online: from navigator.onLine, kept up to date by the online / offline events.
// connectionType: 'slow-2g' | '2g' | '3g' | '4g', or null where the browser
// does not report it.
// Note: "online" means "connected to a network", not "the internet works".
export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [connectionType, setConnectionType] = useState(readConnectionType)

  useEffect(() => {
    function handleOnline() {
      setOnline(true)
    }
    function handleOffline() {
      setOnline(false)
    }
    function handleConnectionChange() {
      setConnectionType(readConnectionType())
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    const connection = navigator.connection
    connection?.addEventListener?.('change', handleConnectionChange)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      connection?.removeEventListener?.('change', handleConnectionChange)
    }
  }, [])

  return { online, connectionType }
}
