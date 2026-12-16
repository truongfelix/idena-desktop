/* global BigInt */
import {callsToActivity, validTipAmount} from './calls'
import {SOCIAL_CONTRACT} from './contract'
import {
  MAX_MESSAGE_CONTENT,
  deletedIds,
  lastLikes,
  readAddress,
  readId,
  readIdna,
  readText,
  v17Activity,
} from './v17'
import {CURRENT_VERSION} from './versions'
import vectors from './v17.test-vectors.json'

// Contract v7 ("v17"): its 29 mainnet calls (v17.test-vectors.json, taken by script from the explorer in the shape
// bcn_contractCalls gives with `events: true`), then built calls for the cases mainnet does not hold.

const {calls} = vectors

const A = '0x733c19179c000312246e8cc267b81dd78289302b'
const B = '0x1177f1dc0627fb84a533d8e54cd387049a756b51'
const C = '0x2a157a761447b1ab8459f202df97717096ae3ccb'
const D = '0x0324100807d6a0057d6554db63b4dd0e0018def6'
const E = '0x8a7dc59baa49ebd348221e3e9a830536684ca9bc'
const F = '0xb12b1222d0ce70d03bd984a861c825a86ac67898'
const G = '0x0c74cd87e96c382177f667ab07d7660970539495'

/** The bytes as 0x hex. */
const toHex = (bytes) => `0x${Buffer.from(bytes).toString('hex')}`
/** A number of base units as 16 bytes of hex, big-endian. */
const bigEndian = (value) => BigInt(value).toString(16).padStart(32, '0')
/** An id as the contract's events hold it: 16 bytes, little-endian. */
const idHex = (id) => `0x${bigEndian(id).match(/../g).reverse().join('')}`
/** An amount in base units (10^-18 iDNA) as the events hold it: 16 bytes, big-endian. */
const amountHex = (units) => `0x${bigEndian(units)}`
const textHex = (text) => toHex(Buffer.from(text, 'utf8'))
const ONE_IDNA = 10n ** 18n

const X = '0xaaaa000000000000000000000000000000000001'
const Y = '0xbbbb000000000000000000000000000000000002'
const OTHER_CONTRACT = '0x1111111111111111111111111111111111111111'

/** A v7 call of `from` with its events, as bcn_contractCalls gives it. */
const built = ({
  from = X,
  height = 100,
  index = 0,
  method = 'makePost',
  args = [textHex(JSON.stringify({message: 'hello'}))],
  events,
  success = true,
}) => ({
  height,
  timestamp: height * 20,
  index,
  hash: `0x${height}${index}${method}`,
  from: from.toUpperCase().replace('0X', '0x'),
  amount: '0',
  method,
  args,
  success,
  ...(events ? {events} : {}),
})
const event = (name, args, contract = SOCIAL_CONTRACT) => ({
  contract,
  event: name,
  args,
})
const makePostEvent = (from, id, channel = '', replyTo = '') =>
  event('makePost', [from, idHex(id), textHex(channel), textHex(replyTo), '0x'])

