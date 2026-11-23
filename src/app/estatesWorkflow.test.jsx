import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
import { createReport, getReport, resolveReport } from '../db/reportsRepository.js'
import { sortQueue } from '../lib/queue.js'
import { whenSyncIdle } from '../sync/syncEngine.js'
import { fakeServer, refusal } from '../test/fakeSyncServer.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

// The compression needs a canvas, which jsdom does not have.
vi.mock('../lib/compressImage.js', () => ({
  preparePhoto: vi.fn(async () => ({ blob: new Blob(['full']), thumb: new Blob(['thumb']) })),
  compressImage: vi.fn(async (blob) => blob),
}))

const HERE = { lat: 55.8438, lng: -4.4299, accuracy: 5 }
const afterPhoto = () => ({ blob: new Blob(['after']), thumb: new Blob(['t']), source: 'camera' })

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
  await signInAsEstates()
  // A jsdom Blob comes back from fake-indexeddb as a plain object, which the
  // real createObjectURL rejects.
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  delete navigator.geolocation
  delete URL.createObjectURL
  delete URL.revokeObjectURL
})

describe('Queue', () => {
  it('lists open reports, the longest waiting first, without resolved ones', async () => {
    const newer = await createReport({ title: 'Newer', category: 'lighting' })
    const older = await createReport({ title: 'Older', category: 'litter' })
    await db.reports.update(older, { createdAt: 1000 })
    await db.reports.update(newer, { createdAt: 2000 })
    const done = await createReport({ title: 'Done', category: 'paths' })
    await resolveReport(done, afterPhoto())
    renderAt('/queue')

    const list = await screen.findByRole('list', { name: 'Open reports' })
    await waitFor(() =>
      expect(within(list).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Older', 'Newer']),
    )
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    await createReport({ title: 'Waiting', category: 'lighting' })
    const started = await createReport({ title: 'Started', category: 'lighting' })
    const { takeOnReport } = await import('../db/reportsRepository.js')
    await takeOnReport(started, 'user-1')
    renderAt('/queue')
    await screen.findByText('Waiting')

    await user.click(screen.getByRole('button', { name: 'In progress' }))

    await waitFor(() => expect(screen.queryByText('Waiting')).not.toBeInTheDocument())
    expect(screen.getByText('Started')).toBeInTheDocument()
  })

  it('"Nearest first" asks for the position on the tap and sorts by distance', async () => {
    const user = userEvent.setup()
    const getCurrentPosition = vi.fn((onSuccess) =>
      onSuccess({ coords: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 5 }, timestamp: Date.now() }),
    )
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition, watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
    })
    const far = await createReport({ title: 'Far', category: 'lighting', ...HERE, lat: 55.846 })
    const near = await createReport({ title: 'Near', category: 'lighting', ...HERE, lat: 55.8439 })
    await db.reports.update(far, { createdAt: 1000 })
    await db.reports.update(near, { createdAt: 2000 })
    renderAt('/queue')
    await screen.findByText('Far')
    expect(getCurrentPosition).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Nearest first' }))

    const list = screen.getByRole('list', { name: 'Open reports' })
    await waitFor(() =>
      expect(within(list).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Near', 'Far']),
    )
    expect(screen.getByText('11 m away')).toBeInTheDocument()
  })

  it('sortQueue puts reports without a location last', () => {
    const items = sortQueue(
      [
        { id: 1, createdAt: 1, lat: null, lng: null },
        { id: 2, createdAt: 2, ...HERE },
      ],
      HERE,
    )
    expect(items.map(({ report }) => report.id)).toEqual([2, 1])
  })
})

