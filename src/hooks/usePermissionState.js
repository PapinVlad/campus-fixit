import { useEffect, useRef, useState } from 'react'

// What the browser has stored for a permission ('geolocation', 'camera'):
// 'prompt'  – it will ask the user,
// 'granted' – allowed,
// 'denied'  – blocked: the browser will NOT ask again, only the user can
//             change it in the site settings,
// 'unknown' – this browser cannot tell us (no Permissions API, or it does
//             not know this permission name).
// onGranted (optional) runs when the user allows the permission in the
// settings while this screen is open.
export function usePermissionState(name, onGranted) {
  const [state, setState] = useState('unknown')

  // Always call the newest onGranted without re-subscribing on every render.
  const onGrantedRef = useRef(onGranted)
  useEffect(() => {
    onGrantedRef.current = onGranted
  })

  useEffect(() => {
    if (!navigator.permissions?.query) return undefined

    let permissionStatus = null
    let lastState = null
    let cancelled = false

    // Stores a new state; tells the caller when it has become 'granted'.
    function apply(newState) {
      if (newState === lastState) return
      lastState = newState
      setState(newState)
      if (newState === 'granted') onGrantedRef.current?.()
    }

    // The browser reports a change made in the site settings.
    function handleChange() {
      apply(permissionStatus.state)
    }

    // In the installed app the user has to leave for Chrome's settings and
    // come back. Ask again on return, in case the change event was missed
    // while the app was in the background.
    function handleVisibilityChange() {
      if (document.visibilityState !== 'visible') return
      navigator.permissions
        .query({ name })
        .then((result) => {
          if (!cancelled) apply(result.state)
        })
        .catch(() => {})
    }

    navigator.permissions
      .query({ name })
      .then((result) => {
        if (cancelled) return
        permissionStatus = result
        lastState = result.state
        setState(result.state)
        result.addEventListener('change', handleChange)
        document.addEventListener('visibilitychange', handleVisibilityChange)
      })
      .catch(() => {
        // The browser does not know this permission name: stay 'unknown'.
      })

    return () => {
      cancelled = true
      permissionStatus?.removeEventListener('change', handleChange)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [name])

  return state
}
