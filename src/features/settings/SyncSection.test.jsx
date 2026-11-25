import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db.js'
import { createReport } from '../../db/reportsRepository.js'
import { setSyncState } from '../../sync/outbox.js'
import { fakeServer } from '../../test/fakeSyncServer.js'
import AuthProvider from '../auth/AuthProvider.jsx'
import SyncSection from './SyncSection.jsx'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  cleanup()
})

function renderSection() {
  return render(
    <AuthProvider>
      <SyncSection />
    </AuthProvider>,
  )
}

describe('Settings → Sync', () => {
  it('says when nothing has been synced yet', async () => {
    renderSection()

    expect(await screen.findByText('Not synced yet')).toBeInTheDocument()
    expect(screen.getByText('Everything on this device is on the server.')).toBeInTheDocument()
  })

  it('shows the time of the last sync and what is still waiting', async () => {
    await setSyncState('lastSyncedAt', new Date().setHours(14, 2, 0, 0))
    await createReport({ title: 'Lamp out', category: 'lighting' })

    renderSection()

    expect(await screen.findByText('Last synced 14:02')).toBeInTheDocument()
    expect(screen.getByText('1 change waiting to be sent.')).toBeInTheDocument()
  })

  it('"Sync now" sends the waiting changes and updates the time', async () => {
    const user = userEvent.setup()
    await createReport({ title: 'Lamp out', category: 'lighting' })
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'Sync now' }))

    expect(await screen.findByText(/^Last synced \d\d:\d\d$/)).toBeInTheDocument()
    expect(await screen.findByText('Everything on this device is on the server.')).toBeInTheDocument()
    expect(fakeServer.reports.size).toBe(1)
  })

  it('shows why the last try failed and when it will try again', async () => {
    await setSyncState('lastError', 'Failed to fetch')
    await setSyncState('nextRetryAt', new Date().setHours(9, 30, 0, 0))

    renderSection()

    expect(
      await screen.findByText("Last try failed: Couldn't reach the server. Trying again at 09:30."),
    ).toBeInTheDocument()
  })
})
