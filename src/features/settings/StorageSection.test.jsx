import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db.js'
import { createReport } from '../../db/reportsRepository.js'
import StorageSection from './StorageSection.jsx'

// A stand-in for navigator.storage (jsdom has none).
function mockStorage({ persisted = false, grant = true } = {}) {
  let isPersisted = persisted
  const storage = {
    persisted: vi.fn(async () => isPersisted),
    persist: vi.fn(async () => {
      isPersisted = grant
      return grant
    }),
    estimate: vi.fn(async () => ({ usage: 3355443, quota: 1.5 * 1024 ** 3 })),
  }
  Object.defineProperty(navigator, 'storage', { configurable: true, value: storage })
  return storage
}

function backupFile(data) {
  return new File([JSON.stringify(data)], 'backup.json', { type: 'application/json' })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete navigator.storage
  delete URL.createObjectURL
  delete URL.revokeObjectURL
})

describe('Settings: storage', () => {
  it('says so when the browser cannot report on its storage', async () => {
    render(<StorageSection />)

    expect(await screen.findByText(/cannot say how its storage is protected/)).toBeInTheDocument()
    // The backup still works without the Storage API.
    expect(screen.getByRole('button', { name: 'Export backup' })).toBeInTheDocument()
  })

  it('shows protected storage and how much is used', async () => {
    mockStorage({ persisted: true })

    render(<StorageSection />)

    expect(await screen.findByText(/Storage: protected/)).toBeInTheDocument()
    expect(screen.getByText('Using 3.2 MB of 1.5 GB.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Protect my data' })).not.toBeInTheDocument()
  })

  it('offers "Protect my data" when storage is not protected, and shows the answer', async () => {
    const user = userEvent.setup()
    const storage = mockStorage({ persisted: false, grant: true })
    render(<StorageSection />)
    expect(await screen.findByText(/Storage: not protected/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Protect my data' }))

    expect(await screen.findByText(/Storage: protected/)).toBeInTheDocument()
    expect(storage.persist).toHaveBeenCalledTimes(1)
  })

  it('stays "not protected" when the browser refuses', async () => {
    const user = userEvent.setup()
    mockStorage({ persisted: false, grant: false })
    render(<StorageSection />)

    await user.click(await screen.findByRole('button', { name: 'Protect my data' }))

    expect(await screen.findByText(/Storage: not protected/)).toBeInTheDocument()
  })
})

describe('Settings: backup', () => {
  it('exports every report into a dated JSON file', async () => {
    const user = userEvent.setup()
    await createReport({ title: 'Broken street light', category: 'lighting' })
    await createReport({ title: 'Overflowing bin', category: 'litter' })
    // The download is a link to a Blob that the code clicks.
    let savedBlob
    let savedName
    URL.createObjectURL = vi.fn((blob) => {
      savedBlob = blob
      return 'blob:backup'
    })
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      savedName = this.download
    })
    render(<StorageSection />)

    await user.click(screen.getByRole('button', { name: 'Export backup' }))

    expect(await screen.findByText('Backup saved: 2 reports, 0 photos.')).toBeInTheDocument()
    expect(savedName).toMatch(/^campus-fixit-backup-\d{4}-\d{2}-\d{2}\.json$/)
    const backup = JSON.parse(await savedBlob.text())
    expect(backup.app).toBe('campus-fixit')
    expect(backup.reports.map((report) => report.title)).toEqual([
      'Broken street light',
      'Overflowing bin',
    ])
  })

  it('imports a backup file and says what it did', async () => {
    const user = userEvent.setup()
    const existingId = await createReport({ title: 'Broken street light', category: 'lighting' })
    const existing = await db.reports.get(existingId)
    render(<StorageSection />)

    await user.upload(
      screen.getByLabelText('Import backup'),
      backupFile({
        app: 'campus-fixit',
        version: 1,
        reports: [
          existing,
          // Another report: its own id, uuid and creation time.
          { ...existing, id: 50, uuid: crypto.randomUUID(), createdAt: existing.createdAt + 1, title: 'From the backup' },
        ],
        photos: [],
      }),
    )

    expect(
      await screen.findByText('Import finished: 1 added, 0 updated, 1 unchanged.'),
    ).toBeInTheDocument()
    // Added as a new report of this user: the file's id is not kept.
    expect(await db.reports.filter((report) => report.title === 'From the backup').count()).toBe(1)
  })

  it('refuses a file that is not a backup and changes nothing', async () => {
    const user = userEvent.setup()
    await createReport({ title: 'Broken street light', category: 'lighting' })
    render(<StorageSection />)

    await user.upload(screen.getByLabelText('Import backup'), backupFile({ some: 'thing else' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be imported/)
    await waitFor(async () => expect(await db.reports.count()).toBe(1))
  })

  it('refuses a file that is not JSON', async () => {
    const user = userEvent.setup()
    render(<StorageSection />)

    await user.upload(
      screen.getByLabelText('Import backup'),
      new File(['not json at all'], 'notes.json', { type: 'application/json' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be imported/)
  })
})
