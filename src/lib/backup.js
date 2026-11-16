// Helpers for the backup file. JSON cannot hold binary data, so in the file
// (and only there) each photo is written as a base64 "data URL":
//   data:image/jpeg;base64,/9j/4AAQ...
// In the database photos stay Blobs.

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  // btoa() wants a string with one character per byte.
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `data:${blob.type};base64,${btoa(binary)}`
}

export function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',')
  // "data:image/jpeg;base64" → "image/jpeg"
  const type = dataUrl.slice('data:'.length, dataUrl.indexOf(';'))
  const binary = atob(dataUrl.slice(comma + 1))

  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new Blob([bytes], { type })
}

// "campus-fixit-backup-2026-11-16.json"
export function backupFileName(date = new Date()) {
  return `campus-fixit-backup-${date.toISOString().slice(0, 10)}.json`
}

// Hands the browser a file to save: a temporary link to a Blob, clicked by code.
export function downloadJson(fileName, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // The download has started by now; free the memory behind the URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
