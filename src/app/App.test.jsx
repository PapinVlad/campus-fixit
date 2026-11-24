import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App.jsx'

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('App routing', () => {
  it('shows the map screen and the bottom navigation on the home route', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
  })

  it('switches screens from the bottom navigation', async () => {
    const user = userEvent.setup()
    renderAt('/')

    await user.click(await screen.findByRole('link', { name: 'Reports' }))
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('keeps the Reports tab active on a report detail route', async () => {
    renderAt('/reports/7')

    // The database is empty, so report 7 does not exist.
    expect(await screen.findByRole('heading', { name: 'Report not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page')
  })

  it('renders the capture screen without the bottom navigation', async () => {
    renderAt('/capture')

    expect(await screen.findByRole('heading', { name: 'New report' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('redirects unknown paths to the map', async () => {
    renderAt('/does-not-exist')

    expect(await screen.findByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
  })
})
