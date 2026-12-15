import {SOCIAL_CONTRACT, SOCIAL_FIRST_BLOCK, V12_CONTRACT} from './contract'
import {
  CACHE_VERSION,
  cacheFeed,
  checkNewBlocks,
  emptyCache,
  GROUPS_FROM,
  groupsPending,
  historyDone,
  messagesPending,
  mediaPending,
  readCache,
  scanMediaPosts,
  scanOlderMessages,
  withMessages,
  scannedShare,
  scanOlderBlocks,
  scanOlderGroups,
  scanState,
} from './scan'
import {a, b, post} from './test-helpers'
import {CURRENT_VERSION, HISTORY_START, SOCIAL_VERSIONS} from './versions'

// Ported from the phone app's SocialTest.kt: both apps read idena.social the same way.

/** Contract v12, current until contract v7 came (SOCIAL_FIRST_BLOCK): the scans saved before that are of it. */
const V12 = SOCIAL_VERSIONS.find(({name}) => name === 'v12')

/** A node whose head moves as `heads` says, one value per head() call (the last one repeats). */
function scriptedSource(heads, postsAt = {}, batch = 500) {
  let headCalls = 0
  const source = {
    ranges: [],
    versions: [],
    authorReads: [],
    batchSize: () => batch,
    head: async () => {
      const head = heads[Math.min(headCalls, heads.length - 1)]
      headCalls += 1
      return head
    },
    calls: async (from, to, version) => {
      source.ranges.push([from, to])
      source.versions.push(version?.name ?? CURRENT_VERSION.name)
      const posts = []
      for (let h = from; h <= to; h += 1) if (postsAt[h]) posts.push(postsAt[h])
      return {posts, tips: []}
    },
    authors: async (version) => {
      source.authorReads.push(version?.name ?? CURRENT_VERSION.name)
      return {1: `0x${source.authorReads.length}`}
    },
  }
  return source
}

