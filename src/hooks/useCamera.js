import { useCallback, useEffect, useRef, useState } from 'react'

const CONSTRAINTS = {
  audio: false,
  video: {
    // "ideal" = prefer the rear camera, but accept any (a laptop has only one).
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
}
const JPEG_QUALITY = 0.92 // the photo is compressed again by preparePhoto()

const STATUS_BY_ERROR_NAME = {
  NotAllowedError: 'denied', // the user or the browser settings said no
  SecurityError: 'denied',
  NotFoundError: 'unavailable', // no camera on this device
  OverconstrainedError: 'unavailable',
}

export function isCameraSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia)
}

// The live camera. Put videoRef on a <video autoPlay playsInline muted>.
// status: idle | starting | live | denied | unavailable | error
export function useCamera() {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mountedRef = useRef(false)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)

  const stop = useCallback(() => {
    // Stopping the tracks turns the camera (and its indicator light) off.
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStatus('idle')
  }, [])

  const start = useCallback(async () => {
    if (!isCameraSupported()) {
      setStatus('unavailable')
      return
    }

    setStatus('starting')
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS)
      // The screen was closed while the permission prompt was open.
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = stream
      setStatus('live')
    } catch (cameraError) {
      setStatus(STATUS_BY_ERROR_NAME[cameraError.name] ?? 'error')
      setError(cameraError.message)
    }
  }, [])

  // The <video> may appear before or after the stream is ready,
  // so connect them here once the status says "live".
  useEffect(() => {
    if (status === 'live' && videoRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [status])

  // Turn the camera off when the component goes away.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  // Copies the current video frame onto a canvas and returns it as a JPEG Blob.
  const capture = useCallback(() => {
    const video = videoRef.current
    if (!video || !video.videoWidth) {
      return Promise.reject(new Error('The camera is not ready yet'))
    }

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not take the photo'))),
        'image/jpeg',
        JPEG_QUALITY,
      )
    })
  }, [])

  return { videoRef, status, error, start, stop, capture }
}