describe('Resolve', () => {
  it('with an uploaded "after" photo: resolved, photo first, history line on the server', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.upload(
      screen.getByLabelText('Upload an after photo'),
      new File(['photo'], 'fixed.jpg', { type: 'image/jpeg' }),
    )
    await user.click(await screen.findByRole('button', { name: 'No location' }))

    await waitFor(async () => expect((await getReport(id)).status).toBe('resolved'))
    const { uuid } = await getReport(id)
    await waitFor(() => expect(fakeServer.reports.get(uuid)?.status).toBe('resolved'))
    expect(fakeServer.calls.indexOf('insertPhotoRow')).toBeLessThan(
      fakeServer.calls.indexOf('compareAndSetStatus'),
    )
    expect(fakeServer.events.at(-1)).toMatchObject({ report_id: uuid, from_status: 'new', to_status: 'resolved', changed_by: 'user-1' })
    expect(fakeServer.reports.get(uuid).resolved_by).toBe('user-1')
  })

  it('the server refuses a resolve without an "after" photo, and the device rolls back', async () => {
    const { setStatus } = await import('../db/reportsRepository.js')
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)
    await screen.findByText('Sent')

    // As if a request skipped the app's check.
    await act(() => setStatus(id, 'resolved'))

    expect(await screen.findByText(/An "after" photo is needed to resolve a report\./)).toBeInTheDocument()
    await waitFor(async () => expect((await getReport(id)).status).toBe('new'))
  })
})

describe('Mark as duplicate', () => {
  it('lists open reports of the same category within 50 m with their distance, then closes this one', async () => {
    const user = userEvent.setup()
    const original = await createReport({ title: 'Lamp by the library', category: 'lighting', ...HERE })
    await createReport({ title: 'Too far', category: 'lighting', ...HERE, lat: 55.8446 })
    await createReport({ title: 'Other kind', category: 'litter', ...HERE })
    const copy = await createReport({ title: 'Lamp out again', category: 'lighting', ...HERE, lat: 55.8439 })
    renderAt(`/reports/${copy}`)

    await user.click(await screen.findByRole('button', { name: 'Mark as duplicate' }))

    const sheet = screen.getByRole('dialog', { name: 'Mark as duplicate' })
    const options = await within(sheet).findAllByRole('button', { name: /m away/ })
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Lamp by the library')
    expect(options[0]).toHaveTextContent('11 m away')

    await user.click(options[0])

    const { uuid } = await getReport(original)
    await waitFor(async () =>
      expect(await getReport(copy)).toMatchObject({ status: 'resolved', duplicateOf: uuid }),
    )
    const link = await screen.findByRole('link', { name: 'view original' })
    expect(link).toHaveAttribute('href', `/reports/${original}`)
    // Duplicates close without a photo, also on the server.
    const copyUuid = (await getReport(copy)).uuid
    await waitFor(() => expect(fakeServer.reports.get(copyUuid)?.duplicate_of).toBe(uuid))
  })
})

describe('Reopen', () => {
  it('needs a note, which ends up in the history', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    await resolveReport(id, afterPhoto(), 'user-1')
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Reopen' }))
    const sheet = screen.getByRole('dialog', { name: 'Reopen report' })
    await user.click(within(sheet).getByRole('button', { name: 'Reopen' }))
    expect(within(sheet).getByText('Say why the report is reopened.')).toBeInTheDocument()

    await user.type(within(sheet).getByLabelText('Why is it reopened?'), 'Flickering again')
    await user.click(within(sheet).getByRole('button', { name: 'Reopen' }))

    await waitFor(async () => expect((await getReport(id)).status).toBe('in_progress'))
    expect(await screen.findByText('“Flickering again”')).toBeInTheDocument()
    await whenSyncIdle()
    const { uuid } = await getReport(id)
    await waitFor(() =>
      expect(fakeServer.events.at(-1)).toMatchObject({ report_id: uuid, to_status: 'in_progress', note: 'Flickering again' }),
    )
  })
})

describe('Refused by the server', () => {
  it('"You don\'t have permission to do this." and the local change is undone', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Lamp out', category: 'lighting' })
    renderAt(`/reports/${id}`)
    await screen.findByText('Sent')
    // e.g. the role was taken away on the server after the device cached it.
    fakeServer.failNext('compareAndSetStatus', refusal())

    await user.click(screen.getByRole('button', { name: 'Take on' }))

    expect(await screen.findByText(/You don't have permission to do this\./)).toBeInTheDocument()
    await waitFor(async () => expect(await getReport(id)).toMatchObject({ status: 'new', assignedTo: null }))
    expect(screen.getByText('Not accepted')).toBeInTheDocument()
  })
})