describe('the scan', () => {
  it('starts at the head the first time', async () => {
    const source = scriptedSource([12000000])
    const cache = await checkNewBlocks(null, source)
    expect(source.ranges).toEqual([])
    expect(cache.low).toBe(12000001)
    expect(cache.high).toBe(12000000)
    expect(cache.authorsHeight).toBe(12000000)
    expect(scannedShare(cache)).toBe(0)
  })

  it('reads new blocks in batches up to the head', async () => {
    const start = {...emptyCache(11000000), authorsHeight: 11000000}
    const source = scriptedSource([11001200], {
      11000700: post('h', a, 'hi', 1, {height: 11000700}),
    })
    let saves = 0
    const cache = await checkNewBlocks(start, source, {
      save: () => {
        saves += 1
      },
    })
    expect(source.ranges).toEqual([
      [11000001, 11000500],
      [11000501, 11001000],
      [11001001, 11001200],
    ])
    expect(cache.high).toBe(11001200)
    expect(cache.authorsHeight).toBe(11001200)
    expect(cache.posts.map((p) => p.hash)).toEqual(['h'])
    expect(saves).toBe(4)
  })

  it('keeps its batches and the old authors when stopped', async () => {
    const start = {...emptyCache(1000), authors: {1: a}, authorsHeight: 1000}
    const source = scriptedSource([2200])
    let batches = 0
    const cache = await checkNewBlocks(start, source, {
      keepGoing: () => {
        batches += 1
        return batches <= 2
      },
    })
    expect(source.ranges).toEqual([
      [1001, 1500],
      [1501, 2000],
    ])
    expect(cache.high).toBe(2000)
    expect(source.authorReads).toEqual([])
    expect(cache.authorsHeight).toBe(1000)
    expect(cache.authors).toEqual({1: a})
  })

  it('takes the authors only at a stable head', async () => {
    const start = {...emptyCache(100), authorsHeight: 100}
    // The head moves from 110 to 111 while the authors are read: the new block is read first.
    const source = scriptedSource([110, 111, 111, 111])
    const cache = await checkNewBlocks(start, source)
    expect(source.ranges).toEqual([
      [101, 110],
      [111, 111],
    ])
    expect(cache.authorsHeight).toBe(111)
    expect(cache.authors).toEqual({1: '0x2'})
  })

  it('keeps the likes and deletions of the v7 blocks the history reads', async () => {
    const like = {
      hash: 'l',
      height: SOCIAL_FIRST_BLOCK + 10,
      time: 1,
      index: 0,
      eventIndex: 0,
      from: '0xa',
      postId: 1,
      like: true,
    }
    const del = {
      hash: 'd',
      height: SOCIAL_FIRST_BLOCK + 11,
      time: 1,
      index: 0,
      eventIndex: 0,
      from: '0xa',
      postId: 2,
    }
    const source = {
      batchSize: () => 1000,
      calls: async () => ({
        posts: [],
        tips: [],
        likes: [like],
        deletes: [del],
        messages: [],
        keys: {},
      }),
      authors: async () => ({}),
    }
    const cache = await scanOlderBlocks(
      {...emptyCache(SOCIAL_FIRST_BLOCK + 800), low: SOCIAL_FIRST_BLOCK + 700},
      source
    )
    expect(cache.likes).toEqual([like])
    expect(cache.deletes).toEqual([del])
  })

  it('reads the history down through the older contract versions, one version per batch', async () => {
    let cache = {
      ...emptyCache(SOCIAL_FIRST_BLOCK + 800),
      low: SOCIAL_FIRST_BLOCK + 700,
    }
    const source = scriptedSource([0], {}, 300000)
    for (let i = 0; i < 20 && !historyDone(cache); i += 1)
      // eslint-disable-next-line no-await-in-loop
      cache = await scanOlderBlocks(cache, source)
    expect(source.ranges).toEqual([
      [SOCIAL_FIRST_BLOCK, SOCIAL_FIRST_BLOCK + 699],
      [SOCIAL_FIRST_BLOCK - 300000, SOCIAL_FIRST_BLOCK - 1],
      [SOCIAL_FIRST_BLOCK - 600000, SOCIAL_FIRST_BLOCK - 300001],
      [10929805, SOCIAL_FIRST_BLOCK - 600001],
      [10727655, 10929804],
      [10627018, 10727654],
      [10604687, 10627017],
      [10304687, 10604686],
      [10219188, 10304686],
      [10135621, 10219187],
    ])
    expect(source.versions).toEqual([
      'v17',
      'v12',
      'v12',
      'v12',
      'v11',
      'v10',
      'v9',
      'v5',
      'v5',
      'v1',
    ])
    // Each older version's authors once, with its first batch: they no longer change. v12's are read with its tail
    // (scan-v12.js), at the head its ids count from.
    expect(source.authorReads).toEqual(['v11', 'v10', 'v9', 'v5', 'v1'])
    expect(Object.keys(cache.olderAuthors)).toEqual([
      'v11',
      'v10',
      'v9',
      'v5',
      'v1',
    ])
    expect(cache.low).toBe(HISTORY_START)
    expect(historyDone(cache)).toBe(true)
    expect(scannedShare(cache)).toBe(1)
    expect(await scanOlderBlocks(cache, source)).toBe(cache)
    expect(SOCIAL_VERSIONS).toHaveLength(7)
  })

  it('keeps nothing of a failed batch', async () => {
    const start = {...emptyCache(1000), authorsHeight: 1000}
    const source = {
      ...scriptedSource([1600]),
      calls: async () => {
        throw new Error('the node dropped the request')
      },
    }
    await expect(checkNewBlocks(start, source)).rejects.toThrow('dropped')
    const old = {
      ...emptyCache(SOCIAL_FIRST_BLOCK + 800),
      low: SOCIAL_FIRST_BLOCK + 700,
    }
    await expect(scanOlderBlocks(old, source)).rejects.toThrow('dropped')
  })

  it('uses a saved cache of its version and contract only', () => {
    const cache = emptyCache(11000000)
    expect(readCache(JSON.parse(JSON.stringify(cache)))).toEqual(cache)
    expect(readCache({...cache, version: CACHE_VERSION + 1})).toBeNull()
    // A scan of v7 in an older version never was: none is read.
    expect(readCache({...cache, version: 3})).toBeNull()
    // A first version's scan (v12, then the current contract, only) goes on below its blocks; it becomes a scan of
    // v7, its blocks up to v7's first block read (v12's tail reads the rest of them).
    const {olderAuthors, likes, deletes, v12High, v12AuthorsHeight, ...first} =
      {
        ...cache,
        contract: V12_CONTRACT,
        version: 1,
        low: V12.from,
      }
    expect(olderAuthors).toEqual({})
    const read = readCache(first)
    expect(read).toEqual({
      ...first,
      contract: SOCIAL_CONTRACT,
      version: CACHE_VERSION,
      high: SOCIAL_FIRST_BLOCK - 1,
      olderAuthors: {},
      messages: [],
      messagesLow: first.high + 1,
      keys: {},
      onePartLow: first.low,
      // Where the marks of the blocks up to the switch stand: scan-v12.test.js.
      onePartTo: expect.any(Number),
      onePartMessagesLow: first.high + 1,
      mediaLow: first.low,
      mediaTo: expect.any(Number),
      mediaPending: [],
      likes: [],
      deletes: [],
      v12High: first.high,
      v12AuthorsHeight: null,
    })
    expect(historyDone(read)).toBe(false)
    // A scan of v12 in this version is no scan this build wrote.
    expect(readCache({...cache, contract: V12_CONTRACT})).toBeNull()
    expect(readCache({...cache, contract: '0x0'})).toBeNull()
    expect(readCache(null)).toBeNull()
  })
})

