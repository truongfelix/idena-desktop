import {
  REBUILD_AFTER,
  TOPIC_WINDOW,
  activeTopics,
  discoverInput,
  nextLists,
  peopleShown,
  peopleToFollow,
  popularPosts,
  shownLists,
} from './discover'
import {NO_HIDING, hiding, visibleFeed, wordFilter} from './hiding'
import {person} from './people'
import {a as me, b as bob, c as carol, post} from './test-helpers'

const dave = '0xdddd000000000000000000000000000000000004'
const eve = '0xeeee000000000000000000000000000000000005'
const NOW = 100 * 24 * 3600
const DAY = 24 * 3600

const like = (author, ago = 1) => ({author, time: NOW - ago, height: NOW - ago})

/** A node `ago` seconds old, liked by `likers`. */
const node = (
  id,
  author,
  {ago = 100, likers = [], replies = [], text = 'hello', topic, ...more} = {}
) => ({
  id,
  call: {
    ...post(`0x${id}`, author, text, NOW - ago, {
      channel: topic ? `r/${topic}` : '',
    }),
    ...more,
  },
  likeCalls: likers.map((one) => (typeof one === 'string' ? like(one) : one)),
  tips: [],
  replies,
})

const input = (feed, {hidden = NO_HIDING, people = {}, ...rest} = {}) => ({
  ...discoverInput({
    feed: visibleFeed(feed, hidden, me),
    hidden,
    me,
    people,
    allRead: true,
  }),
  now: NOW,
  isBanned: () => false,
  ...rest,
})

const marked = (address, marks) => ({[address]: person(address, marks)})
const names = (topics) => topics.map((one) => [one.name, one.people])
const addresses = (list) => list.map(({address}) => address)

describe('activeTopics', () => {
  it('ranks by different writers of the week, not by posts', () => {
    const feed = [
      node(1, bob, {topic: 'busy'}),
      node(2, bob, {topic: 'busy'}),
      node(3, bob, {topic: 'busy'}),
      node(4, bob, {topic: 'wide', replies: [node(5, carol), node(6, dave)]}),
      node(7, bob),
    ]
    expect(names(activeTopics(input(feed)))).toEqual([
      ['wide', 3],
      ['busy', 1],
    ])
  })

  it('counts a new answer under an old post, not an old post', () => {
    const feed = [
      node(1, bob, {
        topic: 'old',
        ago: TOPIC_WINDOW + 1,
        replies: [node(2, carol)],
      }),
    ]
    expect(names(activeTopics(input(feed)))).toEqual([['old', 1]])
  })

  it('gives the topics active last in a quiet week, and at most five', () => {
    const feed = [1, 2, 3, 4, 5, 6].map((n) =>
      node(n, bob, {topic: `topic${n}`, ago: (10 + n) * DAY})
    )
    expect(names(activeTopics(input(feed)))).toEqual([
      ['topic1', 0],
      ['topic2', 0],
      ['topic3', 0],
      ['topic4', 0],
      ['topic5', 0],
    ])
  })

  it('leaves out muted writers, hidden texts and placeholders', () => {
    const hidden = hiding({
      muted: new Set([carol]),
      words: wordFilter(['spam']),
    })
    const placeholder = {...node(5, eve), moderated: {reason: ''}}
    const feed = [
      node(1, bob, {
        topic: 'idena',
        replies: [node(2, carol), node(3, dave, {text: 'spam'}), placeholder],
      }),
      node(6, carol, {topic: 'muted'}),
    ]
    expect(names(activeTopics(input(feed, {hidden})))).toEqual([['idena', 1]])
  })
})

