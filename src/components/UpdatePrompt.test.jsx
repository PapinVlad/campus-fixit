import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UpdatePrompt from './UpdatePrompt.jsx'

// What the fake plugin hook starts with in each test.
const start = { offlineReady: false, needRefresh: false }
const updateServiceWorker = vi.fn()

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: useState(start.offlineReady),
    needRefresh: useState(start.needRefresh),
    updateServiceWorker,
  }),
}))

describe('UpdatePrompt', () => {
  beforeEach(() => {
    start.offlineReady = false
    start.needRefresh = false
    updateServiceWorker.mockClear()
  })
  afterEach(cleanup)

  it('shows nothing while there is no news', () => {
    render(<UpdatePrompt />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers Reload when a new version is waiting, and only then takes it', async () => {
    start.needRefresh = true
    const user = userEvent.setup()
    render(<UpdatePrompt />)

    expect(screen.getByRole('status')).toHaveTextContent('New version available')
    expect(updateServiceWorker).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(updateServiceWorker).toHaveBeenCalledWith(true)
  })

  it('"Later" hides the prompt without updating', async () => {
    start.needRefresh = true
    const user = userEvent.setup()
    render(<UpdatePrompt />)

    await user.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(updateServiceWorker).not.toHaveBeenCalled()
  })

  it('says once that the app is ready to work offline', async () => {
    start.offlineReady = true
    const user = userEvent.setup()
    render(<UpdatePrompt />)

    expect(screen.getByRole('status')).toHaveTextContent('Ready to work offline')
    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
