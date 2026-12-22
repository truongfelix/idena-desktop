import {extendHold, heldFeed, startHold} from './held-feed'
import {a, b} from './test-helpers'

const me = a

const post = (id, {height = id, author = b, likes = 0} = {}) => ({
  id,
  call: {height, author},
  likes,
})

const ids = ({posts}) => posts.map(({id}) => id)

describe('the feed held while one reads down it', () => {
  const read = [post(5), post(4), post(3), post(2)]
  // Two posts drawn, the feed read through block 5.
  const hold = startHold(read, 2, 5)

  it('is live without a hold', () => {
    const live = [post(6), ...read]
    expect(heldFeed({hold: null, live, me})).toEqual({posts: live, waiting: 0})
  })

  it('counts the new posts of others and leaves them out', () => {
    const shown = heldFeed({hold, live: [post(7), post(6), ...read], me})
    expect(ids(shown)).toEqual([5, 4, 3, 2])
    expect(shown.waiting).toBe(2)
  })

  it('keeps the order of the posts drawn, each as it is now', () => {
    // A like moved 4 to the top of the latest activity.
    const live = [post(4, {likes: 1}), post(5), post(3), post(2)]
    const {posts} = heldFeed({hold, live, me})
    expect(posts.map(({id}) => id)).toEqual([5, 4, 3, 2])
    expect(posts[1].likes).toBe(1)
  })

  it('moves an older post under the drawn ones only', () => {
    const live = [post(2), post(5), post(4), post(3)]
    expect(ids(heldFeed({hold, live, me}))).toEqual([5, 4, 2, 3])
  })

  it('drops at once a post that left', () => {
    const shown = heldFeed({hold, live: [post(4), post(3), post(2)], me})
    expect(ids(shown)).toEqual([4, 3, 2])
    expect(shown.waiting).toBe(0)
  })

  it('puts older posts just read under the drawn ones, not counted', () => {
    // An older version's id, read with the history, its thread active lately.
    const old = post('preV5:12', {height: 1})
    const shown = heldFeed({hold, live: [old, ...read], me})
    expect(ids(shown)).toEqual([5, 4, 'preV5:12', 3, 2])
    expect(shown.waiting).toBe(0)
  })

  it("shows one's own new post first, without waiting", () => {
    const live = [post(7), post(6, {author: me}), ...read]
    const shown = heldFeed({hold, live, me})
    expect(ids(shown)).toEqual([6, 5, 4, 3, 2])
    expect(shown.waiting).toBe(1)
  })

  it('ranks new posts as the others in a ranked order: none waits', () => {
    const own = post(6, {author: me})
    const live = [post(5), post(4), post(3), own, post(7), post(2)]
    const shown = heldFeed({hold, live, me, isRanked: true})
    expect(ids(shown)).toEqual([5, 4, 3, 6, 7, 2])
    expect(shown.waiting).toBe(0)
  })

  it('counts every new post while the own address is not known', () => {
    const live = [post(6), ...read]
    expect(heldFeed({hold, live, me: null}).waiting).toBe(1)
  })

  it('stands an empty feed', () => {
    expect(heldFeed({hold, live: [], me})).toEqual({posts: [], waiting: 0})
  })
})

describe('the hold', () => {
  const read = [post(5), post(4), post(3), post(2)]
  const hold = startHold(read, 2, 5)

  it('takes in the next posts drawn, not the block it started at', () => {
    expect(extendHold(hold, read, 3)).toEqual({ids: [5, 4, 3], height: 5})
  })

  it('stays the same with nothing more drawn', () => {
    expect(extendHold(hold, read, 2)).toBe(hold)
    expect(extendHold(hold, [], 2)).toBe(hold)
  })

  it('keeps a place for a post that left', () => {
    expect(extendHold(hold, [post(5), post(3), post(2)], 2).ids).toEqual([
      5, 3, 4,
    ])
  })

  it("keeps one's own new post at the top", () => {
    const own = post(6, {author: me})
    const next = extendHold(hold, [own, ...read], 3)
    expect(next.ids).toEqual([6, 5, 4])
    const newer = post(7, {author: me})
    expect(
      ids(heldFeed({hold: next, live: [newer, own, ...read], me}))
    ).toEqual([7, 6, 5, 4, 3, 2])
  })
})
