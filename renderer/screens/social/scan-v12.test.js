import {LIKE, SOCIAL_CONTRACT, V12_CONTRACT} from './contract'
import {CACHE_VERSION, cacheFeed, emptyCache, readCache} from './scan'
import {
  V12,
  fromV12Cache,
  scanV12Tail,
  v12Feed,
  v12TailPending,
} from './scan-v12'
import {a, b, c, post, tip} from './test-helpers'
import {CURRENT_VERSION, HISTORY_START} from './versions'

// Contract v12 after contract v7 came at block CUT: a scan saved before (version 3, v12 the current contract) is
// converted, never scanned again; v12's tail (its calls up to the head, and its "p:" map there) is read once.

const CUT = CURRENT_VERSION.from

/** A post of v12 as a version 3 scan kept it (the current contract's: no version). */
const p12 = (hash, author, message, height, extra = {}) =>
  post(hash, author, message, height, {height, ...extra})

/** A scan of v12 saved by a build before v7 (version 3), its blocks HISTORY_START..high read. */
const savedV3 = (high, extra = {}) => ({
  contract: V12_CONTRACT,
  version: 3,
  low: HISTORY_START,
  high,
  posts: [
    {...post('old', c, 'from v11', 10800000), version: 'v11'},
    p12('before', a, 'before the switch', CUT - 50),
    ...(high >= CUT ? [p12('after', b, 'after the switch', CUT + 5)] : []),
  ],
  tips: [tip('t1', b, '1', '1', '1', CUT - 40)],
  authors: {1: a, 2: b},
  authorsHeight: high,
  olderAuthors: {v11: {1: c}},
  messages: [],
  messagesLow: HISTORY_START,
  keys: {[a]: '04aa'},
  onePartLow: HISTORY_START,
  onePartTo: high,
  onePartMessagesLow: HISTORY_START,
  mediaLow: HISTORY_START,
  mediaTo: high,
  mediaPending: [CUT + 3, CUT - 7],
  ...extra,
})

describe('a version 3 scan of v12', () => {
  it('read past the switch with its map at its high: v12 keeps the map, v7 scans from the switch', () => {
    const saved = savedV3(CUT + 100, {
      groupsFloor: CUT - 900,
      groupsLow: CUT + 50,
    })
    const read = fromV12Cache(saved, CACHE_VERSION)
    expect(read).toEqual({
      ...saved,
      contract: SOCIAL_CONTRACT,
      version: CACHE_VERSION,
      high: CUT - 1,
      posts: [
        saved.posts[0],
        {...saved.posts[1], version: 'v12'},
        {...saved.posts[2], version: 'v12'},
      ],
      tips: [{...saved.tips[0], version: 'v12'}],
      authors: {},
      authorsHeight: CUT - 1,
      olderAuthors: {v11: {1: c}, v12: {1: a, 2: b}},
      likes: [],
      deletes: [],
      v12High: CUT + 100,
      v12AuthorsHeight: CUT + 100,
      onePartTo: CUT - 1,
      mediaTo: CUT - 1,
      mediaPending: [CUT - 7],
      groupsLow: CUT,
    })
    expect(v12TailPending(read)).toBe(false)
  })

  it('stopped before its map was read at its high: the tail and the map are read again', () => {
    const read = fromV12Cache(
      savedV3(CUT + 100, {authorsHeight: CUT + 90}),
      CACHE_VERSION
    )
    expect(read.olderAuthors).toEqual({v11: {1: c}})
    expect(read.authorsHeight).toBe(CUT - 1)
    expect([read.v12High, read.v12AuthorsHeight]).toEqual([CUT + 100, null])
    expect(v12TailPending(read)).toBe(true)
  })

  it('saved before the switch: the tail from its high', () => {
    const below = fromV12Cache(savedV3(CUT - 200), CACHE_VERSION)
    expect(below.high).toBe(CUT - 1)
    expect(below.authorsHeight).toBe(CUT - 200)
    expect(below.olderAuthors).toEqual({v11: {1: c}})
    expect([below.v12High, below.v12AuthorsHeight]).toEqual([CUT - 200, null])
    expect(below.posts.map(({version}) => version)).toEqual(['v11', 'v12'])
    expect(v12TailPending(below)).toBe(true)
    // Its high on the block before the switch, its map read there: nothing of v12 left to read.
    const last = fromV12Cache(savedV3(CUT - 1), CACHE_VERSION)
    expect([last.v12High, last.v12AuthorsHeight]).toEqual([CUT - 1, CUT - 1])
    expect(last.olderAuthors.v12).toEqual({1: a, 2: b})
    expect(v12TailPending(last)).toBe(false)
  })

  it('is converted when the app reads it, as saved', () => {
    const saved = JSON.parse(JSON.stringify(savedV3(CUT + 100)))
    const read = readCache(saved)
    expect(read).toEqual(fromV12Cache(saved, CACHE_VERSION))
    expect(read.contract).toBe(SOCIAL_CONTRACT)
    expect(read.version).toBe(CACHE_VERSION)
    // Saved again and read: the same scan.
    expect(readCache(JSON.parse(JSON.stringify(read)))).toEqual(read)
    // A later version of v12's scan is none this build wrote.
    expect(readCache({...saved, version: 4})).toBeNull()
  })

  it('saved before the switch reads back as it was saved once converted', () => {
    const read = readCache(JSON.parse(JSON.stringify(savedV3(CUT - 200))))
    expect(readCache(JSON.parse(JSON.stringify(read)))).toEqual(read)
  })
})

