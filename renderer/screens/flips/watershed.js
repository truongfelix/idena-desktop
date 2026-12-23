/* eslint-disable no-plusplus */
/* eslint-disable block-scoped-var */
/* eslint-disable prefer-destructuring */
/* eslint-disable no-use-before-define */
// Finds the edges between the areas of a gray picture (watershed algorithm).
import ImageAccess from './ImageAccess'

/** ** Global variables *** */
const WSHED = 0
const MAXBASINS = 20000 // you can increase this number
const stack = [] // the queue
let levels = 0 // the number of gray levels
let nx
let ny
let stop = false
let outPixels = []

/*
 *	creates histogram of image
 *	result in array h
 */
const hist = function (image, h) {
  let v

  for (let i = 0; i <= 255; i++) {
    h[i] = 0
  }

  for (let x = 1; x < nx - 1; x++) {
    for (let y = 1; y < ny - 1; y++) {
      v = Math.floor(image.getPixel(x, y))
      h[v]++
    }
  }

  return h
}

/*
 *	creates frequency function
 *	and memory position of histogram h
 *	calculates min/max gray values
 *	calculates the number of gray levels (storred in global variable!)
 *	result in arrays frq, pos, hmin, hmax,
 *
 */
const frqfunc = function (h, frq, pos) {
  levels = 0
  frq[0] = h[0]
  if (h[0] !== 0) {
    levels++
  }
  // eslint-disable-next-line no-var,vars-on-top
  for (var i = 1; i < 256; i++) {
    frq[i] = h[i] + frq[i - 1]
    if (h[i] !== 0) {
      levels++
    }
  }

  pos[0] = 0
  pos[1] = h[0]
  for (i = 2; i < 256; i++) {
    pos[i] = h[i - 1] + pos[i - 1]
  }
}

/*
 *	sorts pixel values in image based on memory (=position in array)
 *		needed (calculated by frqfunc)
 *	results stored in arrays: PixelValue, pixelX, pixelY, pixelPos
 */
const sort = function (image, pos, pixelValue, pixelX, pixelY, pixelPos) {
  let v
  const len = pos.length
  const position = []

  for (let i = 0; i < len; i++) {
    position[i] = pos[i]
  }

  for (let x = 1; x < nx - 1; x++) {
    for (let y = 1; y < ny - 1; y++) {
      v = Math.floor(image.getPixel(x, y))
      pixelValue[position[v]] = v
      pixelX[position[v]] = x
      pixelY[position[v]] = y
      pixelPos[x][y] = position[v]
      position[v]++
    }
  }
}

/*
 *	THE ACTUAL WATERSHED 4-connected
 */
