import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockPermissions, removeMockPermissions } from '../../test/mockPermissions.js'
import ReportForm from './ReportForm.jsx'

// jsdom has no canvas, so the real compression cannot run here.
vi.mock('../../lib/compressImage.js', () => ({
  preparePhoto: vi.fn(async () => ({
    blob: new Blob(['full'], { type: 'image/jpeg' }),
    thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  })),
}))

const PAISLEY = { coords: { latitude: 55.8437, longitude: -4.4299, accuracy: 8 } }

function mockGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  })
}

function renderForm() {
  const onSubmit = vi.fn()
  render(
    <MemoryRouter>
      <ReportForm submitLabel="Save report" cancelTo="/" onSubmit={onSubmit} />
    </MemoryRouter>,
  )
  return onSubmit
}

async function fillRequiredFields(user) {
  await user.selectOptions(screen.getByLabelText('Category'), 'lighting')
  await user.type(screen.getByLabelText('Title'), 'Broken street light')
}

function uploadInput() {
  return screen.getByLabelText('Upload a photo from your device')
}

const pickedFile = new File(['picture'], 'light.jpg', { type: 'image/jpeg' })

// In the open "Set the location on the map" sheet: tap the (real Leaflet)
// map, then confirm the point.
async function tapMapAndConfirm(user) {
  const picker = screen.getByRole('dialog', { name: 'Set the location on the map' })
  await user.click(picker.querySelector('.leaflet-container'))
  await user.click(within(picker).getByRole('button', { name: 'Use this point' }))
}

beforeEach(() => {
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

describe('ReportForm upload fallback', () => {
  it('opens the system picker, not the camera directly', () => {
    renderForm()

    expect(uploadInput()).toHaveAttribute('type', 'file')
    expect(uploadInput()).toHaveAttribute('accept', 'image/*')
    // `capture` would skip the picker and jump into the camera app.
    expect(uploadInput()).not.toHaveAttribute('capture')
  })

  it('says so when the picker is closed without a photo, and keeps the form', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm()
    await fillRequiredFields(user)

    fireEvent(uploadInput(), new Event('cancel'))

    expect(screen.getByRole('status')).toHaveTextContent(
      'No photo added. You can still save the report without a photo.',
    )
    expect(screen.getByLabelText('Title')).toHaveValue('Broken street light')
    expect(screen.getByLabelText('Category')).toHaveValue('lighting')

    // The report can still be saved, without a photo.
    await user.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0].newPhotos).toEqual([])
  })

  it('removes the message once a photo is uploaded', async () => {
    const user = userEvent.setup()
    renderForm()
    fireEvent(uploadInput(), new Event('cancel'))

    await user.upload(uploadInput(), pickedFile)
    await user.click(await screen.findByRole('button', { name: 'No location' }))

    expect(await screen.findByAltText('New photo 1')).toBeInTheDocument()
    expect(screen.queryByText(/No photo added/)).not.toBeInTheDocument()
  })
})