describe('the feed of the scan', () => {
  it('shows an older version once all its blocks are read, after the current posts', () => {
    const v1 = {...post('old', b, 'from v1', 10135700), version: 'v1'}
    const current = post('new', a, 'from now', 11000000, {height: 11000000})
    const cache = {
      ...emptyCache(11000000),
      low: 10219188,
      posts: [v1, current],
      authors: {1: a},
      authorsHeight: 11000000,
      olderAuthors: {v1: {1: b}},
    }
    // Not all of v1's blocks read yet: its posts wait (their ids count from its first post).
    expect(cacheFeed(cache).map(({id}) => id)).toEqual([1])
    expect(
      cacheFeed({...cache, low: HISTORY_START}).map(({id, call}) => [
        id,
        call.message,
      ])
    ).toEqual([
      [1, 'from now'],
      ['preV5:1', 'from v1'],
    ])
  })
})

describe('the scan state', () => {
  const node = {peers: 5, syncing: false, validation: false}
  const done = {
    ...emptyCache(11000000),
    low: HISTORY_START,
    authorsHeight: 11000000,
  }

  it('follows the node and the scan', () => {
    expect(scanState(node, 11000000, done)).toEqual({
      health: 'good',
      kind: 'upToDate',
    })
    expect(scanState(node, 11000003, done).health).toBe('good')
    expect(scanState(node, 11000004, done)).toEqual({
      health: 'warn',
      kind: 'behind',
      behind: 4,
    })
    expect(scanState({...node, peers: 0}, 11000000, done).kind).toBe('noPeers')
    expect(scanState(null, null, done).health).toBe('bad')
    expect(scanState({...node, syncing: true}, 11000000, done).kind).toBe(
      'syncing'
    )
    expect(scanState({...node, validation: true}, 11000000, done).health).toBe(
      'off'
    )
    expect(scanState(node, 11000000, null).kind).toBe('starting')
    const half = {
      ...done,
      low: HISTORY_START + Math.floor((11000000 - HISTORY_START) / 2),
    }
    expect(scanState(node, 11000000, half)).toMatchObject({
      kind: 'history',
      share: expect.closeTo(0.5, 2),
    })
  })
})

const messageAt = (height) => ({
  hash: `0xm${height}`,
  height,
  time: height * 20,
  index: 0,
  from: a,
  parts: ['p0', 'p1'],
  messageHash: '0'.repeat(64),
})

