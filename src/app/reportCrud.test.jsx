import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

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

afterEach(cleanup)

describe('Report CRUD through the UI', () => {
  it('shows the empty state when there are no reports', async () => {
    renderAt('/reports')

    expect(await screen.findByText(/No reports yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create the first report' })).toBeInTheDocument()
  })

  it('does not save a report without a category and a title', async () => {
    const user = userEvent.setup()
    renderAt('/capture')

    await user.click(await screen.findByRole('button', { name: 'Save report' }))

    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(screen.getByText('Enter a short title.')).toBeInTheDocument()
    expect(await db.reports.count()).toBe(0)
  })

  it('creates a report from the form and opens its detail screen', async () => {
    const user = userEvent.setup()
    renderAt('/capture')

    await user.selectOptions(await screen.findByLabelText('Category'), 'lighting')
    await user.type(screen.getByLabelText('Title'), 'Broken street light')
    await user.type(screen.getByLabelText('Description (optional)'), 'Car park B')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByRole('heading', { name: 'Broken street light' })).toBeInTheDocument()
    expect(screen.getByText('Car park B')).toBeInTheDocument()
    expect(await db.reports.count()).toBe(1)
  })

  it('lists reports and filters them by status and search text', async () => {
    const user = userEvent.setup()
    await createReport({ title: 'Broken street light', category: 'lighting' })
    await createReport({ title: 'Overflowing bin', category: 'litter' })
    renderAt('/reports')

    expect(await screen.findByRole('heading', { name: 'Broken street light' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Overflowing bin' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search reports'), 'bin')
    expect(await screen.findByRole('heading', { name: 'Overflowing bin' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Broken street light' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Resolved' }))
    expect(await screen.findByText('No reports match these filters.')).toBeInTheDocument()
  })

  it('changes the status from the detail screen', async () => {
    // Only the Estates team may change a status ("Take on").
    await signInAsEstates()
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Take on' }))

    // The screen is not told about the change: useLiveQuery notices the write.
    const stepper = screen.getByRole('list', { name: 'Report status' })
    await waitFor(() =>
      expect(within(stepper).getByRole('button', { current: 'step' })).toHaveTextContent(
        'In progress',
      ),
    )
    expect((await db.reports.get(id)).status).toBe('in_progress')
  })

  it('edits a report', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)

    const title = await screen.findByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'Street light flickering')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(
      await screen.findByRole('heading', { name: 'Street light flickering' }),
    ).toBeInTheDocument()
    expect((await db.reports.get(id)).title).toBe('Street light flickering')
  })

  it('deletes a report after confirmation and returns to the list', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText(/No reports yet/)).toBeInTheDocument()
    expect(await db.reports.get(id)).toBeUndefined()
  })
})
