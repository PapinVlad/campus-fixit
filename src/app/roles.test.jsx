import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport, takeOnReport } from '../db/reportsRepository.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

// The screens offer only what the server will accept (RLS + the update
// guard, migrations 0002 and 0006). The server still checks everything.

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
  // The signed-in user's profile as the device knows it: a reporter.
  await db.profiles.put({ id: 'user-1', email: 'student@studentmail.uws.ac.uk', fullName: 'Test Student', role: 'reporter' })
})

afterEach(() => {
  cleanup()
})

describe('What a reporter sees', () => {
  it('no Queue tab, and /queue sends them to the map', async () => {
    renderAt('/queue')

    expect(await screen.findByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Queue/ })).toBeNull()
  })

  it('can edit and delete their own new report; the status is display-only', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)

    expect(await screen.findByRole('link', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /In progress/ })).toBeDisabled()
    expect(screen.queryByRole('heading', { name: 'Estates actions' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Forward' })).toBeNull()
  })

  it('once Estates has taken it on: locked, and shows who handles it', async () => {
    await db.profiles.put({ id: 'estates-1', email: 'estates@uws.ac.uk', fullName: 'Sam Estates', role: 'estates' })
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await takeOnReport(id, 'estates-1')
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('Locked — Estates is handling this report')).toBeInTheDocument()
    expect(await screen.findByText(/Handled by Sam Estates/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('cannot edit a locked report even by typing the address', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await takeOnReport(id, 'estates-1')
    renderAt(`/reports/${id}/edit`)

    expect(
      await screen.findByRole('heading', { name: 'This report can no longer be edited' }),
    ).toBeInTheDocument()
  })

  it("cannot edit someone else's report", async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.reports.update(id, { reporterId: 'someone-else', onServer: true })
    renderAt(`/reports/${id}`)

    expect(await screen.findByText(/Reported by someone else/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
  })

  it('"My reports" on the list leaves out reports by other people', async () => {
    await createReport({ title: 'Mine', category: 'lighting' })
    const other = await createReport({ title: 'Theirs', category: 'lighting' })
    await db.reports.update(other, { reporterId: 'someone-else' })
    renderAt('/reports')
    await screen.findByText('Theirs')

    screen.getByRole('button', { name: 'My reports' }).click()

    await waitFor(() => expect(screen.queryByText('Theirs')).not.toBeInTheDocument())
    expect(screen.getByText('Mine')).toBeInTheDocument()
  })
})

describe('What Estates sees', () => {
  it('a Queue tab with the number of open reports', async () => {
    await signInAsEstates()
    await createReport({ title: 'A', category: 'lighting' })
    await createReport({ title: 'B', category: 'litter' })
    renderAt('/')

    expect(await screen.findByRole('link', { name: 'Queue, 2 open reports' })).toBeInTheDocument()
  })

  it('an empty Queue shows its empty state and no list', async () => {
    await signInAsEstates()
    renderAt('/queue')

    expect(await screen.findByRole('heading', { name: 'Nothing waiting.' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Open reports' })).toBeNull()
  })

  it('the actions instead of the edit buttons', async () => {
    await signInAsEstates()
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.reports.update(id, { reporterId: 'someone-else' })
    renderAt(`/reports/${id}`)

    expect(await screen.findByRole('button', { name: 'Take on' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as duplicate' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Forward to contractor' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
  })
})

describe('Sync results on the report', () => {
  it('shows "Not accepted" and the reason when the server refused a change', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.reports.update(id, { syncError: "You don't have permission to do this." })
    // Nothing left to send, so the sync does not clear the message.
    await db.outbox.clear()
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('Not accepted')).toBeInTheDocument()
    expect(screen.getByText(/You don't have permission to do this\./)).toBeInTheDocument()
  })

  it('shows a photo from the server as "downloading" until its file arrives', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.photos.add({ reportId: id, uuid: crypto.randomUUID(), kind: 'before', blob: null, needsDownload: true })
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('Photo downloading…')).toBeInTheDocument()
  })
})
