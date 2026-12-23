/* eslint-disable prefer-destructuring */
// Draws the nonsense (adversarial) picture from four others.
import ImageAccess from './ImageAccess'
import {blurToWatershed} from './watershed'
import {
  convertImageDataToGray,
  getImageData,
  getImageFromImageData,
  resizeImageToImageData,
  getImageDataFromImage,
} from './image-data'
import {pickAdversarialSources} from './adversarial'

const StackBlur = require('stackblur-canvas')

export async function getAdversarialImage(images) {
  const ING_WIDTH = 440
  const IMG_HEIGHT = 330

  const selectedImages = pickAdversarialSources(images)
  if (!selectedImages.length) {
    return ''
  }

  const imagesImageData = await Promise.all(
    selectedImages.map(async (imgSrc) => {
      const image = document.createElement('img')
      image.src = imgSrc
      // eslint-disable-next-line no-promise-executor-return
      await new Promise((resolve) => (image.onload = resolve))
      const imageData = resizeImageToImageData(image, ING_WIDTH, IMG_HEIGHT)
      return Promise.resolve(imageData)
    })
  )

  const randImageIndex = Math.floor(Math.random() * 4)
  let initialImgData
  const secondaryImageData = []
  // eslint-disable-next-line array-callback-return
  imagesImageData.map((imgData, idx) => {
    if (idx === randImageIndex) {
      initialImgData = imgData
    } else {
      secondaryImageData.push(imgData.data)
    }
  })
  const initialImageDataCopy = new Uint8ClampedArray(initialImgData.data)

  convertImageDataToGray(initialImgData)
  StackBlur.imageDataRGBA(
    initialImgData,
    0,
    0,
    initialImgData.width,
    initialImgData.height,
    8
  )
  const blurredImage = getImageFromImageData(initialImgData)
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (blurredImage.onload = resolve))

  const imageAccess = ImageAccess.fromHTMLImage(
    blurredImage,
    ING_WIDTH,
    ING_WIDTH,
    'stretch'
  )
  const watershedImageAccess = blurToWatershed(imageAccess)
  const sectorsImageData = getImageData(watershedImageAccess)
  const sectorsImage = getImageFromImageData(sectorsImageData)
  let palette0 = []
  let commonColor = 0
  const options = {
    pixels: 10000,
    distance: 0.1,
    saturationImportance: 0.2,
    splitPower: 10,
    colorValidator: (red, green, blue, alpha = 255) => alpha > 250,
  }
  try {
    // eslint-disable-next-line global-require
    const extractColors = require('extract-colors').default
    palette0 = await extractColors(sectorsImage.src, options)
    commonColor = palette0[0]
    palette0.sort((a, b) => a.red - b.red)
    // eslint-disable-next-line no-empty
  } catch (e) {}

  const nosenseImageData = getImageDataFromImage(sectorsImage)
  let nosensePixels = nosenseImageData.data

  // Recolor borders
  for (let i = 0; i < nosensePixels.length; i += 4) {
    if (nosensePixels[i] === 0) {
      if (i > ING_WIDTH * 4 && i < nosensePixels.length - ING_WIDTH * 4) {
        nosensePixels[i] = nosensePixels[i - 4]
        nosensePixels[i + 1] = nosensePixels[i - 4]
        nosensePixels[i + 2] = nosensePixels[i - 4]
      }
      if (i < ING_WIDTH * 4) {
        nosensePixels[i] = nosensePixels[i + ING_WIDTH * 4]
        nosensePixels[i + 1] = nosensePixels[i + ING_WIDTH * 4]
        nosensePixels[i + 2] = nosensePixels[i + ING_WIDTH * 4]
      }
      if (i > nosensePixels.length - ING_WIDTH * 4) {
        nosensePixels[i] = nosensePixels[i - ING_WIDTH * 4]
        nosensePixels[i + 1] = nosensePixels[i - ING_WIDTH * 4]
        nosensePixels[i + 2] = nosensePixels[i - ING_WIDTH * 4]
      }
    }
  }

  const nosenseImage = getImageFromImageData(nosenseImageData)
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (nosenseImage.onload = resolve))
  const resizedImageData = resizeImageToImageData(
    nosenseImage,
    ING_WIDTH,
    IMG_HEIGHT
  )
  const resizedImageDataCopy = new Uint8ClampedArray(resizedImageData.data)
  nosensePixels = resizedImageData.data

  // Paint sectors to images
  for (let i = 0; i < nosensePixels.length; i += 4) {
    if (nosensePixels[i] > 0) {
      let color =
        palette0.find((el) => nosensePixels[i] < el.red) || commonColor
      if (!color) {
        color = commonColor
      }
      const id = palette0.findIndex((el) => el === color) % 4
      switch (id) {
        case 0: // main image
          nosensePixels[i] = initialImageDataCopy[i]
          nosensePixels[i + 1] = initialImageDataCopy[i + 1]
          nosensePixels[i + 2] = initialImageDataCopy[i + 2]
          break
        case 1:
          nosensePixels[i] = secondaryImageData[0][i]
          nosensePixels[i + 1] = secondaryImageData[0][i + 1]
          nosensePixels[i + 2] = secondaryImageData[0][i + 2]
          break
        case 2:
          nosensePixels[i] = secondaryImageData[1][i]
          nosensePixels[i + 1] = secondaryImageData[1][i + 1]
          nosensePixels[i + 2] = secondaryImageData[1][i + 2]
          break
        case 3:
          nosensePixels[i] = secondaryImageData[2][i]
          nosensePixels[i + 1] = secondaryImageData[2][i + 1]
          nosensePixels[i + 2] = secondaryImageData[2][i + 2]
          break
        default:
          nosensePixels[i] = color.red
          nosensePixels[i + 1] = color.green
          nosensePixels[i + 2] = color.blue
          break
      }
    }
  }

  const getBluredColor = (leftColor, rightColor, modifier) =>
    (leftColor + rightColor * modifier) / (1 + modifier)

  // Try to blur
  for (let i = 0; i < resizedImageDataCopy.length; i += 4) {
    const color =
      palette0.find((el) => resizedImageDataCopy[i] < el.red) || commonColor
    const colorNext =
      palette0.find((el) => resizedImageDataCopy[i + 4] < el.red) || commonColor
    if (color !== colorNext) {
      if (i > ING_WIDTH * 4 && i < nosensePixels.length - ING_WIDTH * 4) {
        nosensePixels[i - 4] =
          (getBluredColor(nosensePixels[i - 8], nosensePixels[i + 4], 1 / 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 - 4],
              nosensePixels[i - ING_WIDTH * 4 - 4],
              1
            )) /
          2
        nosensePixels[i - 3] =
          (getBluredColor(nosensePixels[i - 7], nosensePixels[i + 5], 1 / 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 - 3],
              nosensePixels[i - ING_WIDTH * 4 - 3],
              1
            )) /
          2
        nosensePixels[i - 2] =
          (getBluredColor(nosensePixels[i - 6], nosensePixels[i + 6], 1 / 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 - 2],
              nosensePixels[i - ING_WIDTH * 4 - 2],
              1
            )) /
          2

        nosensePixels[i] =
          (getBluredColor(nosensePixels[i - 4], nosensePixels[i + 4], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4],
              nosensePixels[i - ING_WIDTH * 4],
              1
            )) /
          2
        nosensePixels[i + 1] =
          (getBluredColor(nosensePixels[i - 3], nosensePixels[i + 5], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 1],
              nosensePixels[i - ING_WIDTH * 4 + 1],
              1
            )) /
          2
        nosensePixels[i + 2] =
          (getBluredColor(nosensePixels[i - 2], nosensePixels[i + 6], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 2],
              nosensePixels[i - ING_WIDTH * 4 + 2],
              1
            )) /
          2

        nosensePixels[i + 4] =
          (getBluredColor(nosensePixels[i], nosensePixels[i + 8], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 4],
              nosensePixels[i - ING_WIDTH * 4 + 4],
              1
            )) /
          2
        nosensePixels[i + 5] =
          (getBluredColor(nosensePixels[i + 1], nosensePixels[i + 9], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 5],
              nosensePixels[i - ING_WIDTH * 4 + 5],
              1
            )) /
          2
        nosensePixels[i + 6] =
          (getBluredColor(nosensePixels[i + 2], nosensePixels[i + 10], 1) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 6],
              nosensePixels[i - ING_WIDTH * 4 + 6],
              1
            )) /
          2

        nosensePixels[i + 8] =
          (getBluredColor(nosensePixels[i], nosensePixels[i + 8], 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 8],
              nosensePixels[i - ING_WIDTH * 4 + 8],
              1
            )) /
          2
        nosensePixels[i + 9] =
          (getBluredColor(nosensePixels[i + 1], nosensePixels[i + 9], 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 9],
              nosensePixels[i - ING_WIDTH * 4 + 9],
              1
            )) /
          2
        nosensePixels[i + 10] =
          (getBluredColor(nosensePixels[i + 2], nosensePixels[i + 10], 2) +
            getBluredColor(
              nosensePixels[i + ING_WIDTH * 4 + 10],
              nosensePixels[i - ING_WIDTH * 4 + 10],
              1
            )) /
          2
      } else {
        nosensePixels[i - 4] = getBluredColor(
          nosensePixels[i - 8],
          nosensePixels[i + 4],
          1 / 2
        )
        nosensePixels[i - 3] = getBluredColor(
          nosensePixels[i - 7],
          nosensePixels[i + 5],
          1 / 2
        )
        nosensePixels[i - 2] = getBluredColor(
          nosensePixels[i - 6],
          nosensePixels[i + 6],
          1 / 2
        )

        nosensePixels[i] = getBluredColor(
          nosensePixels[i - 4],
          nosensePixels[i + 4],
          1
        )
        nosensePixels[i + 1] = getBluredColor(
          nosensePixels[i - 3],
          nosensePixels[i + 5],
          1
        )
        nosensePixels[i + 2] = getBluredColor(
          nosensePixels[i - 2],
          nosensePixels[i + 6],
          1
        )

        nosensePixels[i + 4] = getBluredColor(
          nosensePixels[i],
          nosensePixels[i + 8],
          1
        )
        nosensePixels[i + 5] = getBluredColor(
          nosensePixels[i + 1],
          nosensePixels[i + 9],
          1
        )
        nosensePixels[i + 6] = getBluredColor(
          nosensePixels[i + 2],
          nosensePixels[i + 10],
          1
        )

        nosensePixels[i + 8] = getBluredColor(
          nosensePixels[i],
          nosensePixels[i + 8],
          2
        )
        nosensePixels[i + 9] = getBluredColor(
          nosensePixels[i + 1],
          nosensePixels[i + 9],
          2
        )
        nosensePixels[i + 10] = getBluredColor(
          nosensePixels[i + 2],
          nosensePixels[i + 10],
          2
        )
      }
    }
  }

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = resizedImageData.width
  canvas.height = resizedImageData.height
  ctx.putImageData(resizedImageData, 0, 0)

  const resultImageSrc = canvas.toDataURL()
  return resultImageSrc
}
