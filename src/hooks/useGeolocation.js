import { useCallback, useEffect, useRef, useState } from 'react'
import { usePermissionState } from './usePermissionState.js'

// enableHighAccuracy asks for GPS instead of Wi-Fi / cell-tower positioning.
const FIRST_FIX_OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
const WATCH_OPTIONS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }

const STATUS_BY_ERROR_CODE = {
  1: 'denied', // PERMISSION_DENIED
  2: 'unavailable', // POSITION_UNAVAILABLE
  3: 'timeout', // TIMEOUT
}

// Where the device is.
// status: idle | prompt | granted | denied | unavailable | timeout
// permission: what the browser has stored (see usePermissionState).
// request() must be called from a click, so the permission prompt has a reason.
// With { watch: true } the position keeps updating until stop() or unmount.
export function useGeolocation({ watch = false } = {}) {
  const [position, setPosition] = useState(null) // { lat, lng, accuracy }
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const watchIdRef = useRef(null)
  const hasFixRef = useRef(false)
  const askedRef = useRef(false) // true once request() has been called

  const stop = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
  }, [])

  const request = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable')
      return
    }

    function handleSuccess({ coords }) {
      hasFixRef.current = true
      setPosition({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy })
      setStatus('granted')
      setError(null)
    }

    function handleError(positionError) {
      // A timeout after a good fix is not a failure: keep the last position.
      if (positionError.code === 3 && hasFixRef.current) return
      setStatus(STATUS_BY_ERROR_CODE[positionError.code] ?? 'unavailable')
      setError(positionError.message)
    }

    stop()
    askedRef.current = true
    setStatus((current) => (current === 'granted' ? current : 'prompt'))

    // A recent cached position is accepted here, so the first fix is quick.
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, FIRST_FIX_OPTIONS)

    if (watch) {
      // The watch then refines it with fresh readings.
      watchIdRef.current = navigator.geolocation.watchPosition(
        handleSuccess,
        handleError,
        WATCH_OPTIONS,
      )
    }
  }, [watch, stop])

  // Once the permission is "denied" Chrome never shows the prompt again, so
  // calling request() again cannot help. Instead we wait: when the user
  // allows location in the site settings, ask again without a new click.
  const permission = usePermissionState('geolocation', () => {
    if (askedRef.current) request()
  })

  // Clear the watch when the component goes away.
  useEffect(() => stop, [stop])

  return {
    permission,
    coords: position ? { lat: position.lat, lng: position.lng } : null,
    accuracy: position ? position.accuracy : null,
    status,
    error,
    request,
    stop,
  }
}
