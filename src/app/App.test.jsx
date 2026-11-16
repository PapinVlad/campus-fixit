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
  it('shows the map screen and the bottom navigation on the home route', () => {
    renderAt('/')

    expect(screen.getByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
  })

  it('switches screens from the bottom navigation', async () => {
    const user = userEvent.setup()
    renderAt('/')

    await user.click(screen.getByRole('link', { name: 'Reports' }))
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('keeps the Reports tab active on a report detail route', () => {
    renderAt('/reports/7')

    expect(screen.getByRole('heading', { name: 'Report #7' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page')
  })

  it('renders the capture screen without the bottom navigation', () => {
    renderAt('/capture')

    expect(screen.getByRole('heading', { name: 'New report' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('redirects unknown paths to the map', () => {
    renderAt('/does-not-exist')

    expect(screen.getByRole('heading', { name: 'Campus map' })).toBeInTheDocument()
  })
})
