import { useLiveQuery } from 'dexie-react-hooks'
import { Clock } from 'lucide-react'
import { db } from '../../db/db.js'
import { formatDateTime } from '../../lib/formatTime.js'
import { nameOf } from '../../lib/people.js'
import { getStatusLabel } from './categories.js'
import styles from './StatusTimeline.module.css'

function describeStep(fromStatus, toStatus) {
  if (!fromStatus) return `Reported (${getStatusLabel(toStatus)})`
  return `${getStatusLabel(fromStatus)} → ${getStatusLabel(toStatus)}`
}

// The history: the server's lines (report_events, written by a database
// trigger on every status change) plus this device's steps that are still
// waiting in the outbox. Read live from Dexie, so it works offline.
async function readTimeline(reportUuid) {
  const [events, waiting, profiles] = await Promise.all([
    db.events.where('reportUuid').equals(reportUuid).sortBy('createdAt'),
    db.outbox
      .where('reportUuid')
      .equals(reportUuid)
      .filter((entry) => entry.op === 'setStatus')
      .sortBy('id'),
    db.profiles.toArray(),
  ])
  const byId = new Map(profiles.map((profile) => [profile.id, profile]))

  return [
    ...events.map((event) => ({
      key: `event-${event.id}`,
      step: describeStep(event.fromStatus, event.toStatus),
      // No user: done by an admin in the dashboard (or the demo seed).
      who: event.changedBy ? nameOf(byId.get(event.changedBy)) : 'System',
      when: event.createdAt,
      note: event.note,
      waiting: false,
    })),
    ...waiting.map((entry) => ({
      key: `waiting-${entry.id}`,
      step: describeStep(entry.from, entry.to),
      who: 'You',
      when: entry.createdAt,
      note: entry.note,
      waiting: true,
    })),
  ]
}

export default function StatusTimeline({ reportUuid }) {
  const lines = useLiveQuery(() => readTimeline(reportUuid), [reportUuid])

  if (!lines) return null
  if (lines.length === 0) {
    return <p className={styles.empty}>The history appears once the report has been synced.</p>
  }

  return (
    <ol className={styles.timeline} aria-label="Status history">
      {lines.map((line) => (
        <li key={line.key} className={styles.line} data-waiting={line.waiting}>
          <p className={styles.step}>{line.step}</p>
          <p className={styles.meta}>
            {line.who} · {formatDateTime(line.when)}
            {line.waiting && ' · '}
            {line.waiting && (
              <span className={styles.waiting}>
                <Clock aria-hidden="true" size={12} /> Waiting to sync
              </span>
            )}
          </p>
          {line.note && <p className={styles.note}>“{line.note}”</p>}
        </li>
      ))}
    </ol>
  )
}
