import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { mockPermissions, removeMockPermissions } from '../test/mockPermissions.js'
import App from './App.jsx'

// jsdom has no camera. These tests install a fake getUserMedia;
// taking the actual picture needs a real canvas and was checked in Chrome.
function mockCamera(getUserMedia) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
}

function fakeStream() {
  const track = { stop: vi.fn() }
  return { track, getTracks: () => [track] }
}

function cameraDenied() {
  return Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
}

function mockGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition, watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  })
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function renderCapture() {
  return renderAt('/capture')
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  cleanup()
  delete navigator.mediaDevices
  delete navigator.geolocation
  removeMockPermissions()
  delete window.matchMedia
})

describe('Capture flow', () => {
  it('goes straight to the form when the browser has no camera API', async () => {
    renderCapture()

    expect(await screen.findByText(/live camera is not available/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save report' })).toBeInTheDocument()
  })

  it('explains the permissions before asking for them', async () => {
    const getUserMedia = vi.fn()
    mockCamera(getUserMedia)

    renderCapture()

    expect(await screen.findByRole('heading', { name: 'Camera' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Location' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Compass and tilt' })).toBeInTheDocument()
    // Nothing is requested until the user presses the button.
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('opens the camera with the HUD and a shutter button', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn().mockResolvedValue(fakeStream()))
    renderCapture()

    await user.click(await screen.findByRole('button', { name: 'Open camera' }))

    expect(await screen.findByRole('button', { name: 'Take photo' })).toBeInTheDocument()
    // jsdom has no Geolocation API: the HUD says so instead of crashing.
    expect(screen.getByText('No location')).toBeInTheDocument()
  })

  it('turns the camera off when the screen is closed', async () => {
    const user = userEvent.setup()
    const stream = fakeStream()
    mockCamera(vi.fn().mockResolvedValue(stream))
    renderCapture()
    await user.click(await screen.findByRole('button', { name: 'Open camera' }))
    await screen.findByRole('button', { name: 'Take photo' })

    await user.click(screen.getByRole('button', { name: 'Close camera' }))

    // Closing goes to the map, which loads as its own file first.
    await waitFor(() => expect(stream.track.stop).toHaveBeenCalled())
  })

  it('offers "Try again" when the camera prompt was dismissed', async () => {
    const user = userEvent.setup()
    mockPermissions({ camera: 'prompt' })
    mockCamera(vi.fn().mockRejectedValue(cameraDenied()))
    renderCapture()

    await user.click(await screen.findByRole('button', { name: 'Open camera' }))

    expect(
      await screen.findByRole('heading', { name: 'Camera access was not allowed' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('offers "Allow camera" and "Upload a photo instead" when the camera is blocked', async () => {
    const user = userEvent.setup()
    mockPermissions({ camera: 'denied' })
    mockCamera(vi.fn().mockRejectedValue(cameraDenied()))
    renderCapture()

    await user.click(await screen.findByRole('button', { name: 'Open camera' }))

    expect(
      await screen.findByRole('heading', { name: 'Camera access is blocked' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Allow the camera in Chrome's site settings/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allow camera' })).toBeInTheDocument()
    // The browser would refuse without asking, so "Try again" is not offered.
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Upload a photo instead' }))

    expect(screen.getByRole('group', { name: 'Category' })).toBeInTheDocument()
    expect(screen.getByLabelText('Upload a photo from your device')).toBeInTheDocument()
  })

  it('shows the site-settings steps and starts the camera once it is allowed', async () => {
    const user = userEvent.setup()
    const permissions = mockPermissions({ camera: 'denied' })
    const getUserMedia = vi.fn().mockRejectedValue(cameraDenied())
    mockCamera(getUserMedia)
    renderCapture()
    await user.click(await screen.findByRole('button', { name: 'Open camera' }))

    await user.click(await screen.findByRole('button', { name: 'Allow camera' }))

    const sheet = screen.getByRole('dialog', { name: 'Allow camera' })
    expect(within(sheet).getByText(/icon to the left of the address bar/)).toBeInTheDocument()
    expect(within(sheet).getByText('Tap Permissions, then Camera.')).toBeInTheDocument()
    expect(within(sheet).getByText(/cannot open the settings for you/)).toBeInTheDocument()

    // The user allows the camera in the site settings: no click is needed here.
    getUserMedia.mockResolvedValue(fakeStream())
    act(() => permissions.change('camera', 'granted'))

    expect(await screen.findByRole('button', { name: 'Take photo' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Allow camera' })).not.toBeInTheDocument()
  })

  it('shows the Chrome site-settings steps inside the installed app', async () => {
    const user = userEvent.setup()
    // The installed PWA: its own window, no address bar.
    window.matchMedia = vi.fn((query) => ({ matches: query === '(display-mode: standalone)' }))
    mockPermissions({ camera: 'denied' })
    mockCamera(vi.fn().mockRejectedValue(cameraDenied()))
    renderCapture()
    await user.click(screen.getByRole('button', { name: 'Open camera' }))

    await user.click(await screen.findByRole('button', { name: 'Allow camera' }))

    const sheet = screen.getByRole('dialog', { name: 'Allow camera' })
    expect(within(sheet).getByText(/installed app has no address bar/)).toBeInTheDocument()
    expect(within(sheet).getByText('Open Chrome.')).toBeInTheDocument()
    expect(
      within(sheet).getByText('Tap ⋮, then Settings → Site settings → Camera.'),
    ).toBeInTheDocument()
    expect(within(sheet).getByText(/Find this site under Blocked/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Apps → Chrome → Permissions → allow Camera/)).toBeInTheDocument()
    // The browser-tab step would be impossible to follow here.
    expect(within(sheet).queryByText(/icon to the left of the address bar/)).not.toBeInTheDocument()
  })

  it('explains a blocked location in the form and recovers when it is allowed', async () => {
    const user = userEvent.setup()
    const permissions = mockPermissions({ geolocation: 'denied' })
    const getCurrentPosition = vi.fn((onSuccess, onError) => onError({ code: 1, message: 'no' }))
    mockGeolocation(getCurrentPosition)
    mockCamera(vi.fn())
    renderCapture()
    await user.click(screen.getByRole('button', { name: 'Upload a photo instead' }))

    await user.click(screen.getByRole('button', { name: 'Add my location' }))

    expect(await screen.findByText(/Location is blocked for this site/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Allow location' }))
    const sheet = screen.getByRole('dialog', { name: 'Allow location' })
    expect(within(sheet).getByText('Tap Permissions, then Location.')).toBeInTheDocument()

    // The user allows location in the site settings: no click is needed here.
    getCurrentPosition.mockImplementation((onSuccess) =>
      onSuccess({ coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }),
    )
    act(() => permissions.change('geolocation', 'granted'))

    expect(await screen.findByText('55.84370, -4.42990 (±8 m)')).toBeInTheDocument()
  })

  it('asks to turn on device location and lets the user retry', async () => {
    const user = userEvent.setup()
    const getCurrentPosition = vi.fn((onSuccess, onError) => onError({ code: 2, message: 'off' }))
    mockGeolocation(getCurrentPosition)
    mockCamera(vi.fn())
    renderCapture()
    await user.click(screen.getByRole('button', { name: 'Upload a photo instead' }))
    await user.click(screen.getByRole('button', { name: 'Add my location' }))
    expect(await screen.findByText(/turn on Location/)).toBeInTheDocument()

    getCurrentPosition.mockImplementation((onSuccess) =>
      onSuccess({ coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }),
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('55.84370, -4.42990 (±8 m)')).toBeInTheDocument()
  })

  it('saves a report without a location when the user skips the camera', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn())
    renderCapture()

    await user.click(screen.getByRole('button', { name: 'Upload a photo instead' }))
    await user.click(screen.getByRole('radio', { name: 'Litter & fly-tipping' }))
    await user.type(screen.getByLabelText('Title'), 'Overflowing bin')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByRole('heading', { name: 'Overflowing bin' })).toBeInTheDocument()
    const [report] = await db.reports.toArray()
    expect(report).toMatchObject({ lat: null, lng: null, heading: null, locationSource: null })
  })
})

describe('Adding a photo to an existing report', () => {
  it('opens the evidence camera from the edit form and keeps what was typed', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn().mockResolvedValue(fakeStream()))
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)
    const title = await screen.findByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'Street light flickering')

    await user.click(screen.getByRole('button', { name: 'Take photo' }))

    const camera = screen.getByRole('dialog', { name: 'Evidence photo' })
    await user.click(within(camera).getByRole('button', { name: 'Open camera' }))
    expect(await within(camera).findByRole('button', { name: 'Take photo' })).toBeInTheDocument()

    await user.click(within(camera).getByRole('button', { name: 'Close camera' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Street light flickering')
  })

  it('falls back to the file picker from inside the camera', async () => {
    const user = userEvent.setup()
    const openPicker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    mockCamera(vi.fn())
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)

    await user.click(await screen.findByRole('button', { name: 'Take photo' }))
    await user.click(screen.getByRole('button', { name: 'Upload a photo instead' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(openPicker).toHaveBeenCalled()
    openPicker.mockRestore()
  })

  it('uses the file input directly when the browser has no camera API', async () => {
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}/edit`)

    await screen.findByLabelText('Title')

    // A <label> for the hidden file input, not a button that opens the camera.
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Upload a photo from your device')).toHaveAttribute('type', 'file')
  })

  it('opens the evidence camera from the detail screen', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn())
    const id = await createReport({ title: 'Broken street light', category: 'lighting' })
    renderAt(`/reports/${id}`)

    await user.click(await screen.findByRole('button', { name: 'Take photo' }))

    expect(screen.getByRole('dialog', { name: 'Evidence photo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open camera' })).toBeInTheDocument()
  })
})
