import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { fakeServer } from '../test/fakeSyncServer.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

// navigator.onLine is read-only, so the test replaces the property.
function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

function goOffline() {
  setOnLine(false)
  act(() => window.dispatchEvent(new Event('offline')))
}

function goOnline() {
  setOnLine(true)
  act(() => window.dispatchEvent(new Event('online')))
}

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  cleanup()
  delete navigator.onLine // back to jsdom's own value (true)
})

describe('Offline queue', () => {
  it('shows no banner while online', () => {
    renderAt('/reports')

    expect(screen.queryByText(/Offline/)).not.toBeInTheDocument()
  })

  it('shows the banner while offline and hides it when the connection returns', () => {
    renderAt('/reports')

    goOffline()
    expect(screen.getByText(/Offline\. Reports are saved on this device/)).toBeInTheDocument()

    goOnline()
    expect(screen.queryByText(/Offline\./)).not.toBeInTheDocument()
  })

  it('shows the banner on the full-screen capture route too', () => {
    setOnLine(false)
    renderAt('/capture')

    expect(screen.getByText(/Offline\./)).toBeInTheDocument()
  })

  it('saves a report made offline as "Waiting to sync"', async () => {
    const user = userEvent.setup()
    setOnLine(false)
    renderAt('/capture')

    await user.selectOptions(await screen.findByLabelText('Category'), 'lighting')
    await user.type(screen.getByLabelText('Title'), 'Broken street light')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByText('Waiting to sync')).toBeInTheDocument()
    expect((await db.reports.toArray())[0].syncStatus).toBe('pending')
  })

  it('saves a report made online as "Sent" once the server confirms it', async () => {
    const user = userEvent.setup()
    renderAt('/capture')

    await user.selectOptions(await screen.findByLabelText('Category'), 'lighting')
    await user.type(screen.getByLabelText('Title'), 'Broken street light')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByText('Sent')).toBeInTheDocument()
  })

  it('puts a sent report back in the queue when its status is changed offline', async () => {
    await signInAsEstates()
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}`)
    expect(await screen.findByText('Sent')).toBeInTheDocument()

    goOffline()
    await user.click(screen.getByRole('button', { name: 'Take on' }))

    // The device shows the step at once, and that it is not confirmed yet:
    // the badge and a "Waiting to sync" line in the history.
    await waitFor(() => expect(screen.getAllByText('Waiting to sync')).toHaveLength(2))
    expect((await db.reports.get(id)).syncStatus).toBe('pending')

    goOnline()
    expect(await screen.findByText('Back online. 1 report sent.')).toBeInTheDocument()
    expect(await screen.findByText('Sent')).toBeInTheDocument()
    // The server's history line (written by its trigger) replaces the waiting one.
    expect(await screen.findByText('New → In progress')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Waiting to sync')).not.toBeInTheDocument())
    const { uuid } = await db.reports.get(id)
    expect(fakeServer.events.filter((event) => event.report_id === uuid).map((event) => event.to_status)).toEqual(['new', 'in_progress'])
  })

  it('puts a sent report back in the queue when it is edited offline', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)
    const title = await screen.findByLabelText('Title')

    goOffline()
    await user.clear(title)
    await user.type(title, 'Street light flickering')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { name: 'Street light flickering' })).toBeInTheDocument()
    expect(screen.getByText('Waiting to sync')).toBeInTheDocument()
  })

  it('flips the badge to "Sent" and says so when the connection returns', async () => {
    setOnLine(false)
    await createReport({ title: 'Broken street light', category: 'lighting' })
    await createReport({ title: 'Overflowing bin', category: 'litter' })
    renderAt('/reports')
    expect(await screen.findAllByText('Waiting to sync')).toHaveLength(2)

    goOnline()

    expect(await screen.findByText('Back online. 2 reports sent.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Sent')).toHaveLength(2))
    expect(screen.queryByText('Waiting to sync')).not.toBeInTheDocument()
  })

  it('sends reports left over from an earlier offline session when the app starts online', async () => {
    await createReport({ title: 'Broken street light', category: 'lighting' })

    renderAt('/reports')

    expect(await screen.findByText('Back online. 1 report sent.')).toBeInTheDocument()
    expect(await screen.findByText('Sent')).toBeInTheDocument()
  })
})
