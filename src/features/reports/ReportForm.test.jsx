import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => {
  cleanup()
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

    expect(await screen.findByAltText('New photo 1')).toBeInTheDocument()
    expect(screen.queryByText(/No photo added/)).not.toBeInTheDocument()
  })

  it('attaches the current location to an uploaded photo when location is allowed', async () => {
    const user = userEvent.setup()
    mockPermissions({ geolocation: 'granted' })
    mockGeolocation((onSuccess) => onSuccess(PAISLEY))
    const onSubmit = renderForm()
    await fillRequiredFields(user)
    // Wait until the form knows the permission.
    await waitFor(() => expect(navigator.permissions.query).toHaveBeenCalled())

    await user.upload(uploadInput(), pickedFile)
    await screen.findByAltText('New photo 1')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const [photo] = onSubmit.mock.calls[0][0].newPhotos
    expect(photo).toMatchObject({ source: 'upload', lat: 55.8437, lng: -4.4299, accuracy: 8 })
    // An uploaded file has no compass direction.
    expect(photo.heading).toBeUndefined()
    expect(photo.tilt).toBeUndefined()
  })

  it('does not ask for the location when it is not already allowed', async () => {
    const user = userEvent.setup()
    mockPermissions({ geolocation: 'prompt' })
    const getCurrentPosition = vi.fn()
    mockGeolocation(getCurrentPosition)
    const onSubmit = renderForm()
    await fillRequiredFields(user)
    await waitFor(() => expect(navigator.permissions.query).toHaveBeenCalled())

    await user.upload(uploadInput(), pickedFile)
    await screen.findByAltText('New photo 1')
    await user.click(screen.getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(getCurrentPosition).not.toHaveBeenCalled()
    const [photo] = onSubmit.mock.calls[0][0].newPhotos
    expect(photo.source).toBe('upload')
    expect(photo.lat).toBeUndefined()
  })
})
