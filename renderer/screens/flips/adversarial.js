/* eslint-disable no-plusplus */
// Which pictures the nonsense (adversarial) picture is made from, and its slot in the flip.
import {shuffle} from '../../shared/utils/arr'
import {resizeImageToDataUrl} from '../../shared/utils/image-canvas'

export async function prepareAdversarialImages(images, send) {
  const ids = shuffle(images ?? []).slice(0, 8)

  await Promise.all(
    ids.map((img, idx) =>
      resizeImageToDataUrl(img.thumbnail, {
        type: 'image/png',
        exact: false,
      }).then((nextUrl) => {
        if (nextUrl) {
          send('CHANGE_ADVERSARIAL', {
            image: nextUrl,
            currentIndex: idx,
          })
        }
      })
    )
  )
}

/**
 * Four of `images` for the nonsense picture, at random: four different slots, never an empty one; none when
 * fewer than four are set. The same picture may be in two slots.
 */
export function pickAdversarialSources(images) {
  const loaded = (images ?? []).filter(Boolean)
  if (loaded.length < 4) {
    return []
  }
  return shuffle(loaded).slice(0, 4)
}

/** `src` mirrored left to right, as a data URL. */
async function mirrorImage(src) {
  const image = new Image()
  image.src = src
  // eslint-disable-next-line no-promise-executor-return
  await new Promise((resolve) => (image.onload = resolve))
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  context.scale(-1, 1)
  context.drawImage(image, -image.width, 0)
  return canvas.toDataURL()
}

// Where the nonsense picture's sources come from (B-199), the protect step's choice: the story pictures, the
// web search's, or both mixed (the default, also for a choice saved by a later version).
export const ADVERSARIAL_SOURCES = ['both', 'search', 'story']

export function adversarialSourceChoice(value) {
  return ADVERSARIAL_SOURCES.includes(value) ? value : 'both'
}

// Whether the nonsense picture can use the picture search: not with 'story' (My pictures), so the search sites
// are not asked for pictures that would not be used.
export function adversarialSearchNeeded(source) {
  return adversarialSourceChoice(source) !== 'story'
}

/**
 * The pictures the nonsense picture is made from, by `source` (`adversarialSourceChoice`):
 * - 'search': the web search's; when it found fewer than four (search off, no results, no connection) those
 *   plus the story pictures;
 * - 'story': the story pictures; the search's only when there is no story picture;
 * - 'both': two of each, at random; what one side lacks is taken from the other.
 * Mirrored copies of the story pictures make up four (as the Android app does).
 */
export async function adversarialSources(
  adversarialImages,
  storyImages,
  {source = 'both', mirror = mirrorImage} = {}
) {
  const found = (adversarialImages ?? []).filter(Boolean)
  const story = (storyImages ?? []).filter(Boolean)
  let sources
  switch (adversarialSourceChoice(source)) {
    case 'search':
      if (found.length >= 4) return found
      sources = found.concat(story)
      break
    case 'story':
      if (!story.length) return found
      sources = [...story]
      break
    default: {
      // Two search pictures, story pictures up to four, then more search pictures if the story lacks some.
      const [searchA, searchB, ...moreSearch] = shuffle(found)
      sources = [searchA, searchB].filter(Boolean)
      sources.push(...shuffle(story).slice(0, 4 - sources.length))
      sources.push(...moreSearch.slice(0, 4 - sources.length))
    }
  }
  for (let i = 0; story.length && sources.length < 4; i++) {
    sources.push(await mirror(story[i % story.length]))
  }
  return sources
}

// The nonsense picture's slot, picked once when the editor opens (B-210): from the last slot, where a new flip has it,
// to a random one, so bots cannot count on it being last; a slot the user chose (any other) is kept. Gives the new
// `originalOrder` and `order`, the same order.
export function placeAdversarial(
  {originalOrder, adversarialImageId},
  random = Math.random
) {
  const position = originalOrder.findIndex(
    (elem) => elem === adversarialImageId
  )
  if (adversarialImageId === -1 || position !== originalOrder.length - 1) {
    return {}
  }
  const newPosition = Math.floor(random() * originalOrder.length)
  const userImages = originalOrder.filter((_, idx) => idx !== position)
  const newOrder = [
    ...userImages.slice(0, newPosition),
    adversarialImageId,
    ...userImages.slice(newPosition),
  ]
  return {originalOrder: newOrder, order: newOrder}
}
