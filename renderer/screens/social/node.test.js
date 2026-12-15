import {
  socialRpc,
  BLOCKS_PER_CALL,
  FIRST_BATCH,
  MAX_BATCH,
  MIN_BATCH,
  isMissingMethod,
  nodeSocialSource,
} from './node'
import {SOCIAL_CONTRACT, V12_CONTRACT} from './contract'
import {SOCIAL_VERSIONS} from './versions'

// The v12 contract: its calls carry their content in their arguments, its post authors in its "p:" map.
const V12 = SOCIAL_VERSIONS.find(({name}) => name === 'v12')

const hex = (text) => `0x${Buffer.from(text, 'utf8').toString('hex')}`

/** A node answering by method; `delays` (seconds) moves the clock during bcn_blocksWithAddress. */
function scriptedNode(answers, delays = []) {
  let clock = 0
  const requests = []
  const call = async (method, params) => {
    requests.push({method, params})
    if (method === 'bcn_blocksWithAddress')
      clock += (delays.shift() || 0) * 1000
    const answer = answers[method]
    return typeof answer === 'function' ? answer(...(params || [])) : answer
  }
  return {call, requests, now: () => clock}
}

const makePost = (height, message) => ({
  height,
  timestamp: height,
  index: 0,
  hash: `0x${height}`,
  from: '0xAA',
  amount: '0.00001',
  method: 'makePost',
  args: [hex(JSON.stringify({message}))],
})

