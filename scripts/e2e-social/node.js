/* global BigInt */
// A stand-in for the node of the end-to-end tests: an HTTP server that answers the RPC methods the app calls,
// keeps what the app sends, and brings new blocks on demand. No key or address here is real.

const http = require('http')
const {createHash} = require('crypto')
const {addVotings} = require('./votings')

const hex = (bytes) => Buffer.from(bytes).toString('hex')
const text = (value) => `0x${hex(Buffer.from(value, 'utf8'))}`

/** A file's address: a version 1 CID (raw, sha2-256), which the app can read. */
const cidOf = (bytes) => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567'
  const cid = [
    1,
    0x55,
    0x12,
    32,
    ...createHash('sha256').update(bytes).digest(),
  ]
  const bits = cid.map((byte) => byte.toString(2).padStart(8, '0')).join('')
  return `b${bits
    .match(/.{1,5}/g)
    .map((five) => alphabet[parseInt(five.padEnd(5, '0'), 2)])
    .join('')}`
}

/** The accounts of the tests, each from a fixed private key: {address, pubkey, sign}. */
async function makeAccounts(names) {
  const {secp256k1} = await import('@noble/curves/secp256k1.js')
  // Comes with @noble/curves.
  // eslint-disable-next-line import/no-extraneous-dependencies
  const {keccak_256: keccak} = await import('@noble/hashes/sha3.js')
  return Object.fromEntries(
    names.map((name) => {
      const secret = createHash('sha256').update(`idena e2e ${name}`).digest()
      const key = secp256k1.getPublicKey(secret, false)
      return [
        name,
        {
          name,
          address: `0x${hex(keccak(key.slice(1)).slice(-20))}`,
          pubkey: `0x${hex(key)}`,
          // As dna_sign: r, s, then the recovery byte.
          sign: (message) => {
            const signed = secp256k1.sign(
              keccak(keccak(Buffer.from(message, 'utf8'))),
              secret,
              {prehash: false, format: 'recovered'}
            )
            return `0x${hex(signed.slice(1))}${hex(signed.slice(0, 1))}`
          },
        },
      ]
    })
  )
}

const uint128 = (value) => {
  const bytes = Buffer.alloc(16)
  bytes.writeBigUInt64LE(BigInt(value))
  return `0x${hex(bytes)}`
}

