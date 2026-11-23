import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
import { saveRecipient } from '../db/recipientsRepository.js'
import { createReport, getReport } from '../db/reportsRepository.js'
import { preparePhoto } from '../lib/compressImage.js'
import { signInAsEstates } from '../test/mockSupabase.js'
import App from './App.jsx'

// Compressing a photo needs a real canvas, which jsdom does not have.
vi.mock('../lib/compressImage.js', () => ({
  preparePhoto: vi.fn(async () => ({
    blob: new Blob(['full'], { type: 'image/jpeg' }),
    thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  })),
}))

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

async function createLightReport() {
  return createReport({
    title: 'Broken street light',
    category: 'lighting',
    lat: 55.8438,
    lng: -4.4299,
  })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  // A jsdom Blob does not survive the copy into fake-indexeddb, so a saved
  // photo comes back as a plain object that the real createObjectURL rejects.
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  delete URL.createObjectURL
  delete URL.revokeObjectURL
  delete navigator.share
  delete navigator.mediaDevices
})

describe('Mark resolved', () => {
  // Resolving is the Estates team's job.
  beforeEach(async () => {
    await signInAsEstates()
  })

  it('asks for an "after" photo instead of changing the status at once', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))

    const sheet = screen.getByRole('dialog', { name: 'Mark as resolved' })
    expect(within(sheet).getByLabelText('Upload an after photo')).toHaveAttribute('type', 'file')
    expect((await getReport(id)).status).toBe('new')
  })

  it('keeps the status when the sheet is cancelled', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await getReport(id)).status).toBe('new')
  })

  it('offers no way to resolve without an "after" photo', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))

    const sheet = screen.getByRole('dialog', { name: 'Mark as resolved' })
    expect(within(sheet).getByText(/An “after” photo is needed/)).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /without a photo/ })).toBeNull()
  })

  it('saves an uploaded photo as "after" and resolves the report', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.upload(
      screen.getByLabelText('Upload an after photo'),
      new File(['photo'], 'fixed.jpg', { type: 'image/jpeg' }),
    )
    // The sheet asks where the uploaded photo belongs before anything is saved.
    const noLocation = await screen.findByRole('button', { name: 'No location' })
    expect((await getReport(id)).status).toBe('new')
    await user.click(noLocation)

    await waitFor(async () => expect((await getReport(id)).status).toBe('resolved'))
    const photos = await db.photos.where('reportId').equals(id).toArray()
    expect(photos).toHaveLength(1)
    expect(photos[0]).toMatchObject({ kind: 'after', source: 'upload', lat: null, locationSource: null })
  })

  it('does not resolve when the sheet is cancelled at the location question', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.upload(
      screen.getByLabelText('Upload an after photo'),
      new File(['photo'], 'fixed.jpg', { type: 'image/jpeg' }),
    )
    await screen.findByRole('button', { name: 'No location' })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await getReport(id)).status).toBe('new')
    expect(await db.photos.count()).toBe(0)
  })

  it('does not resolve when the sheet is cancelled while the photo is still being prepared', async () => {
    const user = userEvent.setup()
    // The photo is "being compressed" until the test lets it finish.
    let finishPreparing
    preparePhoto.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPreparing = () => resolve({ blob: new Blob(['full']), thumb: new Blob(['thumb']) })
        }),
    )
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.upload(
      screen.getByLabelText('Upload an after photo'),
      new File(['photo'], 'fixed.jpg', { type: 'image/jpeg' }),
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await act(async () => finishPreparing())

    expect((await getReport(id)).status).toBe('new')
    expect(await db.photos.count()).toBe(0)
  })

  it('opens the evidence camera for the after photo', async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    })
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Resolve' }))
    await user.click(screen.getByRole('button', { name: 'Take the after photo' }))

    expect(screen.getByRole('dialog', { name: 'Evidence photo' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Mark as resolved' })).not.toBeInTheDocument()
  })

  it('"Take on" assigns the report to me and starts work, with one tap', async () => {
    const user = userEvent.setup()
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Take on' }))

    await waitFor(async () =>
      expect(await getReport(id)).toMatchObject({ status: 'in_progress', assignedTo: 'user-1' }),
    )
    expect(await screen.findByText(/Handled by Test Student/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take on' })).toBeNull()
  })
})

describe('Forward to contractor', () => {
  // Forwarding is an Estates action.
  beforeEach(async () => {
    await signInAsEstates()
  })

  it('links to Settings when the category has no recipient', async () => {
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    expect(await screen.findByText(/Nobody is set for Lighting reports yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose a recipient in Settings' })).toHaveAttribute(
      'href',
      '/settings',
    )
  })

  it('falls back to e-mail and text links when Web Share is missing', async () => {
    await saveRecipient('lighting', {
      name: 'Estates',
      email: 'estates@example.com',
      tel: '+441410000000',
    })
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    const mail = await screen.findByRole('link', { name: 'E-mail Estates' })
    expect(mail.getAttribute('href')).toMatch(/^mailto:estates@example\.com\?subject=/)
    expect(decodeURIComponent(mail.getAttribute('href'))).toContain('Category: Lighting')
    expect(screen.getByRole('link', { name: 'Text Estates' }).getAttribute('href')).toMatch(
      /^sms:\+441410000000\?&body=/,
    )
    expect(screen.queryByRole('button', { name: 'Forward' })).not.toBeInTheDocument()
    expect(screen.getByText(/cannot open the share sheet/)).toBeInTheDocument()
  })

  it('opens the share sheet with the report text and the map link', async () => {
    const user = userEvent.setup()
    const share = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Forward' }))

    expect(share).toHaveBeenCalledTimes(1)
    const data = share.mock.calls[0][0]
    expect(data.title).toBe('Campus FixIt: Broken street light')
    expect(data.text).toContain('Status: New')
    expect(data.text).toContain('https://www.google.com/maps?q=55.8438,-4.4299')
    expect(await screen.findByText(/handed to the app you chose/)).toBeInTheDocument()
  })

  it('says so when the share sheet is closed without sending', async () => {
    const user = userEvent.setup()
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(abort),
    })
    const id = await createLightReport()
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Forward' }))

    expect(await screen.findByText(/Sharing was cancelled/)).toBeInTheDocument()
  })
})
