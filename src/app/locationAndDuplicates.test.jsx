import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
import { createReport, getReport, resolveReport } from '../db/reportsRepository.js'
import App from './App.jsx'

// jsdom has no camera API, so /capture starts at the form: these tests are
// about what happens to the location there and on Save.

const PAISLEY = { coords: { latitude: 55.8438, longitude: -4.4299, accuracy: 8 } }

function mockGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition, watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  })
}

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

async function fillForm(user, { category = 'lighting', title = 'Lamp is out' } = {}) {
  // Categories are radio tiles; the value is the category id.
  const tiles = await screen.findByRole('group', { name: 'Category' })
  await user.click(tiles.querySelector(`input[value="${category}"]`))
  await user.type(screen.getByLabelText('Title'), title)
}

// In the open "Set the location on the map" sheet: tap the (real Leaflet)
// map, then confirm. jsdom's map has no size, so the tap lands on its centre.
async function tapMapAndConfirm(user) {
  const picker = screen.getByRole('dialog', { name: 'Set the location on the map' })
  await user.click(picker.querySelector('.leaflet-container'))
  await user.click(within(picker).getByRole('button', { name: 'Use this point' }))
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  // Leaflet calls window.scrollTo when the map is focused; jsdom only logs
  // "not implemented" for it.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete navigator.geolocation
})