describe('peopleToFollow', () => {
  it('counts each liker once per author, over posts and answers', () => {
    const feed = [
      node(1, bob, {likers: [me]}),
      node(2, bob, {likers: [me]}),
      node(3, bob, {
        likers: [me],
        replies: [node(4, carol, {likers: [me, dave]})],
      }),
    ]
    expect(peopleToFollow(input(feed))).toEqual([
      {address: carol, trust: 0, likedBy: 2},
      {address: bob, trust: 0, likedBy: 1},
    ])
  })

  it("does not count one's own likes, old ones and a banned account's", () => {
    const feed = [
      node(1, bob, {likers: [bob, like(dave, 31 * DAY), eve]}),
      node(2, carol, {likers: [dave, eve]}),
    ]
    expect(
      peopleToFollow(input(feed, {isBanned: (address) => address === eve}))
    ).toEqual([{address: carol, trust: 0, likedBy: 1}])
  })

  it('leaves out me, the followed, muted, blocked and banned', () => {
    const feed = [me, bob, carol, dave, eve].map((author, i) =>
      node(i + 1, author, {likers: ['0x1', '0x2']})
    )
    const suggested = (options) =>
      addresses(peopleToFollow(input(feed, options)))
    expect(suggested()).toEqual([bob, carol, dave, eve])
    expect(
      suggested({
        people: marked(bob, {following: true}),
        hidden: hiding({muted: new Set([carol]), blocked: new Set([dave])}),
        isBanned: (address) => address === eve,
      })
    ).toEqual([])
  })

  it('puts the most trusted first, liked or not, and no Trust out of good standing', () => {
    const feed = [
      node(1, bob, {likers: [me, dave]}),
      node(2, carol, {likers: [me]}),
      node(3, dave),
      node(4, eve),
      node(5, '0x5', {ago: 31 * DAY}),
    ]
    const profiles = {
      [carol]: {inStanding: true, trusted: 1, trustedVouched: 1},
      [dave]: {inStanding: true, trusted: 3, trustedVouched: 0},
      [eve]: {inStanding: false, trusted: 9, trustedVouched: 0},
      '0x5': {inStanding: true, trusted: 9, trustedVouched: 0},
    }
    expect(peopleToFollow(input(feed, {profiles}))).toEqual([
      {address: dave, trust: 3, likedBy: 0},
      {address: carol, trust: 2, likedBy: 1},
      {address: bob, trust: 0, likedBy: 2},
    ])
  })

  it("suggests nobody before one's own address is known", () => {
    const feed = [node(1, me, {likers: [bob]})]
    expect(peopleToFollow(input(feed, {me: null}))).toEqual([])
  })

  it('orders a tie by the latest like, then by address', () => {
    const feed = [
      node(1, dave, {likers: [like(me, 50)]}),
      node(2, carol, {likers: [like(me, 50)]}),
      node(3, bob, {likers: [like(me, 90)]}),
    ]
    const order = [carol, dave, bob]
    expect(addresses(peopleToFollow(input(feed)))).toEqual(order)
    expect(addresses(peopleToFollow(input([...feed].reverse())))).toEqual(order)
  })
})

describe('popularPosts', () => {
  it('gives the most liked of the week, the newer first on a tie', () => {
    const feed = [
      node(6, bob, {likers: [me]}),
      node(5, carol, {likers: [me]}),
      node(4, dave, {likers: [me, carol]}),
      node(3, eve, {likers: [me]}),
      node(2, me),
      node(1, me, {likers: [bob, carol, dave], ago: 8 * DAY}),
    ]
    expect(popularPosts(input(feed))).toEqual(['4', '6', '5', '3'])
  })

  it('gives one post of each author', () => {
    const feed = [
      node(3, bob, {likers: [me]}),
      node(2, bob, {likers: [me, carol, dave]}),
      node(1, carol, {likers: [me]}),
    ]
    expect(popularPosts(input(feed))).toEqual(['2', '1'])
  })

  it('leaves out hidden and muted posts, and pictures where they are hidden', () => {
    const feed = [
      node(1, bob, {likers: [me]}),
      node(2, carol, {likers: [me]}),
      node(3, dave, {likers: [me], hasMedia: true}),
      {...node(4, dave, {likers: [me]}), moderated: {reason: 'x'}},
    ]
    const hidden = hiding({
      posts: new Set(['0x1']),
      muted: new Set([carol]),
      pictures: 'Hide',
    })
    expect(popularPosts(input(feed, {hidden}))).toEqual([])
  })
})

