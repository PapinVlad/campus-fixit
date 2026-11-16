import { useObjectUrl } from '../hooks/useObjectUrl.js'

// Shows a photo stored as a Blob. Renders nothing until the URL is ready.
export default function BlobImage({ blob, alt, className }) {
  const url = useObjectUrl(blob)

  if (!url) return null
  return <img src={url} alt={alt} className={className} />
}
