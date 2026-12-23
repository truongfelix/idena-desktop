import {decode} from 'rlp'
import {fetchFlip} from '../../shared/api/dna'
import apiClient from '../../shared/api/api-client'
import {filterReadyFlips} from './utils'
import {forEachAsync, wait} from '../../shared/utils/fn'
import {loadKeyword} from '../../shared/utils/utils'

export function fetchFlips(hashes, cb, delay = 0) {
  global.logger.debug(`Calling flip_get rpc for hashes`, hashes)
  return forEachAsync(hashes, (hash) =>
    fetchFlip(hash)
      .then(({result, error}) => {
        global.logger.debug(`Get flip_get response`, hash)
        cb({
          type: 'FLIP',
          flip: {
            ...decodeFlip({...result}),
            hash,
            fetched: !!result && !error,
            missing: !!error,
          },
        })
      })
      .then(() => (delay > 0 ? wait(delay) : Promise.resolve()))
      .catch(() => {
        global.logger.debug(`Catch flip_get reject`, hash)
        cb({
          type: 'FLIP',
          flip: {
            hash,
            fetched: false,
          },
        })
      })
  )
}

function decodeFlip({hash, hex, publicHex, privateHex}) {
  try {
    let images
    let orders

    if (privateHex && privateHex !== '0x') {
      ;[images] = decode(publicHex || hex)
      let privateImages
      ;[privateImages, orders] = decode(privateHex)
      images = images.concat(privateImages)
    } else {
      ;[images, orders] = decode(hex)
    }

    return {
      hash,
      decoded: true,
      images: images.map((buffer) =>
        URL.createObjectURL(new Blob([buffer], {type: 'image/png'}))
      ),
      orders: orders.map((order) => order.map(([idx = 0]) => idx)),
      hex: '',
    }
  } catch {
    return {
      hash,
      decoded: false,
    }
  }
}

async function fetchWords(hash) {
  return (
    await apiClient().post('/', {
      method: 'flip_words',
      params: [hash],
      id: 1,
    })
  ).data
}

export function fetchKeywords(longFlips) {
  return Promise.all(
    filterReadyFlips(longFlips).map(({hash}) =>
      fetchWords(hash)
        .then(async ({result}) => ({
          hash,
          words: await Promise.all(
            result?.words.map(async (id) => ({
              id,
              ...(await loadKeyword(id)),
            })) ?? []
          ),
        }))
        .catch(() => ({hash}))
    )
  )
}
