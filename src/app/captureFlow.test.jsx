import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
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

function renderCapture() {
  return render(
    <MemoryRouter initialEntries={['/capture']}>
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
  delete navigator.mediaDevices
})

describe('Capture flow', () => {
  it('goes straight to the form when the browser has no camera API', () => {
    renderCapture()

    expect(screen.getByText(/live camera is not available/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save report' })).toBeInTheDocument()
  })

  it('explains the permissions before asking for them', () => {
    const getUserMedia = vi.fn()
    mockCamera(getUserMedia)

    renderCapture()

    expect(screen.getByRole('heading', { name: 'Camera' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Location' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Compass and tilt' })).toBeInTheDocument()
    // Nothing is requested until the user presses the button.
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('opens the camera with the HUD and a shutter button', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn().mockResolvedValue(fakeStream()))
    renderCapture()

    await user.click(screen.getByRole('button', { name: 'Open camera' }))

    expect(await screen.findByRole('button', { name: 'Take photo' })).toBeInTheDocument()
    // jsdom has no Geolocation API: the HUD says so instead of crashing.
    expect(screen.getByText('No location')).toBeInTheDocument()
  })

  it('turns the camera off when the screen is closed', async () => {
    const user = userEvent.setup()
    const stream = fakeStream()
    mockCamera(vi.fn().mockResolvedValue(stream))
    renderCapture()
    await user.click(screen.getByRole('button', { name: 'Open camera' }))
    await screen.findByRole('button', { name: 'Take photo' })

    await user.click(screen.getByRole('link', { name: 'Close' }))

    expect(stream.track.stop).toHaveBeenCalled()
  })

  it('shows how to fix a denied camera and falls back to the photo picker', async () => {
    const user = userEvent.setup()
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    mockCamera(vi.fn().mockRejectedValue(denied))
    renderCapture()

    await user.click(screen.getByRole('button', { name: 'Open camera' }))

    expect(
      await screen.findByRole('heading', { name: 'Camera access is blocked' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/set Camera to Allow/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Choose a photo instead' }))

    expect(screen.getByLabelText('Category')).toBeInTheDocument()
    expect(screen.getByText('Add photo')).toBeInTheDocument()
  })

  it('saves a report without a location when the user skips the camera', async () => {
    const user = userEvent.setup()
    mockCamera(vi.fn())
    renderCapture()

    await user.click(screen.getByRole('button', { name: 'Choose a photo instead' }))
    await user.selectOptions(screen.getByLabelText('Category'), 'litter')
    await user.type(screen.getByLabelText('Title'), 'Overflowing bin')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    expect(await screen.findByRole('heading', { name: 'Overflowing bin' })).toBeInTheDocument()
    const [report] = await db.reports.toArray()
    expect(report).toMatchObject({ lat: null, lng: null, heading: null, locationSource: null })
  })
})