/** A node with a message at each height of `messagesAt`. */
function messageSource(messagesAt, batch = 1000) {
  const source = {
    ranges: [],
    versions: [],
    batchSize: () => batch,
    calls: async (from, to, version) => {
      source.ranges.push([from, to])
      source.versions.push(version?.name ?? CURRENT_VERSION.name)
      return {
        posts: [],
        tips: [],
        messages: messagesAt.filter((h) => h >= from && h <= to).map(messageAt),
        keys: {[a]: `04${'ab'.repeat(64)}`},
      }
    },
  }
  return source
}

describe('the private messages of the scan', () => {
  it('are read once from the blocks a scan read before them', async () => {
    // Heights of v12, the contract the scans before version 4 read.
    const {from} = V12
    // A version 2 scan: the whole history read, no message.
    let cache = readCache({
      ...emptyCache(from + 2500),
      contract: V12_CONTRACT,
      version: 2,
      low: HISTORY_START,
      authorsHeight: from + 2500,
      messages: undefined,
      messagesLow: undefined,
      keys: undefined,
    })
    expect(cache.version).toBe(CACHE_VERSION)
    expect(messagesPending(cache)).toBe(true)
    expect(cache.messagesLow).toBe(from + 2501)

    const source = messageSource([from + 10, from + 1500, from + 2400])
    while (messagesPending(cache))
      // eslint-disable-next-line no-await-in-loop
      cache = await scanOlderMessages(cache, source)
    // v12's blocks only (the older contracts have no message), newest first, read with v12.
    expect(source.ranges).toEqual([
      [from + 1501, from + 2500],
      [from + 501, from + 1500],
      [from, from + 500],
    ])
    expect(source.versions).toEqual(['v12', 'v12', 'v12'])
    expect(cache.messages.map(({height}) => height)).toEqual([
      from + 10,
      from + 1500,
      from + 2400,
    ])
    expect(cache.keys[a]).toBe(`04${'ab'.repeat(64)}`)
    expect(readCache(JSON.parse(JSON.stringify(cache)))).toEqual(cache)
  })

  it('are read with every block of a new scan', async () => {
    const start = {...emptyCache(12000000), authorsHeight: 12000000}
    expect(messagesPending(start)).toBe(false)
    const source = {
      ...messageSource([12000005]),
      head: async () => 12000010,
      authors: async () => ({}),
    }
    const cache = await checkNewBlocks(start, source)
    expect(cache.messages.map(({height}) => height)).toEqual([12000005])
    // Each message once.
    expect(withMessages(cache.messages, [messageAt(12000005)])).toHaveLength(1)
    // The history below reads them too, and leaves nothing pending.
    const older = await scanOlderBlocks(cache, {
      ...messageSource([11999500]),
      authors: async () => ({}),
    })
    expect(older.messages.map(({height}) => height)).toEqual([
      11999500, 12000005,
    ])
    expect(messagesPending(older)).toBe(false)
  })

  // A version 3 scan of v12 (groups came before v7).
  const groupsHigh = GROUPS_FROM + 2500
  const groupsBase = {
    ...emptyCache(groupsHigh),
    contract: V12_CONTRACT,
    version: 3,
    low: HISTORY_START,
    authorsHeight: groupsHigh,
    messages: [messageAt(GROUPS_FROM + 2400)],
  }

  it('of a version 3 scan: the blocks since groups read again for one part', async () => {
    const high = groupsHigh
    const base = groupsBase
    expect(high).toBeLessThan(SOCIAL_FIRST_BLOCK)
    // Its message pass done: the blocks since groups, newest first, then nothing.
    let cache = readCache({...base, messagesLow: V12.from})
    expect(cache.version).toBe(CACHE_VERSION)
    expect(groupsPending(cache)).toBe(true)
    expect(messagesPending(cache)).toBe(false)
    const source = messageSource([
      GROUPS_FROM - 10,
      GROUPS_FROM + 10,
      GROUPS_FROM + 2400,
    ])
    while (groupsPending(cache))
      // eslint-disable-next-line no-await-in-loop
      cache = await scanOlderGroups(cache, source)
    expect(source.ranges).toEqual([
      [GROUPS_FROM + 1501, high],
      [GROUPS_FROM + 501, GROUPS_FROM + 1500],
      [GROUPS_FROM, GROUPS_FROM + 500],
    ])
    expect(source.versions).toEqual(['v12', 'v12', 'v12'])
    // Each message once.
    expect(cache.messages.map(({height}) => height)).toEqual([
      GROUPS_FROM + 10,
      GROUPS_FROM + 2400,
    ])
    expect(readCache(JSON.parse(JSON.stringify(cache)))).toEqual(cache)
  })

  it('of a version 3 scan: down to its own message pass', async () => {
    const high = groupsHigh
    const base = groupsBase
    // Its message pass still going above GROUPS_FROM: only the blocks above where it stands; that pass reads the
    // others, one part included.
    const stood = GROUPS_FROM + 2000
    let going = readCache({...base, messagesLow: stood})
    const second = messageSource([])
    while (groupsPending(going))
      // eslint-disable-next-line no-await-in-loop
      going = await scanOlderGroups(going, second)
    expect(second.ranges).toEqual([[stood, high]])
    expect(messagesPending(going)).toBe(true)
  })

  it('of a version 3 scan below GROUPS_FROM: nothing to read again', () => {
    // A scan below GROUPS_FROM (a devnet): nothing to read again.
    expect(
      groupsPending(
        readCache({
          ...emptyCache(1000),
          contract: V12_CONTRACT,
          version: 3,
          low: 1,
        })
      )
    ).toBe(false)
  })

  it('read by a build before groups in between: only the blocks it added are read again', async () => {
    const top = GROUPS_FROM + 5000
    expect(top).toBeLessThan(SOCIAL_FIRST_BLOCK)
    // A v12 scan of a build with groups (version 3): blocks GROUPS_FROM + 2000..top, its messages all read.
    const ours = JSON.parse(
      JSON.stringify({
        ...emptyCache(top),
        contract: V12_CONTRACT,
        version: 3,
        low: GROUPS_FROM + 2000,
        messagesLow: GROUPS_FROM + 2000,
        onePartLow: GROUPS_FROM + 2000,
        onePartTo: top,
        onePartMessagesLow: GROUPS_FROM + 2000,
      })
    )
    expect(groupsPending(readCache(ours))).toBe(false)
    expect(readCache(ours).version).toBe(CACHE_VERSION)
    // The build before groups reads the scan (version 3, its own), adds 300 new blocks and 1,000 older ones, its
    // message pass going along, and keeps the marks as they were.
    const theirs = {
      ...ours,
      high: top + 300,
      low: GROUPS_FROM + 1000,
      messagesLow: GROUPS_FROM + 1000,
    }
    const back = readCache(JSON.parse(JSON.stringify(theirs)))
    expect(groupsPending(back)).toBe(true)
    const source = messageSource([])
    let cache = back
    while (groupsPending(cache))
      // eslint-disable-next-line no-await-in-loop
      cache = await scanOlderGroups(cache, source)
    // Its blocks, from the newest down (ours in between are read again with them: one range).
    expect(source.ranges[0]).toEqual([top - 699, top + 300])
    expect(source.ranges[source.ranges.length - 1][0]).toBe(GROUPS_FROM + 1000)
    // Read again, it asks nothing more.
    expect(groupsPending(readCache(JSON.parse(JSON.stringify(cache))))).toBe(
      false
    )
  })

  it('read by a build before groups whose message pass went on: those blocks are read again', async () => {
    const top = GROUPS_FROM + 5000
    // The history read down to GROUPS_FROM, the messages still to read below GROUPS_FROM + 3000.
    const ours = readCache({
      ...emptyCache(top),
      low: GROUPS_FROM,
      messagesLow: GROUPS_FROM + 3000,
      onePartLow: GROUPS_FROM,
      onePartTo: top,
      onePartMessagesLow: GROUPS_FROM + 3000,
    })
    expect(groupsPending(ours)).toBe(false)
    // The build before groups reads the messages of 1,000 more blocks, dropping the one-part calls.
    const back = readCache({...ours, messagesLow: GROUPS_FROM + 2000})
    expect([back.groupsFloor, back.groupsLow]).toEqual([
      GROUPS_FROM + 2000,
      GROUPS_FROM + 3000,
    ])
  })
})