describe('nextLists', () => {
  const first = [node(1, bob, {topic: 'one', likers: [me]})]
  const second = [node(2, carol, {topic: 'two', likers: [me, dave]}), ...first]

  it('is empty for an empty feed, then filled as the posts load', () => {
    const empty = nextLists(null, input([]))
    expect(empty).toMatchObject({topics: [], people: [], popular: []})
    expect(nextLists(empty, input([]))).toBe(empty)
    expect(addresses(nextLists(empty, input(first)).people)).toEqual([bob])
  })

  it('is worked out again once the profiles are read, for their Trusts', () => {
    const trusted = {inStanding: true, trusted: 2, trustedVouched: 0}
    const lists = nextLists(null, input(second))
    expect(addresses(lists.people)).toEqual([carol, bob])
    const mine = {[me]: {inStanding: true}, [bob]: trusted}
    // Not everyone's yet.
    expect(nextLists(lists, input(second, {profiles: mine}))).toBe(lists)
    const profiles = {...mine, [carol]: {inStanding: true}}
    const next = nextLists(lists, input(second, {profiles}))
    expect(addresses(next.people)).toEqual([bob, carol])
    expect(nextLists(next, input(second, {profiles}))).toBe(next)
  })

  it('stays the same until it is due', () => {
    const lists = nextLists(null, input(first))
    expect(nextLists(lists, input(second))).toBe(lists)
    const due = input(second, {now: NOW + REBUILD_AFTER})
    expect(nextLists(lists, due, true)).toBe(lists)
    expect(addresses(nextLists(lists, due).people)).toEqual([carol, bob])
  })

  it('is worked out again once, when the older blocks are read', () => {
    const reading = nextLists(null, input(first, {allRead: false}))
    const read = nextLists(reading, input(second))
    expect(addresses(read.people)).toEqual([carol, bob])
    expect(nextLists(read, input(first))).toBe(read)
  })
})

describe('shownLists', () => {
  const feed = [
    node(1, bob, {topic: 'one', likers: [me]}),
    node(2, carol, {topic: 'two', likers: [me]}),
  ]
  const lists = nextLists(null, input(feed))
  const shown = (list, options) => {
    const {
      topics,
      people: suggested,
      popular,
    } = shownLists(lists, input(list, options))
    return [
      topics.map(({name}) => name),
      addresses(suggested),
      popular.map(({id}) => id),
    ]
  }

  it('drops at once what is blocked, muted or gone', () => {
    expect(shown(feed)).toEqual([
      ['one', 'two'],
      [bob, carol],
      [1, 2],
    ])
    expect(shown(feed, {hidden: hiding({blocked: new Set([bob])})})).toEqual([
      ['two'],
      [carol],
      [2],
    ])
    expect(shown(feed, {hidden: hiding({muted: new Set([bob])})})).toEqual([
      ['two'],
      [carol],
      [2],
    ])
    expect(shown(feed, {hidden: hiding({topics: new Set(['one'])})})).toEqual([
      ['two'],
      [bob, carol],
      [2],
    ])
    expect(shown([])).toEqual([[], [bob, carol], []])
  })

  it('keeps a person just followed', () => {
    expect(shown(feed, {people: marked(bob, {following: true})})[1]).toEqual([
      bob,
      carol,
    ])
  })

  it('gives the posts as they are now', () => {
    const now = [node(1, bob, {topic: 'one', likers: [me, dave]}), feed[1]]
    expect(shownLists(lists, input(now)).popular[0].likeCalls).toHaveLength(2)
  })
})

describe('peopleShown', () => {
  const trust = (count) => ({data: {counted: Array(count).fill({})}})
  const one = (address, likedBy, stored = 0) => ({
    address,
    trust: stored,
    likedBy,
  })

  const shown = (...args) =>
    peopleShown(...args).map(({address, trustedBy}) => [address, trustedBy])

  it('orders by the numbers shown, without those with nothing to say', () => {
    const suggested = [one('a', 0, 9), one('b', 0, 2), one('c', 2), one('d', 3)]
    const trusts = [trust(1), trust(0), {isError: true}, trust(4)]
    expect(shown(suggested, trusts)).toEqual([
      ['d', 4],
      ['a', 1],
      ['c', 0],
    ])
  })

  it('keeps the trusted ones in their place, without a number, when the node fails', () => {
    const suggested = [one('a', 0, 9), one('b', 19, 5), one('c', 2)]
    const trusts = [{isError: true}, trust(5), {isError: true}]
    expect(shown(suggested, trusts)).toEqual([
      ['a', null],
      ['b', 5],
      ['c', 0],
    ])
  })

  it('fills the places of those whose Trusts count no longer', () => {
    const suggested = [one('a', 0), one('b', 0), one('c', 2)]
    const trusts = suggested.map(() => trust(0))
    expect(shown(suggested, trusts, 2)).toEqual([['c', 0]])
  })

  it('moves nobody until all are read', () => {
    const suggested = [one('a', 0, 3), one('b', 5, 2), one('c', 2)]
    const trusts = [trust(1), {isLoading: true}, trust(9)]
    expect(shown(suggested, trusts, 2)).toEqual([
      ['a', 1],
      ['b', null],
    ])
  })
})
