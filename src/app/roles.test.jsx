import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport, setStatus } from '../db/reportsRepository.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

// The screens offer only what the server will accept (RLS, migration 0002).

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
})

describe('What a reporter sees', () => {
  it('can edit and delete their own new report, but not change its status', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)

    expect(await screen.findByRole('link', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /In progress/ })).toBeDisabled()
    expect(screen.getByText(/Only the Estates team changes the status/)).toBeInTheDocument()
  })

  it("cannot edit someone else's report", async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.reports.update(id, { reporterId: 'someone-else', onServer: true })
    renderAt(`/reports/${id}`)

    expect(await screen.findByText(/Reported by someone else/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('cannot edit their own report once work has started, even by typing the address', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await setStatus(id, 'in_progress')
    renderAt(`/reports/${id}/edit`)

    expect(
      await screen.findByRole('heading', { name: 'This report can no longer be edited' }),
    ).toBeInTheDocument()
  })
})

describe('What Estates sees', () => {
  it('can change the status', async () => {
    signInAsEstates()
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)

    expect(await screen.findByRole('button', { name: /In progress/ })).toBeEnabled()
    expect(screen.queryByText(/Only the Estates team changes the status/)).toBeNull()
  })
})

describe('Sync results on the report', () => {
  it('shows "Not accepted" and the reason when the server refused a change', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.reports.update(id, { syncError: 'Only the Estates team can change the status.' })
    // Nothing left to send, so the sync does not clear the message.
    await db.outbox.clear()
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('Not accepted')).toBeInTheDocument()
    expect(screen.getByText(/Only the Estates team can change the status\./)).toBeInTheDocument()
  })

  it('shows a photo from the server as "downloading" until its file arrives', async () => {
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await db.photos.add({ reportId: id, uuid: crypto.randomUUID(), kind: 'before', blob: null, needsDownload: true })
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('Photo downloading…')).toBeInTheDocument()
  })
})
