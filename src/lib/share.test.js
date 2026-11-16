import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildMailtoLink,
  buildMapLink,
  buildReportMessage,
  buildSmsLink,
  shareReport,
} from './share.js'

const report = {
  title: 'Broken street light',
  description: 'Car park B',
  category: 'lighting',
  status: 'in_progress',
  createdAt: new Date(2026, 10, 16, 14, 5).getTime(),
  lat: 55.8438,
  lng: -4.4299,
}

function mockShare(share, canShare) {
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  if (canShare) {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShare })
  }
}

afterEach(() => {
  delete navigator.share
  delete navigator.canShare
})

describe('buildReportMessage', () => {
  it('contains the title, category, status, time and a map link', () => {
    const message = buildReportMessage(report)

    expect(message.title).toBe('Campus FixIt: Broken street light')
    expect(message.text).toContain('Broken street light')
    expect(message.text).toContain('Category: Lighting')
    expect(message.text).toContain('Status: In progress')
    expect(message.text).toContain('Reported: 16 Nov 2026, 14:05')
    expect(message.text).toContain('Details: Car park B')
    expect(message.text).toContain(`Map: ${buildMapLink(55.8438, -4.4299)}`)
  })

  it('says so when the report has no location', () => {
    const message = buildReportMessage({ ...report, lat: null, lng: null })

    expect(message.text).toContain('Map: location not recorded')
    expect(message.text).not.toContain('https://')
  })
})

describe('fallback links', () => {
  const message = { title: 'Campus FixIt: Light & bin', text: 'Line one\nLine two' }

  it('builds a mailto: link with an encoded subject and body', () => {
    expect(buildMailtoLink('estates@example.com', message)).toBe(
      'mailto:estates@example.com?subject=Campus%20FixIt%3A%20Light%20%26%20bin&body=Line%20one%0ALine%20two',
    )
  })

  it('builds an sms: link with an encoded body', () => {
    expect(buildSmsLink('+441410000000', message)).toBe(
      'sms:+441410000000?&body=Line%20one%0ALine%20two',
    )
  })
})

describe('shareReport', () => {
  const message = { title: 'Title', text: 'Text' }
  const photo = new Blob(['photo'], { type: 'image/jpeg' })

  it("returns 'unsupported' when the browser has no Web Share", async () => {
    expect(await shareReport(message, photo)).toBe('unsupported')
  })

  it('attaches the photo when the browser can share files', async () => {
    const share = vi.fn().mockResolvedValue()
    mockShare(share, () => true)

    expect(await shareReport(message, photo)).toBe('shared')

    const data = share.mock.calls[0][0]
    expect(data).toMatchObject({ title: 'Title', text: 'Text' })
    expect(data.files).toHaveLength(1)
    expect(data.files[0].type).toBe('image/jpeg')
  })

  it('shares the text only when files cannot be shared', async () => {
    const share = vi.fn().mockResolvedValue()
    mockShare(share, () => false)

    await shareReport(message, photo)

    expect(share.mock.calls[0][0].files).toBeUndefined()
  })

  it('shares the text only when the browser has no canShare', async () => {
    const share = vi.fn().mockResolvedValue()
    mockShare(share)

    await shareReport(message, photo)

    expect(share.mock.calls[0][0].files).toBeUndefined()
  })

  it("returns 'cancelled' when the user closes the share sheet", async () => {
    const abort = Object.assign(new Error('Share cancelled'), { name: 'AbortError' })
    mockShare(vi.fn().mockRejectedValue(abort))

    expect(await shareReport(message)).toBe('cancelled')
  })

  it("returns 'error' for any other failure", async () => {
    mockShare(vi.fn().mockRejectedValue(new Error('Boom')))

    expect(await shareReport(message)).toBe('error')
  })
})