const flooding4 = function (
  input,
  h,
  pos,
  pixelValue,
  pixelX,
  pixelY,
  pixelPos
) {
  const output = new ImageAccess(nx, ny)

  const size = nx * ny

  const fWSHED = 0
  const fINIT = 1
  const fMASK = 2
  const fINQUEUE = 3

  const neigh = []
  let gray = Math.floor(pixelValue[0]) // the (first) gray value to consider
  let flag = false
  let currentLabel = 10.0

  // lookup table neighbors
  const xx = [0, -1, 1, 0, 0]
  const yy = [-1, 0, 0, 1, 4]

  outPixels = output.data
  // eslint-disable-next-line no-var,vars-on-top
  for (var i = 0; i < size; i++) {
    outPixels[i] = fINIT
  }

  let xp
  let yp

  let pgray = 0
  for (let l = 1; l <= levels && !stop; l++) {
    // for all levels

    // the first run over all pixels of the current gray level
    // marks as MASK or eventually INQUEUE (if 'dangerous' pixel)
    // eslint-disable-next-line no-var,vars-on-top
    for (var j = 0; j < h[gray]; j++) {
      // flood all the pixels of the same value
      pgray = pos[gray] + j
      xp = pixelX[pgray]
      yp = pixelY[pgray]
      outPixels[xp + nx * yp] = fMASK
      getNeighborhood34connect(xp, yp, neigh)
      // eslint-disable-next-line no-var,vars-on-top
      for (var n = 0; n < 4; n++) {
        if (neigh[n] > 4.0 || neigh[n] === fWSHED) {
          outPixels[xp + nx * yp] = fINQUEUE
          stack.push(pgray)
        }
      }
    }

    // the second run
    // checks all the pixels INQUEUE (which are also in the FIFO)
    let p // pixel position in pixelValue, pixelX, pixelY
    while (stack.length) {
      // check the pixels inqueue untill empty
      p = stack[0]

      stack.shift()
      xp = pixelX[p]
      yp = pixelY[p]
      getNeighborhood34connect(xp, yp, neigh)
      for (n = 0; n < 4; n++) {
        if (neigh[n] > 9.0) {
          if (neigh[4] === fINQUEUE || (neigh[4] === fWSHED && flag)) {
            outPixels[xp + nx * yp] = neigh[n]
            neigh[4] = neigh[n]
          } else if (neigh[4] > 9.0 && neigh[4] !== neigh[n]) {
            outPixels[xp + nx * yp] = fWSHED
            neigh[4] = fWSHED
            flag = false
          }
        } else if (neigh[n] === fWSHED) {
          if (neigh[4] === fINQUEUE) {
            outPixels[xp + nx * yp] = fWSHED
            neigh[4] = fWSHED
            flag = true
          }
        } else if (neigh[n] === fMASK) {
          outPixels[xp + xx[n] + nx * (yp + yy[n])] = fINQUEUE
          neigh[n] = fINQUEUE
          stack.push(Math.floor(pixelPos[xp + xx[n]][yp + yy[n]]))
        }
      }
    }

    // the third run
    // checks for new minima by considering all the pixels that were marked MASK
    // (the others were treated above)
    for (j = 0; j < h[gray] && !stop; j++) {
      // all the pixels of the same value
      pgray = pos[gray] + j
      xp = pixelX[pgray]
      yp = pixelY[pgray]
      if (outPixels[xp + nx * yp] === fMASK) {
        stop = currentLabel++ > MAXBASINS
        stack.push(pgray)
        outPixels[xp + nx * yp] = currentLabel
        while (stack.length && !stop) {
          p = stack[0]
          stack.shift()
          getNeighborhood34connect(pixelX[p], pixelY[p], neigh)
          for (n = 0; n < 4; n++) {
            if (neigh[n] === fMASK) {
              xp = pixelX[p] + xx[n]
              yp = pixelY[p] + yy[n]
              stack.push(pixelPos[xp][yp])
              outPixels[xp + nx * yp] = currentLabel
            }
          }
        } // while
      }
    }
    // gray is set to the next gray value ('if' for not get outside the table)
    if (pos[gray] + h[gray] < nx * ny - nx - nx - ny - ny + 4)
      gray = Math.floor(pixelValue[pos[gray] + h[gray]])
  }

  for (i = 0; i < nx; i++) {
    j = ny - 1
    outPixels[i] = WSHED
    outPixels[i + j * nx] = WSHED
  }
  for (j = 0; j < size; j += nx) {
    i = nx - 1
    outPixels[j] = WSHED
    outPixels[i + j] = WSHED
  }

  return output
} //  END OF FLOODING

/*
 * Get a 4-connected neighborhood
 *	In neigh[0] there is the pixel(x, y-1)
 *	In neigh[1] there is the pixel(x-1, y)
 *	In neigh[2] there is the pixel(x+1, y)
 *	In neigh[3] there is the pixel(x, y+1)
 *	In neigh[4] there is the pixel(x, y)	// central point
 */
const getNeighborhood34connect = function (x, y, neigh) {
  let index = x + (y - 1) * nx
  neigh[0] = outPixels[index]
  index += nx - 1
  neigh[1] = outPixels[index]
  index += 2
  neigh[2] = outPixels[index]
  index += nx - 1
  neigh[3] = outPixels[index]
  index -= nx
  neigh[4] = outPixels[index]
}

export const blurToWatershed = (image) => {
  nx = image.width
  ny = image.height
  const h = [] // histogram
  const frq = [] // frequency of gray levels
  const pos = [] // position of the first pixel of a certain gray level in the sorted array
  const pixelValue = [] // gray value of the sorted pixel
  const pixelX = [] // original x position of the sorted pixel
  const pixelY = [] // original y position of the sorted pixel
  const pixelPos = [] // sorted position of the pixel (for reverse access)
  for (let i = 0; i < nx; i++) pixelPos[i] = []

  stop = false
  hist(image, h)
  frqfunc(h, frq, pos)
  sort(image, pos, pixelValue, pixelX, pixelY, pixelPos)
  const output = flooding4(image, h, pos, pixelValue, pixelX, pixelY, pixelPos)

  return output
}
