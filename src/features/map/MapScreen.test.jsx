import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db.js'
import { createReport } from '../../db/reportsRepository.js'
import { mockPermissions, removeMockPermissions } from '../../test/mockPermissions.js'
import MapScreen from './MapScreen.jsx'

// Leaflet itself runs in jsdom (without tiles or sizes), so these tests use
// the real map: pins are real Leaflet markers in the document.

const PAISLEY = { coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }

function mockGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition, watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  })
}

function renderMap() {
  return render(
    <MemoryRouter>
      <MapScreen />
    </MemoryRouter>,
  )
}

// A camera report: the compass was north-referenced, so it gets a view cone.
const light = {
  title: 'Broken street light',
  category: 'lighting',
  lat: 55.8438,
  lng: -4.4299,
  accuracy: 8,
  heading: 47,
  headingAbsolute: true,
}
const bin = { title: 'Overflowing bin', category: 'litter', lat: 55.8441, lng: -4.4305 }

beforeEach(async () => {
  await db.delete()
  await db.open()
  // Leaflet calls window.scrollTo when the map is focused; jsdom only logs
  // "not implemented" for it.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

// navigator.onLine is read-only, so the test replaces the property.
function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

// Leaflet asks for map pictures as <img> elements. jsdom never loads them,
// so the test reports the failure the browser would report offline.
function failTile(container) {
  fireEvent.error(container.querySelector('img.leaflet-tile'))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete navigator.onLine // back to jsdom's own value (true)
  delete navigator.geolocation
  removeMockPermissions()
})

describe('Map screen', () => {
  it('shows the map with the OpenStreetMap attribution', () => {
    renderMap()

    expect(screen.getByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toBeInTheDocument()
  })

  it('draws a pin for each report with a location', async () => {
    await createReport(light)
    await createReport(bin)
    await createReport({ title: 'No location', category: 'other' })
    renderMap()

    // Not synced yet, so they count as the user's own ("your report").
    expect(
      await screen.findByTitle('Broken street light (Lighting, New, your report)'),
    ).toBeInTheDocument()
    expect(
      screen.getByTitle('Overflowing bin (Litter & fly-tipping, New, your report)'),
    ).toBeInTheDocument()
    expect(screen.queryByTitle(/No location/)).not.toBeInTheDocument()
    expect(screen.getByText('1 report has no location and is not on the map.')).toBeInTheDocument()
  })

  it('colours the pin by category and outlines it by status', async () => {
    const id = await createReport(light)
    await db.reports.update(id, { status: 'in_progress' })
    renderMap()

    const marker = await screen.findByTitle('Broken street light (Lighting, In progress, your report)')
    const pin = marker.querySelector('[data-category]')
    expect(pin).toHaveAttribute('data-category', 'lighting')
    expect(pin).toHaveAttribute('data-status', 'in_progress')
    expect(pin).toHaveAttribute('data-mine', 'true')
  })

  it("rings only the user's own reports", async () => {
    const id = await createReport(light)
    await db.reports.update(id, { reporterId: 'someone-else' })
    renderMap()

    const marker = await screen.findByTitle('Broken street light (Lighting, New)')
    expect(marker.querySelector('[data-category]')).toHaveAttribute('data-mine', 'false')
  })

  it('draws a view cone only for a report with a heading', async () => {
    await createReport(light)
    await createReport(bin)
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    // Leaflet draws vector shapes as SVG paths in its overlay pane.
    await waitFor(() =>
      expect(container.querySelectorAll('.leaflet-overlay-pane path')).toHaveLength(1),
    )
  })

  it('draws no cone when the heading is not north-referenced', async () => {
    await createReport({ ...light, headingAbsolute: false })
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    expect(container.querySelectorAll('.leaflet-overlay-pane path')).toHaveLength(0)
  })

  it('draws no cone for an uploaded photo, which has no heading', async () => {
    await createReport({ ...light, heading: null, headingAbsolute: false }, [
      { blob: new Blob(['full']), thumb: new Blob(['thumb']), source: 'upload' },
    ])
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    expect(container.querySelectorAll('.leaflet-overlay-pane path')).toHaveLength(0)
  })

  it('marks the cone as uncertain when the accuracy is poor or the compass needed calibration', async () => {
    await createReport(light)
    await createReport({ ...light, title: 'Poor fix', lat: 55.8441, accuracy: 60 })
    await createReport({ ...light, title: 'Uncalibrated', lat: 55.8444, needsCalibration: true })
    const { container } = renderMap()
    await screen.findByTitle(/Uncalibrated/)

    await waitFor(() =>
      expect(container.querySelectorAll('.leaflet-overlay-pane path')).toHaveLength(3),
    )
    // The CSS class is what makes it wider-looking, dashed and fainter.
    expect(container.querySelectorAll('.leaflet-overlay-pane path[class*="uncertain"]')).toHaveLength(2)
  })

  it('filters the pins with the chips', async () => {
    const user = userEvent.setup()
    await createReport(light)
    await createReport(bin)
    renderMap()
    await screen.findByTitle(/Broken street light/)

    await user.click(screen.getByRole('button', { name: 'Lighting' }))

    await waitFor(() => expect(screen.queryByTitle(/Overflowing bin/)).not.toBeInTheDocument())
    expect(screen.getByTitle(/Broken street light/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lighting' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'My reports' }))
    expect(screen.getByTitle(/Broken street light/)).toBeInTheDocument()
  })

  it('hides resolved reports until "Show resolved" is on', async () => {
    const user = userEvent.setup()
    await createReport(bin)
    const id = await createReport(light)
    await db.reports.update(id, { status: 'resolved' })
    renderMap()
    await screen.findByTitle(/Overflowing bin/)

    expect(screen.queryByTitle(/Broken street light/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show resolved' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Show resolved' }))

    expect(await screen.findByTitle(/Broken street light \(Lighting, Resolved/)).toBeInTheDocument()
  })

  it('"My reports" leaves out reports by other people', async () => {
    const user = userEvent.setup()
    await createReport(light)
    const other = await createReport(bin)
    await db.reports.update(other, { reporterId: 'someone-else' })
    renderMap()
    await screen.findByTitle(/Overflowing bin/)

    await user.click(screen.getByRole('button', { name: 'My reports' }))

    await waitFor(() => expect(screen.queryByTitle(/Overflowing bin/)).not.toBeInTheDocument())
    expect(screen.getByTitle(/Broken street light/)).toBeInTheDocument()
  })

  it('opens a preview for the tapped pin, with a link to the report', async () => {
    const user = userEvent.setup()
    const id = await createReport(light)
    renderMap()

    await user.click(await screen.findByTitle(/Broken street light/))

    const link = await screen.findByRole('link', { name: /Broken street light/ })
    expect(link).toHaveAttribute('href', `/reports/${id}`)
    expect(link).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Close preview' }))
    expect(screen.queryByRole('link', { name: /Broken street light/ })).not.toBeInTheDocument()
  })

  it('closes the preview when a filter is changed', async () => {
    const user = userEvent.setup()
    await createReport(light)
    renderMap()
    await user.click(await screen.findByTitle(/Broken street light/))
    await screen.findByRole('link', { name: /Broken street light/ })

    await user.click(screen.getByRole('button', { name: 'Show resolved' }))
    await user.click(screen.getByRole('button', { name: 'Show resolved' }))

    // The pin is back, but the preview does not reopen by itself.
    expect(await screen.findByTitle(/Broken street light/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Broken street light/ })).not.toBeInTheDocument()
  })

  it('does not ask for the location until "Locate me" is pressed', async () => {
    const user = userEvent.setup()
    const getCurrentPosition = vi.fn((onSuccess) => onSuccess(PAISLEY))
    mockPermissions({ geolocation: 'prompt' })
    mockGeolocation(getCurrentPosition)
    renderMap()

    // Give the permission query time to settle: still no request.
    await waitFor(() => expect(navigator.permissions.query).toHaveBeenCalled())
    expect(getCurrentPosition).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Locate me' }))

    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
  })

  it('finds the location by itself when it is already allowed', async () => {
    const getCurrentPosition = vi.fn((onSuccess) => onSuccess(PAISLEY))
    mockPermissions({ geolocation: 'granted' })
    mockGeolocation(getCurrentPosition)
    renderMap()

    await waitFor(() => expect(getCurrentPosition).toHaveBeenCalled())
  })

  it('explains the fallback when location is blocked', async () => {
    const user = userEvent.setup()
    mockGeolocation((onSuccess, onError) => onError({ code: 1, message: 'denied' }))
    renderMap()

    await user.click(screen.getByRole('button', { name: 'Locate me' }))

    expect(screen.getByText(/Location is blocked, so the map shows the Paisley campus/)).toBeInTheDocument()
  })
})

describe('Map screen offline', () => {
  it('switches to the list when the map tiles cannot load offline', async () => {
    setOnLine(false)
    const id = await createReport(light)
    await createReport({ title: 'No location', category: 'other' })
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    failTile(container)

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Map unavailable offline — showing list',
    )
    // The list shows every report, also the ones that have no pin.
    expect(screen.getByRole('link', { name: /Broken street light/ })).toHaveAttribute(
      'href',
      `/reports/${id}`,
    )
    expect(screen.getByRole('link', { name: /No location/ })).toBeInTheDocument()
    expect(container.querySelector('.leaflet-container')).toBeNull()
  })

  it('keeps the filters working in the list', async () => {
    const user = userEvent.setup()
    setOnLine(false)
    await createReport(light)
    await createReport(bin)
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)
    failTile(container)
    await screen.findByRole('link', { name: /Overflowing bin/ })

    await user.click(screen.getByRole('button', { name: 'Lighting' }))

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Overflowing bin/ })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('link', { name: /Broken street light/ })).toBeInTheDocument()
  })

  it('brings the map back when the connection returns', async () => {
    setOnLine(false)
    await createReport(light)
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)
    failTile(container)
    await screen.findByText('Map unavailable offline — showing list')

    setOnLine(true)
    act(() => window.dispatchEvent(new Event('online')))

    expect(await screen.findByTitle(/Broken street light/)).toBeInTheDocument()
    expect(screen.queryByText(/Map unavailable offline/)).not.toBeInTheDocument()
  })

  it('keeps the map when a tile fails while online', async () => {
    await createReport(light)
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    failTile(container)

    expect(screen.queryByText(/Map unavailable offline/)).not.toBeInTheDocument()
    expect(container.querySelector('.leaflet-container')).not.toBeNull()
  })

  it('keeps the map offline when some tiles could be shown', async () => {
    setOnLine(false)
    await createReport(light)
    const { container } = renderMap()
    await screen.findByTitle(/Broken street light/)

    // One tile comes from the cache, another one fails.
    fireEvent.load(container.querySelector('img.leaflet-tile'))
    failTile(container)

    expect(screen.queryByText(/Map unavailable offline/)).not.toBeInTheDocument()
    expect(container.querySelector('.leaflet-container')).not.toBeNull()
  })
})
