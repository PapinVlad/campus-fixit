// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { backupFileName, blobToDataUrl, dataUrlToBlob } from './backup.js'

describe('photo ⇄ text for the backup file', () => {
  it('writes a Blob as a base64 data URL', async () => {
    const blob = new Blob(['hello'], { type: 'image/jpeg' })

    expect(await blobToDataUrl(blob)).toBe('data:image/jpeg;base64,aGVsbG8=')
  })

  it('reads it back as the same bytes and type', async () => {
    // Every possible byte value, to prove binary data survives.
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index)
    const original = new Blob([bytes], { type: 'image/jpeg' })

    const restored = dataUrlToBlob(await blobToDataUrl(original))

    expect(restored.type).toBe('image/jpeg')
    expect(new Uint8Array(await restored.arrayBuffer())).toEqual(bytes)
  })
})

describe('backupFileName', () => {
  it('carries the date', () => {
    expect(backupFileName(new Date('2026-11-16T10:00:00Z'))).toBe(
      'campus-fixit-backup-2026-11-16.json',
    )
  })
})
