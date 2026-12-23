import {encode} from 'rlp'
import {FlipType} from '../../shared/types'
import {areSame, areEqual, areEqualExceptOne} from '../../shared/utils/arr'
import {submitFlip} from '../../shared/api/dna'
import i18n from '../../i18n'

export const FLIP_LENGTH = 4

export const DEFAULT_FLIP_ORDER = [0, 1, 2, 3]

const perm = (arr) => {
  const ret = []
  for (let i = 0; i < arr.length; i += 1) {
    const rest = perm(arr.slice(0, i).concat(arr.slice(i + 1)))
    if (!rest.length) {
      ret.push([arr[i]])
    } else {
      for (let j = 0; j < rest.length; j += 1) {
        ret.push([arr[i]].concat(rest[j]))
      }
    }
  }
  return ret
}

const randomNumber = () => {
  const buf = new Uint32Array(1)
  window.crypto.getRandomValues(buf)
  return buf[0]
}

const randomPerm = (arr) => {
  const output = perm(arr)
  return output[randomNumber() % output.length]
}

function shufflePics(pics, shuffledOrder) {
  const seed = randomPerm(DEFAULT_FLIP_ORDER)
  const newPics = []
  const firstOrder = new Array(FLIP_LENGTH)

  seed.forEach((value, idx) => {
    newPics.push(pics[value])
    firstOrder[value] = idx
  })

  const secondOrder = shuffledOrder.map((value) => firstOrder[value])

  return {
    pics: newPics,
    orders:
      randomNumber() % 2 === 0
        ? [firstOrder, secondOrder]
        : [secondOrder, firstOrder],
  }
}

export function flipToHex(pics, order) {
  const shuffled = shufflePics(pics, order)

  const publicRlp = encode([
    shuffled.pics
      .slice(0, 2)
      .map((src) =>
        Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0))
      ),
  ])

  const privateRlp = encode([
    shuffled.pics
      .slice(2)
      .map((src) =>
        Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0))
      ),
    shuffled.orders,
  ])
  return [publicRlp, privateRlp].map((x) => `0x${x.toString('hex')}`)
}

export function updateFlipType(flips, {id, type}) {
  return flips.map((flip) =>
    flip.id === id
      ? {
          ...flip,
          type,
          ref: flip.ref,
        }
      : flip
  )
}

export function updateFlipTypeByHash(flips, {hash, type}) {
  return flips.map((flip) =>
    flip.hash === hash
      ? {
          ...flip,
          type,
          ref: flip.ref,
        }
      : flip
  )
}

export async function publishFlip({
  keywordPairId,
  protectedImages,
  originalOrder,
  order,
  adversarialImageId,
  orderPermutations,
  hint,
}) {
  if (protectedImages.some((x) => !x))
    throw new Error(i18n.t('You must use 4 images for a flip'))

  const flips = global.flipStore.getFlips()

  if (
    flips.some(
      (flip) =>
        flip.type === FlipType.Published &&
        flip.protectedImages &&
        areSame(flip.protectedImages, protectedImages)
    )
  )
    throw new Error(i18n.t('You already submitted this flip'))

  if (
    areEqual(order, hint ? DEFAULT_FLIP_ORDER : originalOrder) ||
    areEqualExceptOne(
      hint ? DEFAULT_FLIP_ORDER : originalOrder,
      order,
      adversarialImageId
    )
  )
    throw new Error(i18n.t('You must shuffle flip before submit'))

  const [publicHex, privateHex] = flipToHex(
    hint ? protectedImages : originalOrder.map((num) => protectedImages[num]),
    hint ? order : orderPermutations
  )

  if (publicHex.length + privateHex.length > 2 * 1024 * 1024)
    throw new Error(i18n.t('Cannot submit flip, content is too big'))

  const {result, error} = await submitFlip(publicHex, privateHex, keywordPairId)

  if (error) {
    const {message} = error

    if (message.includes('candidate'))
      throw new Error(
        i18n.t(`It's not allowed to submit flips with your identity status`)
      )

    if (message.includes('ceremony'))
      throw new Error(
        i18n.t(`Can not submit flip during the validation session`)
      )

    throw new Error(message)
  }
  return result
}
