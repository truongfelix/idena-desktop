/* eslint-disable no-plusplus */
// Pictures to pixels and back, through a canvas.
export const convertImageDataToGray = (imageData) => {
  const pixels = imageData.data
  for (let i = 0; i < pixels.length; i += 4) {
    const lightness = parseInt((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3)
    pixels[i] = lightness
    pixels[i + 1] = lightness
    pixels[i + 2] = lightness
  }
}

export const getImageData = (image) => {
  const vMin = 0
  const vMax = 1

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const out = ctx.createImageData(image.width, image.height)
  const outData = out.data
  const inData = image.data

  const imgMin = image.getMinimum()
  const imgMax = image.getMaximum()
  const delta = imgMax - imgMin

  const len = inData.length

  // Special case, if all the pixel have the same value, we draw a solid gray.
  if (delta === 0) {
    // eslint-disable-next-line no-plusplus
    for (let i = 0, j = 0; i < len; i++, j += 4) {
      outData[j] = 127
      outData[j + 1] = 127
      outData[j + 2] = 127
      outData[j + 3] = 255
    }
    return out
  }

  // interpolated min/max value
  const iVMin = delta * vMin + imgMin
  const iVMax = delta * vMax + imgMin

  const iDelta = 255 / (iVMax - iVMin)

  let gray
  // eslint-disable-next-line no-plusplus
  for (let i = 0, j = 0; i < len; i++, j += 4) {
    gray = (inData[i] - iVMin) * iDelta

    // Note : value of "gray" will be automatically clamped to the nearest int between 0 and 255
    outData[j] = gray
    outData[j + 1] = gray
    outData[j + 2] = gray
    outData[j + 3] = 255
  }

  return out
}

export const getImageFromImageData = (imageData) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = imageData.width
  canvas.height = imageData.height
  ctx.putImageData(imageData, 0, 0)

  const image = new Image()
  image.src = canvas.toDataURL()
  image.width = imageData.width
  image.height = imageData.height
  return image
}

export const resizeImageToImageData = (image, newWidth, newHeight) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = newWidth
  canvas.height = newHeight
  ctx.drawImage(image, 0, 0, newWidth, newHeight)

  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
}

export const getImageDataFromImage = (image) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  ctx.drawImage(image, 0, 0)

  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
}