describe('Possible duplicates', () => {
  // An open lighting report about 11 m north of where the user stands.
  async function createNearbyLight() {
    return createReport({
      title: 'Broken street light',
      category: 'lighting',
      lat: 55.8439,
      lng: -4.4299,
      accuracy: 8,
    })
  }

  async function startSimilarReport(user, options) {
    mockGeolocation((onSuccess) => onSuccess(PAISLEY))
    renderAt('/capture')
    await fillForm(user, options)
    await user.click(screen.getByRole('button', { name: 'Add my location' }))
    await screen.findByText('55.84380, -4.42990 (±8 m)')
    await user.click(screen.getByRole('button', { name: 'Save report' }))
  }

  it('warns before saving a second report of the same category close by', async () => {
    const user = userEvent.setup()
    await createNearbyLight()

    await startSimilarReport(user)

    const sheet = await screen.findByRole('dialog', { name: 'Already reported?' })
    expect(within(sheet).getByText('Possible duplicate, 11 m away:')).toBeInTheDocument()
    expect(within(sheet).getByText('Broken street light')).toBeInTheDocument()
    // Nothing is saved until the user decides.
    expect(await db.reports.count()).toBe(1)
  })

  it('"View" opens the existing report and does not save the new one', async () => {
    const user = userEvent.setup()
    const existingId = await createNearbyLight()
    await startSimilarReport(user)
    const sheet = await screen.findByRole('dialog', { name: 'Already reported?' })

    const view = within(sheet).getByRole('link', { name: 'View' })
    expect(view).toHaveAttribute('href', `/reports/${existingId}`)
    await user.click(view)

    expect(await screen.findByRole('heading', { name: 'Broken street light' })).toBeInTheDocument()
    expect(await db.reports.count()).toBe(1)
  })

  it('"Report anyway" saves the new report', async () => {
    const user = userEvent.setup()
    await createNearbyLight()
    await startSimilarReport(user)
    const sheet = await screen.findByRole('dialog', { name: 'Already reported?' })

    await user.click(within(sheet).getByRole('button', { name: 'Report anyway' }))

    expect(await screen.findByRole('heading', { name: 'Lamp is out' })).toBeInTheDocument()
    expect(await db.reports.count()).toBe(2)
  })

  it('"Back to the form" keeps what was typed and the Save button working', async () => {
    const user = userEvent.setup()
    await createNearbyLight()
    await startSimilarReport(user)
    const sheet = await screen.findByRole('dialog', { name: 'Already reported?' })

    await user.click(within(sheet).getByRole('button', { name: 'Back to the form' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Lamp is out')
    expect(screen.getByRole('button', { name: 'Save report' })).toBeEnabled()
    expect(await db.reports.count()).toBe(1)
  })

  it('does not warn for another category', async () => {
    const user = userEvent.setup()
    await createNearbyLight()

    await startSimilarReport(user, { category: 'litter', title: 'Overflowing bin' })

    expect(await screen.findByRole('heading', { name: 'Overflowing bin' })).toBeInTheDocument()
    expect(await db.reports.count()).toBe(2)
  })

  it('does not warn when the nearby report is already resolved', async () => {
    const user = userEvent.setup()
    const id = await createNearbyLight()
    // Through the repository, with its required "after" photo: a direct
    // Dexie write would be undone by the next sync.
    await resolveReport(id, { blob: new Blob(['after']), thumb: new Blob(['t']), source: 'camera' })

    await startSimilarReport(user)

    expect(await screen.findByRole('heading', { name: 'Lamp is out' })).toBeInTheDocument()
  })

  it('cannot compare, and does not warn, when the new report has no location', async () => {
    const user = userEvent.setup()
    await createNearbyLight()
    renderAt('/capture')
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByRole('heading', { name: 'Lamp is out' })).toBeInTheDocument()
  })
})

describe('Location set on the map', () => {
  it('saves a new report without GPS at the tapped point, marked as manual', async () => {
    const user = userEvent.setup()
    renderAt('/capture')
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: 'Set on map' }))
    await tapMapAndConfirm(user)
    // The form shows the choice straight away.
    expect(await screen.findByText(/· Location set manually$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    // The detail screen says where the location came from, with no "±".
    await screen.findByRole('heading', { name: 'Lamp is out' })
    expect(screen.getByText(/· Location set manually$/)).toBeInTheDocument()
    expect(screen.queryByText(/±/)).not.toBeInTheDocument()
    const [report] = await db.reports.toArray()
    expect(report).toMatchObject({ locationSource: 'manual', accuracy: null })
    expect(report.lat).toBeCloseTo(55.8438, 3)
    expect(report.lng).toBeCloseTo(-4.4299, 3)
  })

  it('adds a location to an existing report without one from the edit form', async () => {
    const user = userEvent.setup()
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)
    await screen.findByLabelText('Title')

    await user.click(screen.getByRole('button', { name: 'Set on map' }))
    await tapMapAndConfirm(user)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    // Back on the detail screen (it has the status stepper, the form does not).
    await screen.findByRole('heading', { name: 'Status' })
    expect(screen.getByText(/· Location set manually$/)).toBeInTheDocument()
    expect(await getReport(id)).toMatchObject({ locationSource: 'manual', accuracy: null })
  })

  it('leaves the location alone when an edit does not touch it', async () => {
    const user = userEvent.setup()
    const id = await createReport({
      title: 'Broken street light',
      category: 'lighting',
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
    })
    renderAt(`/reports/${id}/edit`)
    const title = await screen.findByLabelText('Title')
    // A measured GPS location cannot be replaced by a guess.
    expect(screen.queryByRole('button', { name: 'Set on map' })).not.toBeInTheDocument()

    await user.type(title, ' again')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await screen.findByRole('heading', { name: 'Broken street light again' })
    expect(await getReport(id)).toMatchObject({
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
      locationSource: 'gps',
    })
  })

  it('shows a GPS location with its accuracy on the detail screen', async () => {
    const id = await createReport({
      title: 'Broken street light',
      category: 'lighting',
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
    })
    renderAt(`/reports/${id}`)

    expect(await screen.findByText('55.84370, -4.42990 (±8 m)')).toBeInTheDocument()
    expect(screen.queryByText(/Location set manually/)).not.toBeInTheDocument()
  })
})

describe('Skipping the camera', () => {
  it('does not read the position by itself, even when location is already allowed', async () => {
    const user = userEvent.setup()
    const getCurrentPosition = vi.fn((onSuccess) => onSuccess(PAISLEY))
    mockGeolocation(getCurrentPosition)
    renderAt('/capture')
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await screen.findByRole('heading', { name: 'Lamp is out' })
    await waitFor(async () => expect(await db.reports.count()).toBe(1))
    expect(getCurrentPosition).not.toHaveBeenCalled()
    expect((await db.reports.toArray())[0]).toMatchObject({ lat: null, locationSource: null })
  })
})
