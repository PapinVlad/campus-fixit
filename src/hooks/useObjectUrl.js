import { useEffect, useState } from 'react'

// Gives a Blob a temporary URL that an <img> can show.
// The URL keeps the Blob in memory until it is revoked, so the cleanup
// revokes it when the blob changes or the component unmounts.
export function useObjectUrl(blob) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (!blob) return undefined

    const objectUrl = URL.createObjectURL(blob)
    // The URL is a browser resource that must be created and released as a
    // pair, so it belongs in an effect and not in the render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(objectUrl)

    return () => {
      URL.revokeObjectURL(objectUrl)
      setUrl(null)
    }
  }, [blob])

  return url
}