/** A node with v12 calls: `heads` one per head() call (the last repeats); a post at each height of `postsAt`. */
function tailSource(heads, postsAt = [], batch = 500) {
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
      source.versions.push(version?.name)
      const at = postsAt.filter((h) => h >= from && h <= to)
      return {
        posts: at.map((h) => ({
          ...p12(`p${h}`, b, `at ${h}`, h),
          version: 'v12',
        })),
        tips: [],
        messages: at.map((h) => ({
          hash: `m${h}`,
          height: h,
          index: 0,
          from: b,
        })),
        keys: {[a]: 'new', [b]: '04bb'},
      }
    },
    authors: async (version) => {
      source.authorReads.push(version?.name)
      return {1: a, 2: b, 3: b}
    },
  }
  return source
}

describe("v12's tail", () => {
  it('is read up to the head, then its map, kept only when the head stood still', async () => {
    let cache = fromV12Cache(
      savedV3(CUT + 100, {authorsHeight: CUT + 90}),
      CACHE_VERSION
    )
    // The head moves while the map is read.
    const source = tailSource(
      [CUT + 1300, CUT + 1301, CUT + 1301],
      [CUT + 700, CUT + 1301]
    )
    const saves = []
    cache = await scanV12Tail(cache, source, {save: (s) => saves.push(s)})
    expect(source.ranges).toEqual([
      [CUT + 101, CUT + 600],
      [CUT + 601, CUT + 1100],
      [CUT + 1101, CUT + 1300],
    ])
    expect(cache.v12High).toBe(CUT + 1300)
    expect(cache.v12AuthorsHeight).toBeNull()
    expect(cache.olderAuthors.v12).toBeUndefined()
    expect(v12TailPending(cache)).toBe(true)
    expect(saves).toHaveLength(3)

    // The next pass reads the new block and keeps the map.
    cache = await scanV12Tail(cache, source, {save: (s) => saves.push(s)})
    expect(source.ranges.slice(3)).toEqual([[CUT + 1301, CUT + 1301]])
    expect(source.versions.every((name) => name === 'v12')).toBe(true)
    expect(source.authorReads).toEqual(['v12', 'v12'])
    expect([cache.v12High, cache.v12AuthorsHeight]).toEqual([
      CUT + 1301,
      CUT + 1301,
    ])
    expect(cache.olderAuthors).toEqual({v11: {1: c}, v12: {1: a, 2: b, 3: b}})
    expect(v12TailPending(cache)).toBe(false)
    expect(saves[saves.length - 1]).toBe(cache)
    // What it found is kept, each message once; a key known before stays.
    expect(cache.posts.map(({hash}) => hash)).toEqual([
      'old',
      'before',
      'after',
      `p${CUT + 700}`,
      `p${CUT + 1301}`,
    ])
    expect(cache.messages.map(({hash}) => hash)).toEqual([
      `m${CUT + 700}`,
      `m${CUT + 1301}`,
    ])
    expect(cache.keys).toEqual({[a]: '04aa', [b]: '04bb'})
    // v7's scan is left as it was.
    expect([cache.high, cache.authorsHeight]).toEqual([CUT - 1, CUT - 1])

    // Done: nothing more is read.
    expect(await scanV12Tail(cache, source)).toBe(cache)
    expect(source.ranges).toHaveLength(4)
  })

  it('of a new scan starts at the switch', async () => {
    const cache = {...emptyCache(CUT + 10), authorsHeight: CUT + 10}
    expect(v12TailPending(cache)).toBe(true)
    const source = tailSource([CUT + 10])
    const read = await scanV12Tail(cache, source)
    expect(source.ranges).toEqual([[CUT, CUT + 10]])
    expect(read.v12AuthorsHeight).toBe(CUT + 10)
  })
})

