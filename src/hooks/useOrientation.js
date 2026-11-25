import { useCallback, useEffect, useRef, useState } from 'react'
import { headingFromAlpha, smoothAngle, smoothValue, tiltFromBeta } from '../lib/compass.js'

const SMOOTHING = 0.2 // share of each new reading that is let through
const RENDER_INTERVAL = 100 // ms; sensors fire ~60 times a second, the HUD needs ~10
const NO_READING_TIMEOUT = 3000 // ms without a reading before we say "unavailable"

const NO_READING = { heading: null, tilt: null, isAbsolute: false }

function getScreenAngle() {
  // window.orientation is the old iOS name for the same number.
  return window.screen?.orientation?.angle ?? window.orientation ?? 0
}

// Compass heading and camera tilt from the device orientation sensors.
// status: idle | granted | denied | unavailable
// request() must be called from a click: iOS only shows its permission
// prompt on a user gesture.
export function useOrientation() {
  const [reading, setReading] = useState(NO_READING)
  const [status, setStatus] = useState('idle')
  const [needsCalibration, setNeedsCalibration] = useState(false)
  // Holds the function that removes the listeners added by request().
  const removeListenersRef = useRef(null)
  const mountedRef = useRef(false)

  const stop = useCallback(() => {
    removeListenersRef.current?.()
    removeListenersRef.current = null
  }, [])

  const request = useCallback(async () => {
    if (!('DeviceOrientationEvent' in window)) {
      setStatus('unavailable')
      return
    }

    // iOS 13+: the sensors are locked until the user allows them.
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const answer = await DeviceOrientationEvent.requestPermission()
        // The screen was closed while the iOS prompt was open: add nothing.
        if (!mountedRef.current) return
        if (answer !== 'granted') {
          setStatus('denied')
          return
        }
      } catch {
        setStatus('denied')
        return
      }
    }

    stop()

    let smoothed = NO_READING
    let lastRenderAt = 0

    function handleOrientation(event) {
      // Desktop Chrome fires one event full of nulls when there is no sensor.
      if (event.beta === null) return

      // "absolute" = alpha is measured from north (uses the magnetometer).
      // A plain deviceorientation event may count from wherever the phone
      // pointed when the page opened.
      // iOS sends plain deviceorientation events, but its webkitCompassHeading
      // is north-referenced, so those count as absolute too.
      const isAbsolute =
        event.type === 'deviceorientationabsolute' ||
        event.absolute === true ||
        typeof event.webkitCompassHeading === 'number'
      // Once north-referenced readings arrive, ignore the relative ones.
      if (smoothed.isAbsolute && !isAbsolute) return

      let heading = null
      let headingIsAbsolute = isAbsolute
      if (typeof event.webkitCompassHeading === 'number') {
        // iOS Safari: already clockwise from north.
        heading = (event.webkitCompassHeading + getScreenAngle()) % 360
        headingIsAbsolute = true
      } else if (event.alpha !== null) {
        heading = headingFromAlpha(event.alpha, getScreenAngle())
      }

      // The first compass reading replaces a relative one, it is not blended with it.
      const previousHeading = headingIsAbsolute === smoothed.isAbsolute ? smoothed.heading : null

      smoothed = {
        heading:
          heading === null ? previousHeading : smoothAngle(previousHeading, heading, SMOOTHING),
        tilt: smoothValue(smoothed.tilt, tiltFromBeta(event.beta), SMOOTHING),
        isAbsolute: headingIsAbsolute,
      }

      const now = Date.now()
      if (now - lastRenderAt >= RENDER_INTERVAL) {
        lastRenderAt = now
        setReading(smoothed)
        setStatus('granted')
      }
    }

    function handleCalibration() {
      setNeedsCalibration(true)
    }

    // Chrome on Android fires both events; Safari and desktop only the second.
    window.addEventListener('deviceorientationabsolute', handleOrientation)
    window.addEventListener('deviceorientation', handleOrientation)
    window.addEventListener('compassneedscalibration', handleCalibration)

    // A desktop has the API but no sensor: nothing arrives.
    const timeoutId = setTimeout(() => {
      if (lastRenderAt === 0) setStatus('unavailable')
    }, NO_READING_TIMEOUT)

    removeListenersRef.current = () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation)
      window.removeEventListener('deviceorientation', handleOrientation)
      window.removeEventListener('compassneedscalibration', handleCalibration)
      clearTimeout(timeoutId)
    }
  }, [stop])

  // Remove the listeners when the component goes away.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      stop()
    }
  }, [stop])

  return { ...reading, needsCalibration, status, request, stop }
}
