import { Mail, MessageSquare, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useRecipients } from '../../hooks/useRecipients.js'
import {
  buildMailtoLink,
  buildReportMessage,
  buildSmsLink,
  isShareSupported,
  shareReport,
} from '../../lib/share.js'
import controls from '../../styles/controls.module.css'
import { getCategoryLabel } from './categories.js'
import styles from './SendReport.module.css'

const SHARE_RESULTS = {
  shared: 'The report was handed to the app you chose.',
  cancelled: 'Sharing was cancelled. Nothing was sent.',
  error: 'Sharing did not work. Use e-mail or a text message instead.',
}

// "Forward to contractor" (Estates) on the detail screen: the recipient set
// for the category in Settings, through Web Share or e-mail / text links.
// Web Share opens the system share sheet with the message and the photo,
// but it cannot choose the receiver for the user, so the recipient of this
// category is shown, and e-mail / text links addressed to them are offered
// too. Those links are the only way to send where Web Share is missing.
export default function SendReport({ report, photos }) {
  const { recipients, loading } = useRecipients()
  const [shareResult, setShareResult] = useState(null)

  if (loading) return null

  const recipient = recipients[report.category] ?? null
  const message = buildReportMessage(report)
  const canShare = isShareSupported()

  // Runs inside the click: the share sheet needs the user gesture, so
  // nothing is awaited before shareReport().
  async function handleShare() {
    setShareResult(null)
    setShareResult(await shareReport(message, photos[0]?.blob ?? null))
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading}>Forward to contractor</h2>

      {recipient ? (
        <p>
          {getCategoryLabel(report.category)} reports go to <strong>{recipient.name}</strong>
          <span className={styles.contact}>
            {[recipient.email, recipient.tel].filter(Boolean).join(' · ')}
          </span>
        </p>
      ) : (
        <p>
          Nobody is set for {getCategoryLabel(report.category)} reports yet.{' '}
          <Link to="/settings">Choose a recipient in Settings</Link>
        </p>
      )}

      {canShare && (
        <button type="button" className={controls.primary} onClick={handleShare}>
          <Share2 aria-hidden="true" size={18} />
          Forward
        </button>
      )}

      {!canShare && (
        <p className={styles.note}>
          This browser cannot open the share sheet.
          {recipient ? ' Use e-mail or a text message.' : ' Set a recipient to send by e-mail or text.'}
        </p>
      )}

      {recipient?.email && (
        <a className={controls.button} href={buildMailtoLink(recipient.email, message)}>
          <Mail aria-hidden="true" size={18} />
          E-mail {recipient.name}
        </a>
      )}

      {recipient?.tel && (
        <a className={controls.button} href={buildSmsLink(recipient.tel, message)}>
          <MessageSquare aria-hidden="true" size={18} />
          Text {recipient.name}
        </a>
      )}

      {shareResult && SHARE_RESULTS[shareResult] && (
        <p className={styles.note} role="status">
          {SHARE_RESULTS[shareResult]}
        </p>
      )}
    </section>
  )
}
