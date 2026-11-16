// Phone photos are 3–12 MB. Shrinking them before saving keeps IndexedDB small.

const FULL_SIZE = 1600 // longest side of the stored photo, px
const THUMB_SIZE = 320 // longest side of the list thumbnail, px
const JPEG_QUALITY = 0.8

// Decodes an image file into something a canvas can draw.
async function loadImage(file) {
  if ('createImageBitmap' in window) {
    return createImageBitmap(file)
  }

  // Fallback for browsers without createImageBitmap: load through an <img>.
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Draws the image onto a canvas so that its longest side is at most
// `maxSide`, and exports the canvas as a JPEG Blob.
function drawToJpeg(image, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not compress the photo'))),
      'image/jpeg',
      quality,
    )
  })
}

export async function compressImage(file, { maxSide = FULL_SIZE, quality = JPEG_QUALITY } = {}) {
  const image = await loadImage(file)
  return drawToJpeg(image, maxSide, quality)
}

// Turns a picked file into the two Blobs stored for every photo.
export async function preparePhoto(file) {
  const image = await loadImage(file)
  const blob = await drawToJpeg(image, FULL_SIZE, JPEG_QUALITY)
  const thumb = await drawToJpeg(image, THUMB_SIZE, JPEG_QUALITY)
  return { blob, thumb }
}