describe('the decoding of contract v7 events', () => {
  it('reads ids little-endian, 16 bytes, from 1 to 2^53 - 1', () => {
    expect(readId('0x0a000000000000000000000000000000')).toBe(10)
    expect(readId(idHex(258))).toBe(258)
    expect(readId(idHex(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER)
    expect(readId(idHex(2 ** 53))).toBeNull()
    expect(readId(idHex(0))).toBeNull()
    // Another length (a like's 8-byte argument) or no hex: no id.
    expect(readId('0x0a00000000000000')).toBeNull()
    expect(readId('0x0g000000000000000000000000000000')).toBeNull()
    expect(readId(undefined)).toBeNull()
  })

  it('reads addresses of 20 bytes, lowercase', () => {
    expect(readAddress('0x733C19179C000312246E8CC267B81DD78289302B')).toBe(A)
    expect(readAddress(`${A}00`)).toBeNull()
    expect(readAddress('0x')).toBeNull()
  })

  it('reads texts as UTF-8, empty for no bytes', () => {
    expect(readText('0x722f763774657374')).toBe('r/v7test')
    expect(readText('0x')).toBe('')
    expect(readText(textHex('❤️ é'))).toBe('❤️ é')
    expect(readText('0xff')).toBeNull()
    expect(readText('0x7')).toBeNull()
  })

  it('reads amounts big-endian in base units, as iDNA', () => {
    expect(readIdna('0x000000000000000006f05b59d3b20000')).toBe('0.5')
    expect(readIdna(amountHex(ONE_IDNA / 4n))).toBe('0.25')
    expect(readIdna(amountHex(500n * ONE_IDNA))).toBe('500')
    expect(readIdna(amountHex(1n))).toBe('0.000000000000000001')
    expect(readIdna(amountHex(12n * ONE_IDNA + 34n))).toBe(
      '12.000000000000000034'
    )
    expect(readIdna('0x')).toBe('0')
    expect(readIdna(`0x${'01'.repeat(33)}`)).toBeNull()
    expect(readIdna('0xzz')).toBeNull()
  })
})

describe('the mainnet calls of contract v7', () => {
  const activity = v17Activity(calls, SOCIAL_CONTRACT)

  it('are the 29 calls taken', () => {
    expect(calls).toHaveLength(29)
    expect(calls.every((c) => Array.isArray(c.events))).toBe(true)
  })

  it('give each post its id, channel and target from its event, its text from its argument', () => {
    const {posts} = activity
    expect(posts.map(({id, author}) => [id, author])).toEqual([
      [1, A],
      [2, B],
      [3, D],
      [4, C],
      [5, E],
      [6, B],
      [7, C],
      [8, C],
      [9, E],
      [10, F],
    ])
    expect(posts.every((post) => post.v17 && !('version' in post))).toBe(true)
    const byId = new Map(posts.map((post) => [post.id, post]))
    expect(byId.get(1)).toMatchObject({
      hash: calls[0].hash,
      height: 11692780,
      index: 0,
      message: 'v7 test 1: first post from account A. #hello',
      channel: '',
      replyTo: '',
      hasMedia: false,
    })
    expect(byId.get(4)).toMatchObject({
      channel: 'r/v7test',
      replyTo: '',
      index: 1,
    })
    expect(byId.get(6)).toMatchObject({replyTo: '1', channel: ''})
    expect(byId.get(8)).toMatchObject({replyTo: '6', channel: 'discuss:6'})
    expect(byId.get(9)).toMatchObject({
      hasMedia: true,
      message: 'v7 test 13: post with an image from account E',
    })
    expect(byId.get(10).message).toMatch(/^MAJOR BREAKING RELEASE/)
  })

  it('give the likes and unlikes, in chain order, with their place in the call', () => {
    expect(
      activity.likes.map(({height, index, eventIndex, from, postId, like}) => [
        height,
        index,
        eventIndex,
        from,
        postId,
        like,
      ])
    ).toEqual([
      [11692791, 1, 0, C, 1, true],
      [11692792, 0, 0, D, 1, true],
      [11692805, 0, 0, D, 1, false],
      [11692875, 1, 0, A, 7, true],
      [11693395, 0, 0, F, 1, true],
      [11693399, 0, 0, F, 1, false],
      [11695825, 0, 0, G, 10, true],
    ])
  })

  it('give the deletion, and its author', () => {
    expect(
      activity.deletes.map(({height, from, postId, eventIndex}) => [
        height,
        from,
        postId,
        eventIndex,
      ])
    ).toEqual([[11692806, D, 3, 0]])
  })

  it('give the tips in base units, as iDNA with decimals', () => {
    expect(
      activity.tips.map(({from, postId, tipAmount, amount, atomic}) => [
        from,
        postId,
        tipAmount,
        amount,
        atomic,
      ])
    ).toEqual([
      [E, '1', '0.5', '0.5', true],
      [A, '6', '0.25', '0.25', true],
      [G, '10', '500', '500', true],
    ])
    expect(activity.tips.map(validTipAmount)).toEqual([0.5, 0.25, 500])
  })

  it('give the messages with their content, private and public', () => {
    expect(
      activity.messages.map(({height, from, messageId, public: open}) => [
        height,
        from,
        messageId,
        open,
      ])
    ).toEqual([
      [11692818, A, 1, false],
      [11692821, C, 2, false],
      [11692822, E, 3, true],
      [11692841, B, 4, false],
      [11693217, F, 5, false],
      [11693223, F, 6, false],
      [11693227, F, 7, false],
      [11693233, F, 8, true],
    ])
    const sent = calls.filter(
      ({method}) => method.startsWith('send') && method !== 'sendTip'
    )
    expect(activity.messages.map(({content}) => content)).toEqual(
      sent.map(({args}) => args[1].toLowerCase())
    )
    expect(activity.messages.every(({v17}) => v17)).toBe(true)
  })

  it('leave the identity events out', () => {
    const identityEvents = calls.flatMap(({events}) =>
      events.filter(({event: name}) => name.endsWith('identity'))
    )
    expect(identityEvents.length).toBeGreaterThan(0)
    const {posts, likes, deletes, tips, messages} = activity
    expect(
      posts.length +
        likes.length +
        deletes.length +
        tips.length +
        messages.length
    ).toBe(29)
  })

  it('count the post its author deleted, and each account’s last like', () => {
    expect([...deletedIds(activity.deletes, activity.posts)]).toEqual([3])
    const counted = lastLikes(activity.likes)
    expect(
      [...counted].map(([postId, list]) => [postId, list.map(({from}) => from)])
    ).toEqual([
      [1, [C]],
      [7, [A]],
      [10, [G]],
    ])
  })

  it('are read so by the activity of the current version, with the callers’ keys', () => {
    const read = callsToActivity(calls, CURRENT_VERSION)
    expect(read).toEqual({...activity, keys: {}})
    const key = `04${'ab'.repeat(64)}`
    const withKey = callsToActivity(
      [{...calls[0], senderPubKey: `0x${key}`}],
      CURRENT_VERSION
    )
    expect(withKey.keys).toEqual({[A]: key})
  })
})

describe('built calls of contract v7', () => {
  it('need their events: a node without them throws, never reads "nothing"', () => {
    expect(() => v17Activity([built({})], SOCIAL_CONTRACT)).toThrow(
      'does not return the events'
    )
    expect(v17Activity([built({events: []})], SOCIAL_CONTRACT).posts).toEqual(
      []
    )
  })

  it('leave out a call the contract refused', () => {
    const post = built({events: [makePostEvent(X, 5)]})
    expect(v17Activity([post], SOCIAL_CONTRACT).posts).toHaveLength(1)
    expect(
      v17Activity([{...post, success: false}], SOCIAL_CONTRACT).posts
    ).toEqual([])
    const like = built({
      method: 'like',
      args: ['0x0500000000000000'],
      events: [event('like', [X, idHex(5)])],
      success: false,
    })
    expect(v17Activity([like], SOCIAL_CONTRACT).likes).toEqual([])
  })

  it('take only the contract’s own events, of the call’s sender', () => {
    const read = (events) =>
      v17Activity(
        [
          built({events}),
          built({
            index: 1,
            method: 'deletePost',
            args: [textHex('{"postId":"5"}')],
            events: events.map((e) => ({
              ...e,
              event: 'deletePost',
              args: e.args.slice(0, 2),
            })),
          }),
        ],
        SOCIAL_CONTRACT
      )
    // Its own, with the address in any case.
    const own = read([
      {...makePostEvent(X, 5), contract: SOCIAL_CONTRACT.toLowerCase()},
    ])
    expect(own.posts.map(({id}) => id)).toEqual([5])
    expect(own.deletes.map(({postId}) => postId)).toEqual([5])
    // Another contract's.
    const other = read([
      event('makePost', makePostEvent(X, 5).args, OTHER_CONTRACT),
    ])
    expect([other.posts, other.deletes]).toEqual([[], []])
    // Another caller's: not a direct call of the sender.
    const caller = read([makePostEvent(Y, 5)])
    expect([caller.posts, caller.deletes]).toEqual([[], []])
  })

  it('leave out a post with a malformed event or argument', () => {
    const read = (events, args) =>
      v17Activity([built({events, ...(args ? {args} : {})})], SOCIAL_CONTRACT)
        .posts
    expect(read([makePostEvent(X, 5, '', '4')])[0]).toMatchObject({
      id: 5,
      replyTo: '4',
    })
    // A target id written another way than plain decimal text.
    expect(read([makePostEvent(X, 5, '', '04')])).toEqual([])
    expect(read([makePostEvent(X, 5, '', 'x')])).toEqual([])
    // A channel that is no UTF-8, an id of another length.
    expect(
      read([event('makePost', [X, idHex(5), '0xff', '0x', '0x'])])
    ).toEqual([])
    expect(
      read([event('makePost', [X, '0x0500000000000000', '0x', '0x', '0x'])])
    ).toEqual([])
    // An argument that is no JSON object.
    expect(read([makePostEvent(X, 5)], [textHex('[1]')])).toEqual([])
  })

  it('take the post id, channel and target from the event, never from the argument', () => {
    const [post] = v17Activity(
      [
        built({
          args: [
            textHex(
              JSON.stringify({
                message: 'hi',
                channelId: 'r/elsewhere',
                replyToPostId: '9',
              })
            ),
          ],
          events: [makePostEvent(X, 12, 'discuss:3', '3')],
        }),
      ],
      SOCIAL_CONTRACT
    ).posts
    expect(post).toMatchObject({
      id: 12,
      channel: 'discuss:3',
      replyTo: '3',
      message: 'hi',
      author: X,
    })
  })

  it('keep a message’s content within its bounds', () => {
    const message = (content) =>
      built({
        method: 'sendMessage',
        args: [textHex('{}'), content],
        events: [event('sendMessage', [X, idHex(3)])],
      })
    const read = (content) =>
      v17Activity([message(content)], SOCIAL_CONTRACT).messages
    expect(read('0x0102')).toMatchObject([
      {messageId: 3, content: '0x0102', public: false, from: X},
    ])
    expect(read('0x')).toEqual([])
    expect(read(undefined)).toEqual([])
    expect(read(`0x${'00'.repeat(MAX_MESSAGE_CONTENT)}`)).toHaveLength(1)
    expect(read(`0x${'00'.repeat(MAX_MESSAGE_CONTENT + 1)}`)).toEqual([])
  })

  it('take a tip from its event: the tipped post and both amounts', () => {
    const tip = (args) =>
      v17Activity(
        [
          built({
            method: 'sendTip',
            args: [textHex('{"postId":"99","tipAmount":"1"}')],
            events: [event('sendTip', args)],
          }),
        ],
        SOCIAL_CONTRACT
      ).tips
    expect(
      tip([X, Y, idHex(4), amountHex(ONE_IDNA / 10n), amountHex(ONE_IDNA)])
    ).toMatchObject([
      {from: X, postId: '4', tipAmount: '0.1', amount: '1', atomic: true},
    ])
    expect(tip([X, Y, idHex(0), amountHex(1n), amountHex(1n)])).toEqual([])
    expect(tip([X, Y, idHex(4), '0xzz', amountHex(1n)])).toEqual([])
  })
})

describe('the likes that count', () => {
  const like = (from, postId, height, index, eventIndex, isLike = true) => ({
    hash: `0x${height}${index}`,
    height,
    time: height * 20,
    index,
    eventIndex,
    from,
    postId,
    like: isLike,
  })

  it('are each account’s last action on a post, in chain order whatever the list’s order', () => {
    const counted = lastLikes([
      like(Y, 1, 20, 0, 0, false),
      like(Y, 1, 10, 0, 0),
      like(X, 1, 10, 0, 0),
      like(X, 2, 30, 0, 0),
      like(X, 2, 25, 0, 0, false),
    ])
    expect(
      [...counted].map(([postId, list]) => [postId, list.map(({from}) => from)])
    ).toEqual([
      [1, [X]],
      [2, [X]],
    ])
  })

  it('in a block, follow the transactions, then the events of one call', () => {
    // Same block: the unlike's transaction comes first, the like counts.
    expect(
      lastLikes([like(X, 1, 10, 1, 0), like(X, 1, 10, 0, 0, false)]).get(1)
    ).toHaveLength(1)
    expect(
      lastLikes([like(X, 1, 10, 0, 0), like(X, 1, 10, 1, 0, false)]).has(1)
    ).toBe(false)
    // One call: its second event counts.
    expect(
      lastLikes([like(X, 1, 10, 0, 1, false), like(X, 1, 10, 0, 0)]).has(1)
    ).toBe(false)
    expect(
      lastLikes([like(X, 1, 10, 0, 1), like(X, 1, 10, 0, 0, false)]).get(1)
    ).toHaveLength(1)
  })

  it('count a like given twice once', () => {
    expect(
      lastLikes([like(X, 1, 10, 0, 0), like(X, 1, 11, 0, 0)]).get(1)
    ).toHaveLength(1)
  })
})

describe('the deleted posts', () => {
  const posts = [
    {id: 1, author: X},
    {id: 2, author: Y},
  ]

  it('are those their own author deleted', () => {
    expect([
      ...deletedIds(
        [
          {postId: 1, from: X},
          {postId: 2, from: X},
          {postId: 3, from: X},
        ],
        posts
      ),
    ]).toEqual([1])
    expect(deletedIds([], posts).size).toBe(0)
  })
})
