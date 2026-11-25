import { useObjectUrl } from '../hooks/useObjectUrl.js'

// Shows a photo stored as a Blob. Renders nothing until the URL is ready.
// loading="lazy" for rows further down a list. The boxes around photos have
// a fixed size in CSS, so the page does not jump when a photo arrives.
export default function BlobImage({ blob, alt, className, loading }) {
  const url = useObjectUrl(blob)

  if (!url) return null
  return <img src={url} alt={alt} className={className} loading={loading} decoding="async" />
}
