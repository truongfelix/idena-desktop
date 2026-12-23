/* eslint-disable no-plusplus */
/* eslint-disable no-shadow */
// The adversarial noise on the pictures of a flip.
import ImageAccess from './ImageAccess'
import {applyGrain, applyHue, noiseEffects, randomNoiseEffects} from './noise'
import {resizeImageToDataUrl} from '../../shared/utils/image-canvas'
import {blurToWatershed} from './watershed'
import {
  convertImageDataToGray,
  getImageData,
  getImageFromImageData,
  getImageDataFromImage,
} from './image-data'
import {adversarialSources} from './adversarial'
import {getAdversarialImage} from './adversarial-image'

const StackBlur = require('stackblur-canvas')

// The picture with the adversarial noise: `effects` (noise.js) are the controls' values, random when left out.
export async function protectFlipImage(imgSrc, effects = randomNoiseEffects()) {
  const {mirror, grain, hue} = noiseEffects(effects)
  const blurValue = 2

  let palette = []
  try {
    // eslint-disable-next-line global-require
    const extractColors = require('extract-colors').default
    palette = await extractColors(imgSrc)
    // eslint-disable-next-line no-empty
  } catch (e) {}

  const watershed = (image, imgW, imgH) => {
    const getOverlayImg = (image) => {
      const img = image
      const {data} = img
      const len = data.length
      for (let i = 0; i < len; i++) data[i] = data[i] === 0 ? 1 : 0

      return img
    }

    const maxSize = Math.max(imgW, imgH)
    const imageNOCV = ImageAccess.fromHTMLImage(
      image,
      maxSize,
      maxSize,
      'stretch'
    )

    /* Create mesh and get ImageData mesh from ImageAccess img */
    const watershedImageAccess = blurToWatershed(imageNOCV)
    const watershedMesh = getOverlayImg(watershedImageAccess)
    const imgDataWatershed = getImageData(watershedMesh)

    return imgDataWatershed
  }

  const img = new Image()
  img.src = imgSrc
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (img.onload = resolve))

  const editedImageData = getImageDataFromImage(img)
  const resultImageData = getImageDataFromImage(img)

  // Get blurred gray image
  convertImageDataToGray(editedImageData)
  StackBlur.imageDataRGBA(
    editedImageData,
    0,
    0,
    editedImageData.width,
    editedImageData.height,
    blurValue
  )
  const blurredImage = getImageFromImageData(editedImageData)
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (blurredImage.onload = resolve))

  // Create mesh
  const watershedImageData = watershed(blurredImage, img.width, img.height)
  applyGrain(resultImageData.data, watershedImageData.data, palette, grain)
  applyHue(resultImageData.data, hue)

  // Draw it
  const resultCanvas = document.createElement('canvas')
  const resultCanvasContext = resultCanvas.getContext('2d')
  resultCanvas.width = resultImageData.width
  resultCanvas.height = resultImageData.height

  const protectedImage = getImageFromImageData(resultImageData)
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (protectedImage.onload = resolve))
  resultCanvasContext.scale(mirror ? -1 : 1, 1)
  resultCanvasContext.drawImage(
    protectedImage,
    mirror ? resultImageData.width * -1 : 0,
    0,
    resultImageData.width,
    resultImageData.height
  )
  return resultCanvas.toDataURL()
}

export async function protectFlip({
  images,
  originalOrder,
  adversarialImageId,
  adversarialImage,
  adversarialImages,
  adversarialSource,
}) {
  const protectedFlips = []
  // Each picture's noise, for the Protect step's controls (B-213).
  const effects = []
  let adversarialImg = ''
  const adversarialIndex = originalOrder.findIndex(
    (idx) => idx === adversarialImageId
  )

  for (let i = 0; i < images.length; i++) {
    if (images[i]) {
      effects[i] = randomNoiseEffects()
      const protectedImageSrc = await protectFlipImage(images[i], effects[i])
      protectedFlips[i] = protectedImageSrc
    } else if (i === originalOrder[adversarialIndex]) {
      let adversarialImageSrc
      if (adversarialImage) {
        adversarialImageSrc = adversarialImage
      } else {
        adversarialImageSrc = await getAdversarialImage(
          await adversarialSources(adversarialImages, images, {
            source: adversarialSource,
          })
        )
        adversarialImg = adversarialImageSrc?.slice()
      }
      if (adversarialImageSrc) {
        effects[i] = randomNoiseEffects()
        protectedFlips[i] = await protectFlipImage(
          adversarialImageSrc,
          effects[i]
        )
      } else {
        protectedFlips[i] = undefined
      }
    } else {
      protectedFlips[i] = images[i]
    }
  }

  const compressedImages = await Promise.all(
    protectedFlips.map((image) =>
      image
        ? resizeImageToDataUrl(image, {
            width: 240,
            height: 180,
            type: 'image/jpeg',
            quality: 0.6,
            exact: true,
          })
        : image
    )
  )

  return {
    protectedImages: compressedImages,
    // The nonsense picture's source, kept (or new): its noise can be changed later without a new picture (B-213).
    adversarialImage: adversarialImg || adversarialImage || '',
    noise: Array.from({length: images.length}, (_, i) => effects[i] ?? null),
  }
}
