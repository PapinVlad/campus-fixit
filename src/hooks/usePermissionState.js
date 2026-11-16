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
    let cancelled = false

    function handleChange() {
      setState(permissionStatus.state)
      if (permissionStatus.state === 'granted') onGrantedRef.current?.()
    }

    navigator.permissions
      .query({ name })
      .then((result) => {
        if (cancelled) return
        permissionStatus = result
        setState(result.state)
        result.addEventListener('change', handleChange)
      })
      .catch(() => {
        // The browser does not know this permission name: stay 'unknown'.
      })

    return () => {
      cancelled = true
      permissionStatus?.removeEventListener('change', handleChange)
    }
  }, [name])

  return state
}
