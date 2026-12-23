import {objectFilter} from './image-editor-model'

export const IMAGE_WIDTH = 440

export const IMAGE_HEIGHT = 330

const BLANK_IMAGE_DATAURL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVQYlWP4//8/AAX+Av5e8BQ1AAAAAElFTkSuQmCC'

export const BLANK_IMAGE =
  global.image &&
  global.image.resizeDataURLExact(
    BLANK_IMAGE_DATAURL,
    IMAGE_WIDTH,
    IMAGE_HEIGHT
  )

// `url` drawn with `brightness` applied, as a PNG data URL; `url` itself when the brightness is unchanged.
export async function withBrightness(url, brightness) {
  const filter = objectFilter({brightness})
  if (filter === 'none') return url
  const img = new Image()
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.filter = filter
  ctx.drawImage(img, 0, 0)
  return canvas.toDataURL('image/png')
}
