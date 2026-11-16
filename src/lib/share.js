import { getCategoryLabel, getStatusLabel } from '../features/reports/categories.js'
import { formatDateTime } from './formatTime.js'

// A link that opens the spot in a maps app or in the browser.
export function buildMapLink(lat, lng) {
  return `https://www.google.com/maps?q=${lat},${lng}`
}

// The message sent to the person responsible: { title, text }.
// The map link is part of the text (not a separate `url` field), because
// many apps drop the url when a photo is attached to the share.
export function buildReportMessage(report) {
  const lines = [
    `Campus FixIt report: ${report.title}`,
    `Category: ${getCategoryLabel(report.category)}`,
    `Status: ${getStatusLabel(report.status)}`,
    `Reported: ${formatDateTime(report.createdAt)}`,
  ]

  if (report.description) lines.push(`Details: ${report.description}`)

  if (report.lat != null && report.lng != null) {
    lines.push(`Map: ${buildMapLink(report.lat, report.lng)}`)
  } else {
    lines.push('Map: location not recorded')
  }

  return { title: `Campus FixIt: ${report.title}`, text: lines.join('\n') }
}

// Fallback links. They open the phone's own mail or messages app with the
// receiver and the text filled in. A link cannot attach the photo.
export function buildMailtoLink(email, message) {
  const subject = encodeURIComponent(message.title)
  const body = encodeURIComponent(message.text)
  return `mailto:${email}?subject=${subject}&body=${body}`
}

export function buildSmsLink(tel, message) {
  // "?&body=" is the form that both Android and iOS accept.
  return `sms:${tel}?&body=${encodeURIComponent(message.text)}`
}

export function isShareSupported() {
  return typeof navigator.share === 'function'
}

// Opens the system share sheet (Web Share API) with the message and, when
// the browser can share files, the photo.
// Call it directly from a click handler: like the contact picker, the share
// sheet only opens in response to a user gesture.
// Resolves to 'shared' | 'cancelled' | 'unsupported' | 'error'.
export async function shareReport(message, photoBlob = null) {
  if (!isShareSupported()) return 'unsupported'

  const data = { title: message.title, text: message.text }

  if (photoBlob) {
    // The share sheet wants a File (a Blob with a name).
    const file = new File([photoBlob], 'campus-fixit-photo.jpg', { type: 'image/jpeg' })
    // canShare tells us whether this browser can share files at all
    // (Chrome on Android can, most desktop browsers cannot).
    if (navigator.canShare?.({ files: [file] })) data.files = [file]
  }

  try {
    await navigator.share(data)
    return 'shared'
  } catch (error) {
    // AbortError = the user closed the share sheet without choosing an app.
    return error.name === 'AbortError' ? 'cancelled' : 'error'
  }
}
