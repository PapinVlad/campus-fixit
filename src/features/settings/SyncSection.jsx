import { useLiveQuery } from 'dexie-react-hooks'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../db/db.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { formatDateTime } from '../../lib/formatTime.js'
import controls from '../../styles/controls.module.css'
import { requestSync } from '../../sync/syncEngine.js'
import styles from './SyncSection.module.css'
import { describeSyncError } from '../../lib/syncErrorText.js'

const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

// "Last synced 14:02" today, the date as well on an older day.
function formatLastSynced(timestamp, now = Date.now()) {
  const sameDay = new Date(timestamp).toDateString() === new Date(now).toDateString()
  return sameDay ? timeFormat.format(timestamp) : formatDateTime(timestamp)
}

// Reads the sync bookkeeping live from Dexie (written by the sync engine).
async function readSyncInfo() {
  const rows = await db.syncState.bulkGet(['lastSyncedAt', 'lastError', 'nextRetryAt'])
  const [lastSyncedAt, lastError, nextRetryAt] = rows.map((row) => row?.value ?? null)
  return { lastSyncedAt, lastError, nextRetryAt, waiting: await db.outbox.count() }
}

// Settings → "Sync": when the device last matched the server, what is still
// waiting, and a button to sync at once.
export default function SyncSection() {
  const auth = useAuth()
  const { online } = useOnlineStatus()
  const info = useLiveQuery(readSyncInfo, [])
  const [syncing, setSyncing] = useState(false)

  if (!info) return null

  async function handleSyncNow() {
    setSyncing(true)
    try {
      await requestSync(auth.user.id)
    } catch {
      // Shown through lastError, which the engine stores.
    }
    setSyncing(false)
  }

  const canSyncNow = online && Boolean(auth?.user) && !syncing

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading}>Sync</h2>

      <div className={styles.status} role="status">
        <p>
          {info.lastSyncedAt
            ? `Last synced ${formatLastSynced(info.lastSyncedAt)}`
            : 'Not synced yet'}
        </p>
        <p className={styles.detail}>
          {info.waiting === 0
            ? 'Everything on this device is on the server.'
            : `${info.waiting} change${info.waiting === 1 ? '' : 's'} waiting to be sent.`}
        </p>
        {!online && <p className={styles.detail}>Offline: changes are sent when you reconnect.</p>}
        {online && info.lastError && (
          <p className={styles.error}>
            Last try failed: {describeSyncError(info.lastError)}
            {info.nextRetryAt && ` Trying again at ${timeFormat.format(info.nextRetryAt)}.`}
          </p>
        )}
      </div>

      <button type="button" className={controls.button} onClick={handleSyncNow} disabled={!canSyncNow}>
        <RefreshCw aria-hidden="true" size={18} />
        {syncing ? 'Syncing…' : 'Sync now'}
      </button>
    </section>
  )
}
