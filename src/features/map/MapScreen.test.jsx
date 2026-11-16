import { cleanup, render, screen, waitFor } from '@testing-library/react'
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

const light = { title: 'Broken street light', category: 'lighting', lat: 55.8438, lng: -4.4299, heading: 47 }
const bin = { title: 'Overflowing bin', category: 'litter', lat: 55.8441, lng: -4.4305 }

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

    expect(await screen.findByTitle('Broken street light (Lighting, New)')).toBeInTheDocument()
    expect(screen.getByTitle('Overflowing bin (Litter & fly-tipping, New)')).toBeInTheDocument()
    expect(screen.queryByTitle(/No location/)).not.toBeInTheDocument()
    expect(screen.getByText('1 report has no location and is not on the map.')).toBeInTheDocument()
  })

  it('colours the pin by category and outlines it by status', async () => {
    const id = await createReport(light)
    await db.reports.update(id, { status: 'in_progress' })
    renderMap()

    const marker = await screen.findByTitle('Broken street light (Lighting, In progress)')
    const pin = marker.querySelector('[data-category]')
    expect(pin).toHaveAttribute('data-category', 'lighting')
    expect(pin).toHaveAttribute('data-status', 'in_progress')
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

    await user.click(screen.getByRole('button', { name: 'Resolved' }))

    await waitFor(() => expect(screen.queryByTitle(/Broken street light/)).not.toBeInTheDocument())
    expect(screen.getByText('No reports match these filters.')).toBeInTheDocument()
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

    await user.click(screen.getByRole('button', { name: 'Resolved' }))
    await user.click(screen.getByRole('button', { name: 'Any status' }))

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