describe('ReportForm: location of an uploaded photo', () => {
  it('asks where the photo belongs instead of using the position silently', async () => {
    const user = userEvent.setup()
    // Even with location already allowed, nothing is read without a click.
    mockPermissions({ geolocation: 'granted' })
    const getCurrentPosition = vi.fn((onSuccess) => onSuccess(PAISLEY))
    mockGeolocation(getCurrentPosition)
    renderForm()

    await user.upload(uploadInput(), pickedFile)

    const sheet = await screen.findByRole('dialog', { name: 'Where was this photo taken?' })
    expect(within(sheet).getByRole('button', { name: 'Use my current location' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Set on map' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'No location' })).toBeInTheDocument()
    expect(getCurrentPosition).not.toHaveBeenCalled()
    // The photo is not in the form until the question is answered.
    expect(screen.queryByAltText('New photo 1')).not.toBeInTheDocument()
  })

  it('"Use my current location" attaches the position as a GPS location', async () => {
    const user = userEvent.setup()
    mockGeolocation((onSuccess) => onSuccess(PAISLEY))
    const onSubmit = renderForm()
    await fillRequiredFields(user)

    await user.upload(uploadInput(), pickedFile)
    await user.click(await screen.findByRole('button', { name: 'Use my current location' }))
    await screen.findByAltText('New photo 1')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [photo] = onSubmit.mock.calls[0][0].newPhotos
    expect(photo).toMatchObject({
      source: 'upload',
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
      locationSource: 'gps',
    })
    // An uploaded file has no compass direction.
    expect(photo.heading).toBeUndefined()
    expect(photo.tilt).toBeUndefined()
  })

  it('"No location" adds the photo without coordinates and never asks the device', async () => {
    const user = userEvent.setup()
    mockPermissions({ geolocation: 'granted' })
    const getCurrentPosition = vi.fn((onSuccess) => onSuccess(PAISLEY))
    mockGeolocation(getCurrentPosition)
    const onSubmit = renderForm()
    await fillRequiredFields(user)

    await user.upload(uploadInput(), pickedFile)
    await user.click(await screen.findByRole('button', { name: 'No location' }))
    await screen.findByAltText('New photo 1')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(getCurrentPosition).not.toHaveBeenCalled()
    const [photo] = onSubmit.mock.calls[0][0].newPhotos
    expect(photo.source).toBe('upload')
    expect(photo.lat).toBeUndefined()
    expect(photo.locationSource).toBeUndefined()
  })

  it('"Set on map" attaches the tapped point as a manual location without an accuracy', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm()
    await fillRequiredFields(user)

    await user.upload(uploadInput(), pickedFile)
    // The form has its own "Set on map" (for the report); this is the sheet's.
    const sheet = await screen.findByRole('dialog', { name: 'Where was this photo taken?' })
    await user.click(within(sheet).getByRole('button', { name: 'Set on map' }))
    await tapMapAndConfirm(user)
    await screen.findByAltText('New photo 1')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [photo] = onSubmit.mock.calls[0][0].newPhotos
    expect(photo).toMatchObject({ source: 'upload', accuracy: null, locationSource: 'manual' })
    // jsdom's map has no size, so the tap lands on the centre: the campus.
    expect(photo.lat).toBeCloseTo(55.8438, 3)
    expect(photo.lng).toBeCloseTo(-4.4299, 3)
  })

  it('says so when the position cannot be found and keeps the other two answers', async () => {
    const user = userEvent.setup()
    mockGeolocation((onSuccess, onError) => onError({ code: 1, message: 'denied' }))
    renderForm()

    await user.upload(uploadInput(), pickedFile)
    await user.click(await screen.findByRole('button', { name: 'Use my current location' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be found/)
    expect(screen.queryByAltText('New photo 1')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'No location' }))
    expect(await screen.findByAltText('New photo 1')).toBeInTheDocument()
  })
})

describe('ReportForm: location of the report', () => {
  it('offers "Set on map" when there is no location and reports the point as manual', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm()
    await fillRequiredFields(user)
    expect(screen.getByText('Not recorded')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Set on map' }))
    const picker = screen.getByRole('dialog', { name: 'Set the location on the map' })
    // Nothing can be confirmed before a point is chosen.
    expect(within(picker).getByRole('button', { name: 'Use this point' })).toBeDisabled()
    await tapMapAndConfirm(user)

    expect(await screen.findByText(/Location set manually/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change the point on the map' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const { location, manualLocation } = onSubmit.mock.calls[0][0]
    expect(location).toMatchObject({ accuracy: null, locationSource: 'manual' })
    expect(location.lat).toBeCloseTo(55.8438, 3)
    expect(manualLocation.lat).toBe(location.lat)
  })

  it('keeps "Not recorded" when the picker is cancelled', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('button', { name: 'Set on map' }))
    const picker = screen.getByRole('dialog', { name: 'Set the location on the map' })
    await user.click(within(picker).getByRole('button', { name: 'Cancel' }))

    expect(screen.getByText('Not recorded')).toBeInTheDocument()
  })

  it('does not offer the map when the report already has a GPS location', () => {
    render(
      <MemoryRouter>
        <ReportForm
          baseLocation={{ lat: 55.8437, lng: -4.4299, accuracy: 8, locationSource: 'gps' }}
          submitLabel="Save changes"
          cancelTo="/"
          onSubmit={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('55.84370, -4.42990 (±8 m)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /on the map|Set on map/ })).not.toBeInTheDocument()
  })

  it('takes the location of a new report from its first located photo', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const photo = {
      blob: new Blob(['full']),
      thumb: new Blob(['thumb']),
      source: 'camera',
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
    }
    render(
      <MemoryRouter>
        <ReportForm
          initialPhotos={[photo]}
          locationFromPhotos
          submitLabel="Save report"
          cancelTo="/"
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    )
    await fillRequiredFields(user)
    expect(screen.getByText('55.84370, -4.42990 (±8 m)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set on map' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0].location).toEqual({
      lat: 55.8437,
      lng: -4.4299,
      accuracy: 8,
      locationSource: 'gps',
    })
  })
})
