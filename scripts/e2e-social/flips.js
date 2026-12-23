// The flips of the stand-in node (node.js), as idena-go answers for them: the keyword pairs of the identity, what the
// words are, and the flips it is asked to publish or to delete.

const {createHash} = require('crypto')

const WORDS = {
  3301: {Name: 'vase', Desc: 'a container for flowers'},
  3302: {Name: 'coffee', Desc: 'a hot dark drink'},
  3303: {Name: 'umbrella', Desc: 'it keeps the rain off'},
  3304: {Name: 'ladder', Desc: 'steps to climb'},
}

/**
 * Adds to `node` its flips. node.flips: `submitted` and `deleted` (what the app sent), `pairs`, and `refusal`, the
 * node's reason not to take the next submissions, when set.
 */
function addFlips(node) {
  const {methods, state} = node
  const identity = methods.dna_identity
  const flips = {
    submitted: [],
    deleted: [],
    pairs: [
      {words: [3301, 3302], used: false, id: 0},
      {words: [3303, 3304], used: false, id: 1},
    ],
    refusal: null,
    lastTx: null,
    // In a block: {hash, pairId}.
    published: [],
  }

  Object.assign(methods, {
    dna_identity: (params) => ({
      ...identity(params),
      madeFlips: flips.published.length,
      requiredFlips: 1,
      availableFlips: 2,
      flips: flips.published.map(({hash}) => hash),
      flipsWithPair: flips.published.map(({hash, pairId: pair}) => ({
        hash,
        pair,
      })),
      flipKeyWordPairs: flips.pairs,
    }),
    bcn_keyWord: ([index]) => {
      if (!WORDS[index]) throw new Error('index is out of range')
      return WORDS[index]
    },
    flip_submit: ([flip]) => {
      flips.submitted.push(flip)
      if (flips.refusal) throw new Error(flips.refusal)
      const count = flips.submitted.length
      const txHash = `0x${String(count).padStart(64, 'a')}`
      const hash = `bafkrei${createHash('sha256')
        .update(flip.publicHex)
        .digest('hex')}`
      flips.lastTx = txHash
      state.effects.set(txHash, () => {
        flips.published.push({hash, pairId: flip.pairId})
        flips.pairs = flips.pairs.map((pair) =>
          pair.id === flip.pairId ? {...pair, used: true} : pair
        )
      })
      return {txHash, hash}
    },
    flip_delete: ([hash]) => {
      flips.deleted.push(hash)
      return `0x${String(flips.deleted.length).padStart(64, '9')}`
    },
  })
  node.flips = flips
}

module.exports = {addFlips}
