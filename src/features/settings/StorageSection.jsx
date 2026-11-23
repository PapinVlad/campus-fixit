import { Download, ShieldCheck, Upload } from 'lucide-react'
import { useState } from 'react'
import { exportBackup, importBackup } from '../../db/backupRepository.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useStorageStatus } from '../../hooks/useStorageStatus.js'
import { backupFileName, downloadJson } from '../../lib/backup.js'
import { formatBytes } from '../../lib/storage.js'
import controls from '../../styles/controls.module.css'
import styles from './StorageSection.module.css'

function count(number, noun) {
  return `${number} ${noun}${number === 1 ? '' : 's'}`
}

// "Your data" in Settings: is the storage protected, how much is used, and
// a backup file as the safety net (export) with the way back (import).
export default function StorageSection() {
  const storage = useStorageStatus()
  // Imported reports become the signed-in user's (null outside AuthProvider).
  const userId = useAuth()?.user?.id ?? null
  // What the last export / import did: { kind: 'idle' | 'working' | 'done' | 'error', text }
  const [backup, setBackup] = useState({ kind: 'idle', text: '' })

  async function handleExport() {
    setBackup({ kind: 'working', text: 'Preparing the backup…' })
    try {
      const data = await exportBackup()
      downloadJson(backupFileName(), data)
      setBackup({
        kind: 'done',
        text: `Backup saved: ${count(data.reports.length, 'report')}, ${count(data.photos.length, 'photo')}.`,
      })
    } catch {
      setBackup({ kind: 'error', text: 'The backup could not be made.' })
    }
  }

  async function handleImport(event) {
    const file = event.target.files[0]
    // Clear the input so the same file can be picked again.
    event.target.value = ''
    if (!file) return

    setBackup({ kind: 'working', text: 'Importing…' })
    try {
      const result = await importBackup(JSON.parse(await file.text()), { userId })
      setBackup({
        kind: 'done',
        text: `Import finished: ${result.added} added, ${result.updated} updated, ${result.skipped} unchanged.`,
      })
      storage.refresh()
    } catch {
      // Not JSON, not our format, or the device is out of storage.
      // importBackup() is one transaction, so nothing was half-imported.
      setBackup({
        kind: 'error',
        text: 'That file could not be imported. Choose a Campus FixIt backup (.json).',
      })
    }
  }

  const working = backup.kind === 'working'

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading}>Your data</h2>
      <p className={styles.intro}>
        Reports and photos are kept on this device and sent to the server when you are online. A
        backup file is a second copy that you keep yourself; imported reports become yours.
      </p>

      {storage.status === 'unsupported' && (
        <p className={styles.status}>
          This browser cannot say how its storage is protected. Keep a backup file.
        </p>
      )}

      {storage.status === 'ready' && (
        <div className={styles.status}>
          {storage.persisted ? (
            <p className={styles.protected}>
              <ShieldCheck aria-hidden="true" size={20} />
              Storage: protected. The browser will not clear it on its own.
            </p>
          ) : (
            <>
              <p>
                Storage: not protected. The browser may clear it if the device runs out of space.
              </p>
              <button type="button" className={controls.button} onClick={storage.requestPersist}>
                Protect my data
              </button>
              <p className={styles.intro}>
                Chrome decides this itself; installing the app makes it more likely.
              </p>
            </>
          )}
          {storage.usage !== null && storage.quota !== null && (
            <p>
              Using {formatBytes(storage.usage)} of {formatBytes(storage.quota)}.
            </p>
          )}
        </div>
      )}

      <div className={styles.actions}>
        <button type="button" className={controls.button} onClick={handleExport} disabled={working}>
          <Download aria-hidden="true" size={20} />
          Export backup
        </button>

        <input
          id="backup-import"
          type="file"
          accept="application/json,.json"
          className={`visually-hidden ${styles.fileInput}`}
          onChange={handleImport}
          disabled={working}
        />
        <label htmlFor="backup-import" className={`${controls.button} ${styles.fileLabel}`}>
          <Upload aria-hidden="true" size={20} />
          Import backup
        </label>
      </div>

      <p className={styles.intro}>
        Import adds the reports from the file and never deletes anything. If a report exists in
        both, the newer version is kept.
      </p>

      {backup.kind === 'error' ? (
        <p className={controls.error} role="alert">
          {backup.text}
        </p>
      ) : (
        <p role="status">{backup.text}</p>
      )}
    </section>
  )
}
