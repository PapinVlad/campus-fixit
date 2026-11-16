import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BeforeAfterSlider from './BeforeAfterSlider.jsx'

const before = new Blob(['before'], { type: 'image/jpeg' })
const after = new Blob(['after'], { type: 'image/jpeg' })

// jsdom cannot make object URLs, so the test supplies them.
beforeEach(() => {
  let count = 0
  URL.createObjectURL = vi.fn(() => `blob:photo-${(count += 1)}`)
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  delete URL.createObjectURL
  delete URL.revokeObjectURL
})

function getFrame() {
  return screen.getByRole('slider').parentElement
}

describe('BeforeAfterSlider', () => {
  it('shows both photos with the divider in the middle', () => {
    render(<BeforeAfterSlider before={before} after={after} />)

    expect(screen.getByAltText(/^Before/)).toBeInTheDocument()
    expect(screen.getByAltText(/^After/)).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Compare before and after' })).toHaveValue('50')
    expect(getFrame().style.getPropertyValue('--position')).toBe('50%')
  })

  it('moves the divider when the slider is dragged', () => {
    render(<BeforeAfterSlider before={before} after={after} />)

    // What a drag does: the range input reports a new value.
    fireEvent.change(screen.getByRole('slider'), { target: { value: '80' } })

    expect(getFrame().style.getPropertyValue('--position')).toBe('80%')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '80% before, 20% after')
  })

  it('can be reached with the Tab key', async () => {
    const user = userEvent.setup()
    render(<BeforeAfterSlider before={before} after={after} />)

    await user.tab()

    expect(screen.getByRole('slider')).toHaveFocus()
  })

  it('releases both object URLs when it is removed', () => {
    const { unmount } = render(<BeforeAfterSlider before={before} after={after} />)

    unmount()

    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
  })
})