describe('the media of posts read before B-311', () => {
  // Heights of the current contract: H + n.
  const H = CURRENT_VERSION.from
  const withMedia = (hash, height) => ({
    ...post(hash, a, 'look', height, {hasMedia: true}),
    media: 'ipfs://bfirst',
    mediaType: 'image/webp',
  })
  const saved = (extra) => ({
    ...emptyCache(H + 1000),
    low: H + 100,
    high: H + 1000,
    posts: [
      withMedia('0x1', H + 200),
      post('0x2', b, 'text only', H + 300),
      withMedia('0x3', H + 900),
      withMedia('0x4', H + 950),
    ],
    ...extra,
  })

  it('are read again for a scan without the marks, the newest first', () => {
    const {mediaLow, mediaTo, mediaPending: none, ...unmarked} = saved()
    expect([mediaLow, mediaTo, none]).toEqual([H + 1001, H + 1000, []])
    const read = readCache(unmarked)
    expect(read.mediaPending).toEqual([H + 950, H + 900, H + 200])
    expect([read.mediaLow, read.mediaTo]).toEqual([H + 100, H + 1000])
    expect(mediaPending(read)).toBe(true)
  })

  it('only where an older build read blocks the marks do not cover', () => {
    // This build read H+250..H+920; an older build then read up to H+1000 (and down to H+100) and moved no mark.
    const read = readCache(
      saved({mediaLow: H + 250, mediaTo: H + 920, mediaPending: []})
    )
    expect(read.mediaPending).toEqual([H + 950, H + 200])
    // Read again with the marks it sets: nothing more.
    expect(readCache(JSON.parse(JSON.stringify(read))).mediaPending).toEqual([
      H + 950,
      H + 200,
    ])
    // A scan this build read whole: nothing to read again.
    expect(
      readCache(saved({mediaLow: H + 100, mediaTo: H + 1000})).mediaPending
    ).toEqual([])
  })

  it('take each post again with all its media in one read, and keep the others', async () => {
    const again = {
      ...withMedia('0x4', H + 950),
      more: [{media: 'ipfs://bsecond', mediaType: 'video/mp4'}],
    }
    const reads = []
    const source = {
      callsAt: async (heights, version) => {
        reads.push([heights, version.name])
        return {posts: heights.includes(H + 950) ? [again] : [], tips: []}
      },
    }
    const saves = []
    const cache = readCache(saved({mediaLow: H + 250, mediaTo: H + 920}))
    const next = await scanMediaPosts(cache, source, {
      save: (value) => saves.push(value),
    })
    expect(reads).toEqual([[[H + 950, H + 200], CURRENT_VERSION.name]])
    expect(next.posts.find(({hash}) => hash === '0x4').more).toEqual(again.more)
    expect(next.posts.map(({hash}) => hash)).toEqual([
      '0x1',
      '0x2',
      '0x3',
      '0x4',
    ])
    expect(next.mediaPending).toEqual([])
    expect(saves).toHaveLength(1)
    expect(await scanMediaPosts(next, source)).toBe(next)
  })

  it('read one contract version at a time, and put a failed read at the end', async () => {
    const older = SOCIAL_VERSIONS[1]
    const cache = {
      ...readCache(saved({mediaLow: H + 250, mediaTo: H + 920})),
      mediaPending: [H + 950, older.from, H + 200],
    }
    const saves = []
    const failing = {
      callsAt: async (heights, version) => {
        saves.push(['read', heights, version.name])
        throw new Error('timeout')
      },
    }
    await expect(
      scanMediaPosts(cache, failing, {save: (value) => saves.push(value)})
    ).rejects.toThrow('timeout')
    expect(saves[0]).toEqual(['read', [H + 950, H + 200], CURRENT_VERSION.name])
    expect(saves[1].mediaPending).toEqual([older.from, H + 950, H + 200])
  })

  it('stay marked as read by the scans that go on', async () => {
    const source = scriptedSource([H + 1500])
    const cache = readCache(saved())
    const newer = await checkNewBlocks(cache, source)
    expect([newer.mediaLow, newer.mediaTo]).toEqual([H + 100, H + 1500])
  })
})