/** The node: `me` is its account, `accounts` everyone (makeAccounts), `contract` the Social contract. */
function createNode({me, accounts, contract, head}) {
  const files = new Map()
  const people = new Map(Object.values(accounts).map((a) => [a.address, a]))
  const state = {
    online: false,
    head,
    // What the app asked to send, and the files it fetched and stored.
    sent: [],
    fetched: [],
    stored: [],
    blocks: new Map(),
    unknown: new Set(),
    // The transfers the app asked for, and the hashes of the transactions a block holds.
    transfers: [],
    mined: new Set(),
    // What a transaction changes once a block holds it, by hash.
    effects: new Map(),
    // The profiles on IPFS, by address.
    profiles: {},
    // Who gives their Trust to an address: {address: [givers' addresses]}.
    trust: {},
    epoch: {
      epoch: 161,
      startBlock: head - 20000,
      currentPeriod: 'None',
      nextValidation: new Date(Date.now() + 4 * 864e5).toISOString(),
    },
  }

  const methods = {
    bcn_burntCoins: () => [],
    bcn_transactions: () => ({transactions: [], token: null}),
    bcn_syncing: () => ({
      syncing: false,
      currentBlock: state.head,
      highestBlock: state.head,
    }),
    bcn_lastBlock: () => ({
      hash: `0x${String(state.head).padStart(64, 'c')}`,
      height: state.head,
      timestamp: Math.floor(Date.now() / 1000),
    }),
    dna_epoch: () => state.epoch,
    dna_ceremonyIntervals: () => ({
      FlipLotteryDuration: 300,
      ShortSessionDuration: 120,
      LongSessionDuration: 1800,
    }),
    dna_getCoinbaseAddr: () => me.address,
    dna_identity: ([address = me.address] = []) => {
      const person = people.get(address.toLowerCase())
      const isMember = person && person.name !== 'stranger'
      return {
        address,
        state: isMember ? 'Human' : 'Undefined',
        age: isMember ? 30 : 0,
        stake: '100',
        pubkey: person?.pubkey ?? '',
        invites: 0,
        flips: [],
        requiredFlips: 0,
        invitees: [],
        profileHash: state.profiles[address.toLowerCase()] ?? '',
      }
    },
    dna_getBalance: () => ({
      balance: '150',
      stake: '100',
      nonce: 1,
      mempoolNonce: 1,
    }),
    dna_version: () => '1.1.2',
    dna_sign: ([message]) => me.sign(message),
    dna_storeToIpfs: () => '0x01',
    net_peers: () => [{}, {}, {}],
    bcn_feePerGas: () => '10000000000',
    bcn_estimateTx: () => ({txHash: '0x', txFee: '0.01'}),
    contract_estimateCall: () => ({
      success: true,
      error: '',
      gasUsed: 1000,
      gasCost: '0.01',
      txFee: '0.01',
    }),
    contract_call: ([call]) => {
      state.sent.push(call)
      return `0x${String(state.sent.length).padStart(64, 'e')}`
    },
    dna_sendTransaction: ([transfer]) => {
      state.transfers.push(transfer)
      return `0x${String(state.transfers.length).padStart(64, 'd')}`
    },
    // Known; in a block only once mineTx has put it there.
    bcn_transaction: ([hash]) => ({
      hash,
      blockHash: `0x${(state.mined.has(hash) ? 'c' : '0').repeat(64)}`,
    }),
    // Only the names of the profiles contract: the claimed ones by address, and the holder of each.
    contract_readMap: ([, map, key]) => {
      const asked = Buffer.from(key.slice(2), 'hex').toString('utf8')
      const person = people.get(asked)
      if (map === 'a:' && person && person.name !== 'stranger')
        return person.name
      const holder = Object.values(accounts).find((a) => a.name === asked)
      if (map === 'n:' && holder) return holder.address
      if (map === 'k:' && state.trust[asked])
        return String(state.trust[asked].length)
      throw new Error('data is nil')
    },
    contract_iterateMap: ([, prefix]) => ({
      items: (state.trust[/^t:(0x[0-9a-f]{40}):$/.exec(prefix)?.[1]] ?? []).map(
        (giver) => ({key: giver, value: String(state.epoch.epoch)})
      ),
      continuationToken: null,
    }),
    bcn_blocksWithAddress: ([{address, from, to}]) =>
      address.toLowerCase() === contract.toLowerCase()
        ? [...state.blocks.keys()].filter((h) => h >= from && h <= to)
        : [],
    bcn_contractCalls: ([{contract: asked, heights}]) =>
      asked.toLowerCase() === contract.toLowerCase()
        ? heights.flatMap((height) => state.blocks.get(height) ?? [])
        : [],
    ipfs_get: ([cid]) => {
      state.fetched.push(cid)
      if (!files.has(cid)) throw new Error('timeout while reading data')
      return `0x${hex(files.get(cid))}`
    },
    ipfs_cid: ([data]) => cidOf(Buffer.from(data.slice(2), 'hex')),
    ipfs_add: ([data]) => {
      const bytes = Buffer.from(data.slice(2), 'hex')
      const cid = cidOf(bytes)
      files.set(cid, bytes)
      state.stored.push(cid)
      return cid
    },
  }

  const answer = ({id = 1, method, params = []}) => {
    if (!methods[method]) {
      state.unknown.add(method)
      return {
        id,
        error: {
          message: `the method ${method} does not exist/is not available`,
        },
      }
    }
    try {
      return {id, result: methods[method](params)}
    } catch (error) {
      return {id, error: {message: error.message}}
    }
  }

  const server = http.createServer((request, response) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers).end()
      return
    }
    const chunks = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => {
      if (!state.online) {
        response.writeHead(503, headers).end()
        return
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      response
        .writeHead(200, {...headers, 'content-type': 'application/json'})
        .end(
          JSON.stringify(Array.isArray(body) ? body.map(answer) : answer(body))
        )
    })
  })

  const node = {
    state,
    // A test adds its own answers here, or replaces one.
    methods,
    /** Puts a transaction in a new block. */
    mineTx(hash) {
      state.mined.add(hash)
      state.effects.get(hash)?.()
      state.effects.delete(hash)
      state.head += 1
    },
    /** Keeps a file on the stand-in's IPFS: its ipfs:// address. */
    addFile(bytes) {
      const cid = cidOf(bytes)
      files.set(cid, bytes)
      return `ipfs://${cid}`
    },
    /** Brings a block with a new post, as contract v7 announces it. */
    minePost({id, author, message}) {
      state.head += 1
      state.blocks.set(state.head, [
        {
          hash: `0x${String(id).padStart(64, 'b')}`,
          height: state.head,
          timestamp: Math.floor(Date.now() / 1000),
          index: 0,
          from: author.address,
          method: 'makePost',
          args: [text(JSON.stringify({message}))],
          success: true,
          events: [
            {
              contract,
              event: 'makePost',
              args: [author.address, uint128(id), '0x', '0x'],
            },
          ],
        },
      ])
    },
    listen: () =>
      new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () =>
          resolve(`http://127.0.0.1:${server.address().port}`)
        )
      }),
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
  addVotings(node, {me})
  return node
}

module.exports = {createNode, makeAccounts}
