import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db.js'
import { createReport } from '../db/reportsRepository.js'
import { WIDE_LAYOUT } from '../hooks/useMediaQuery.js'
import { TEST_USER } from '../test/mockSupabase.js'
import App from './App.jsx'

// jsdom has no screen width, so the other tests see the phone layout. Here
// matchMedia says "at least 768 px wide" to get the tablet split view.
beforeEach(async () => {
  window.matchMedia = vi.fn((query) => ({
    matches: query === WIDE_LAYOUT,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  await db.delete()
  await db.open()
  await db.profiles.put({ ...TEST_USER, fullName: 'Test Student', role: 'reporter' })
})

afterEach(() => {
  cleanup()
  delete window.matchMedia
})

describe('Tablet: list and detail side by side', () => {
  it('keeps the list and opens the chosen report next to it', async () => {
    const first = await createReport({ title: 'Lamp out', category: 'lighting' })
    await createReport({ title: 'Bench broken', category: 'furniture' })
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/reports/${first}`]}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Lamp out' }, { timeout: 5000 })).toBeInTheDocument()
    const list = screen.getByRole('heading', { name: 'Reports' }).closest('section')

    await user.click(within(list).getByRole('link', { name: /Bench broken/ }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Bench broken' })).toBeInTheDocument()
    // The list is still there, with the open report marked.
    expect(within(list).getByRole('link', { name: /Bench broken/ })).toHaveAttribute('aria-current', 'page')
  })
})