describe('the node source', () => {
  it('reads the calls of the blocks the filter finds, a few blocks per call', async () => {
    const heights = Array.from({length: 19}, (_, i) => 100 + i)
    const node = scriptedNode({
      bcn_blocksWithAddress: heights,
      bcn_contractCalls: ({heights: asked}) =>
        asked.map((h) => makePost(h, `post ${h}`)),
    })
    const {posts, tips} = await nodeSocialSource(node.call, node.now).calls(
      100,
      200,
      V12
    )
    expect(posts).toHaveLength(19)
    expect(tips).toEqual([])
    expect(node.requests[0]).toEqual({
      method: 'bcn_blocksWithAddress',
      params: [{address: V12_CONTRACT, from: 100, to: 200}],
    })
    const chunks = node.requests
      .filter(({method}) => method === 'bcn_contractCalls')
      .map(({params: [{contract, heights: asked, events}]}) => {
        expect(contract).toBe(V12_CONTRACT)
        // v12's calls are read from their arguments: no events asked.
        expect(events).toBeUndefined()
        return asked.length
      })
    expect(chunks).toEqual([BLOCKS_PER_CALL, BLOCKS_PER_CALL, 3])
  })

  it('reads the calls of given blocks in one call, the batch size unchanged (B-311)', async () => {
    const node = scriptedNode({
      bcn_contractCalls: ({heights: asked}) =>
        asked.map((h) => ({
          ...makePost(h, 'two'),
          args: [
            hex(
              JSON.stringify({
                message: 'two',
                media: ['ipfs://b1', 'ipfs://b2'],
                mediaType: ['image/webp', 'video/mp4'],
              })
            ),
          ],
        })),
    })
    const source = nodeSocialSource(node.call, node.now)
    const {posts} = await source.callsAt([300, 120], V12)
    expect(node.requests).toEqual([
      {
        method: 'bcn_contractCalls',
        params: [{contract: V12_CONTRACT, heights: [300, 120]}],
      },
    ])
    expect(posts.map(({height, more}) => [height, more?.length])).toEqual([
      [300, 1],
      [120, 1],
    ])
    expect(source.batchSize()).toBe(FIRST_BATCH)
    const empty = scriptedNode({bcn_contractCalls: null})
    expect(
      (await nodeSocialSource(empty.call, empty.now).callsAt([5])).posts
    ).toEqual([])
  })

  it('asks for no calls without blocks', async () => {
    const node = scriptedNode({bcn_blocksWithAddress: []})
    expect(await nodeSocialSource(node.call, node.now).calls(1, 2)).toEqual({
      posts: [],
      tips: [],
      likes: [],
      deletes: [],
      messages: [],
      keys: {},
    })
    expect(
      await nodeSocialSource(node.call, node.now).calls(1, 2, V12)
    ).toEqual({
      posts: [],
      tips: [],
      messages: [],
      keys: {},
    })
    expect(node.requests.map(({method}) => method)).toEqual([
      'bcn_blocksWithAddress',
      'bcn_blocksWithAddress',
    ])
  })

  it('checks more blocks while the node is quick, fewer when it is slow', async () => {
    const node = scriptedNode({bcn_blocksWithAddress: []}, [1, 1, 1, 1, 45, 15])
    const source = nodeSocialSource(node.call, node.now)
    expect(source.batchSize()).toBe(FIRST_BATCH)
    await source.calls(1, 2)
    expect(source.batchSize()).toBe(FIRST_BATCH * 2)
    await source.calls(1, 2)
    await source.calls(1, 2)
    await source.calls(1, 2)
    expect(source.batchSize()).toBe(MAX_BATCH)
    await source.calls(1, 2)
    expect(source.batchSize()).toBe(MAX_BATCH / 2)
    await source.calls(1, 2)
    expect(source.batchSize()).toBe(MAX_BATCH / 2)
  })

  it('checks fewer blocks after a failed call, down to a floor', async () => {
    const node = scriptedNode({
      bcn_blocksWithAddress: () => {
        throw new Error('Failed to fetch')
      },
    })
    const source = nodeSocialSource(node.call, node.now)
    for (let i = 0; i < 6; i += 1)
      // eslint-disable-next-line no-await-in-loop
      await expect(source.calls(1, 2)).rejects.toThrow('Failed to fetch')
    expect(source.batchSize()).toBe(MIN_BATCH)
  })

  it('tells a node without the methods', async () => {
    const missing = new Error(
      'the method bcn_contractCalls does not exist/is not available'
    )
    expect(isMissingMethod(missing)).toBe(true)
    expect(isMissingMethod(new Error('Failed to fetch'))).toBe(false)
    const node = scriptedNode({
      bcn_blocksWithAddress: () => {
        throw missing
      },
    })
    const source = nodeSocialSource(node.call, node.now)
    await expect(source.calls(1, 2)).rejects.toBe(missing)
    expect(source.batchSize()).toBe(FIRST_BATCH)
  })

  it('reads the post authors page by page', async () => {
    const pages = {
      null: {
        items: [
          {key: '0x01000000000000000000000000000000', value: hex('0xAA')},
        ],
        continuationToken: '0x01',
      },
      '0x01': {
        items: [
          {key: '0x02000000000000000000000000000000', value: hex('0xbb')},
        ],
        continuationToken: '0x',
      },
    }
    const node = scriptedNode({
      contract_iterateMap: (contract, prefix, token) => {
        expect(contract).toBe(V12_CONTRACT)
        expect(prefix).toBe('p:')
        return pages[token]
      },
    })
    expect(await nodeSocialSource(node.call, node.now).authors(V12)).toEqual({
      1: '0xaa',
      2: '0xbb',
    })
  })

  it('stops when the map pages repeat', async () => {
    const node = scriptedNode({
      contract_iterateMap: () => ({items: [], continuationToken: '0x01'}),
    })
    await expect(
      nodeSocialSource(node.call, node.now).authors(V12)
    ).rejects.toThrow('repeats')
  })

  it('reads the current contract (v7) with its events, and no author map', async () => {
    const node = scriptedNode({
      bcn_blocksWithAddress: [100],
      bcn_contractCalls: () => [],
      contract_iterateMap: () => {
        throw new Error('no map for v7')
      },
    })
    const source = nodeSocialSource(node.call, node.now)
    await source.calls(100, 200)
    await source.callsAt([150])
    expect(
      node.requests
        .filter(({method}) => method === 'bcn_contractCalls')
        .map(({params}) => params)
    ).toEqual([
      [{contract: SOCIAL_CONTRACT, heights: [100], events: true}],
      [{contract: SOCIAL_CONTRACT, heights: [150], events: true}],
    ])
    expect(await source.authors()).toEqual({})
    expect(node.requests.map(({method}) => method)).not.toContain(
      'contract_iterateMap'
    )
    // A node that leaves the events out is no node to read v7 with.
    const old = scriptedNode({
      bcn_blocksWithAddress: [100],
      bcn_contractCalls: () => [makePost(100, 'hi')],
    })
    await expect(
      nodeSocialSource(old.call, old.now).calls(100, 200)
    ).rejects.toThrow('does not return the events')
  })

  it('takes the head from the last block', async () => {
    const node = scriptedNode({bcn_lastBlock: {height: 11407000}})
    expect(await nodeSocialSource(node.call, node.now).head()).toBe(11407000)
  })
})

describe('a node call', () => {
  afterEach(() => {
    jest.useRealTimers()
    delete global.fetch
  })

  it('gives up after its timeout with an error that says so', async () => {
    jest.useFakeTimers()
    global.fetch = jest.fn(
      (url, {signal}) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () =>
            reject(new Error('signal is aborted without reason'))
          )
        })
    )
    const pending = socialRpc('bcn_blocksWithAddress', [], 5000)
    jest.advanceTimersByTime(5000)
    await expect(pending).rejects.toMatchObject({
      timeout: true,
      message: 'bcn_blocksWithAddress: no answer within 5 s',
    })
  })

  it("passes the node's error on", async () => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({error: {message: 'block 5 cannot be read'}}),
    }))
    await expect(socialRpc('bcn_contractCalls', [])).rejects.toThrow(
      'block 5 cannot be read'
    )
    global.fetch = jest.fn(async () => ({json: async () => ({result: 7})}))
    expect(await socialRpc('bcn_lastBlock')).toBe(7)
  })
})