describe("v12's feed", () => {
  // Ids count down from v12's newest post: those after the switch hold the last ones.
  const posts = [
    {...p12('p1', a, 'first', CUT - 30), version: 'v12'},
    {...p12('p2', b, 'second', CUT - 20), version: 'v12'},
    {
      ...p12('r1', c, 'answer before', CUT - 10, {replyTo: '1'}),
      version: 'v12',
    },
    {...p12('p3', a, 'after the switch', CUT), version: 'v12'},
    {...p12('r2', b, 'answer after', CUT + 1, {replyTo: '1'}), version: 'v12'},
    {...p12('l1', b, LIKE, CUT + 2, {replyTo: '2'}), version: 'v12'},
    {...p12('l0', a, LIKE, CUT - 5, {replyTo: '2'}), version: 'v12'},
    // Read after the map: no id known yet.
    {...p12('p9', c, 'after the map', CUT + 50), version: 'v12'},
    // v7's own post.
    {...p12('n1', a, 'on v7', CUT + 3), v17: true, id: 1},
  ]
  const tips = [
    {...tip('t1', c, '2', '1', '1', CUT - 1), version: 'v12'},
    {...tip('t2', c, '2', '2', '2', CUT + 4), version: 'v12'},
  ]
  const cache = {
    ...emptyCache(CUT + 60),
    low: HISTORY_START,
    authorsHeight: CUT + 60,
    posts,
    tips,
    olderAuthors: {v12: {1: a, 2: b, 3: c, 4: a, 5: a, 6: b, 7: b}},
    v12High: CUT + 40,
    v12AuthorsHeight: CUT + 40,
  }

  it('hides the posts, answers, likes and tips from the switch on, its ids prefixed', () => {
    const feed = v12Feed(cache)
    expect(
      feed.map((node) => [
        node.id,
        node.call.message,
        node.likeCalls.map(({hash}) => hash),
        node.tips.map(({hash}) => hash),
        node.replies.map(({id, call}) => [id, call.message]),
      ])
    ).toEqual([
      ['preV17:2', 'second', ['l0'], ['t1'], []],
      ['preV17:1', 'first', [], [], [['preV17:3', 'answer before']]],
    ])
  })

  it('is empty until its tail and map are read', () => {
    expect(v12Feed({...cache, v12AuthorsHeight: null})).toEqual([])
    expect(v12Feed({...cache, olderAuthors: {}})).toEqual([])
  })

  it('follows v7’s posts in the scan’s feed', () => {
    expect(cacheFeed(cache).map(({id}) => id)).toEqual([
      1,
      'preV17:2',
      'preV17:1',
    ])
    expect(V12.prefix).toBe('preV17:')
  })
})
