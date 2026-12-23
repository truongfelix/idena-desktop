import {FlipType} from '../../shared/types'

export function getRandomKeywordPair() {
  function getRandomInt(min, max) {
    // eslint-disable-next-line no-param-reassign
    min = Math.ceil(min)
    // eslint-disable-next-line no-param-reassign
    max = Math.floor(max)
    return Math.floor(Math.random() * (max - min)) + min
  }

  return {id: 0, words: [getRandomInt(3300, 3939), getRandomInt(3300, 3939)]}
}

// The keyword pairs a new flip can use, from the identity's pairs (the page waits for the identity, B-201): those
// neither used nor in a flip being published; a random pair when none is left (or the identity has none).
export function newFlipKeywords(flipKeyWordPairs, persistedFlips = []) {
  const availableKeywords = (
    Array.isArray(flipKeyWordPairs) ? flipKeyWordPairs : []
  ).filter(
    ({id, used}) => !used && !isPendingKeywordPair(persistedFlips ?? [], id)
  )
  if (availableKeywords.length === 0) {
    return {keywordPairId: 0, availableKeywords: [getRandomKeywordPair()]}
  }
  return {keywordPairId: availableKeywords[0].id, availableKeywords}
}

export function isPendingKeywordPair(flips, id) {
  return flips.find(
    ({type, keywordPairId}) =>
      type === FlipType.Publishing && keywordPairId === id
  )
}

/** @param {Array<{name: string}>} keywords */
export function formatKeywords(keywords) {
  return keywords
    .map(({name: [f, ...rest]}) => (f ?? '').toUpperCase() + rest.join(''))
    .join(' / ')
}
