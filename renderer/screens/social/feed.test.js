import {validTipAmount} from './calls'
import {LIKE, PostTarget, SOCIAL_CONTRACT} from './contract'
import {
  FeedPeriod,
  FeedSort,
  commentTree,
  idKey,
  withPrefix,
  lastActivityHeight,
  likeCount,
  postIds,
  postTargets,
  replyCount,
  socialFeed,
  sortFeed,
  tipTotal,
} from './feed'
import {a, authorsOf, b, c, post, tip} from './test-helpers'
import {v17Activity} from './v17'
import vectors from './v17.test-vectors.json'

// Ported from the phone app's SocialTest.kt: both apps read idena.social the same way.

describe('post ids', () => {
  it('follow the contract authors', () => {
    const posts = [
      post('h1', a, '1', 10),
      post('h2', b, '2', 20),
      post('h3', a, '3', 30),
    ]
    expect(Object.fromEntries(postIds(posts, {1: a, 2: b, 3: a}))).toEqual({
      h1: 1,
      h2: 2,
      h3: 3,
    })
  })

  it('give no id to a failed call', () => {
    const posts = [
      post('h1', a, '1', 10),
      post('h2', c, 'failed', 20),
      post('h3', b, '2', 30),
    ]
    expect(Object.fromEntries(postIds(posts, {1: a, 2: b}))).toEqual({
      h1: 1,
      h3: 2,
    })
  })

  it('reach the newest posts before the history is read', () => {
    const posts = [post('h2', b, '2', 20), post('h3', a, '3', 30)]
    expect(Object.fromEntries(postIds(posts, {1: a, 2: b, 3: a}))).toEqual({
      h2: 2,
      h3: 3,
    })
  })

  it('follow the block order of a block', () => {
    const posts = [
      post('second', b, '2', 10, {index: 1}),
      post('first', a, '1', 10, {index: 0}),
    ]
    expect(Object.fromEntries(postIds(posts, {1: a, 2: b}))).toEqual({
      first: 1,
      second: 2,
    })
  })

  it('are empty without authors', () => {
    expect(postIds([post('h1', a, '1', 10)], {}).size).toBe(0)
  })
})

describe('the feed', () => {
  it("follows idena.social's rules", () => {
    // In chain order, so post n gets id n.
    const posts = [
      post('p1', a, 'hello', 100),
      post('p2', b, 'same block time as its post', 100, {
        replyTo: '1',
        index: 1,
      }),
      post('p3', b, LIKE, 110, {replyTo: '1'}),
      post('p4', c, 'nice', 120, {replyTo: '1'}),
      post('p5', a, 'thanks', 130, {replyTo: '4', channel: 'discuss:4'}),
      post('p6', c, 'reply to a like', 140, {replyTo: '3'}),
      post('p7', a, '', 150),
      post('p8', b, 'other channel', 160, {channel: 'news'}),
      post('p9', c, 'reply to an unknown post', 170, {replyTo: '99'}),
      post('p10', b, 'second post', 200),
      post('p11', a, LIKE, 210, {replyTo: '4', channel: 'discuss:4'}),
      post('p12', b, LIKE, 220, {replyTo: '5', channel: 'discuss:4'}),
      post('p13', c, 'answer to a comment, main channel', 230, {replyTo: '5'}),
      post('p14', c, 'comment in the channel of a post, not a reply', 240, {
        channel: 'discuss:1',
      }),
    ]
    const feed = socialFeed(posts, authorsOf(posts))
    expect(feed.map((n) => n.id)).toEqual([10, 1])
    const first = feed[1]
    expect(likeCount(first)).toBe(1)
    expect(first.replies.map((n) => n.id)).toEqual([4])
    const reply = first.replies[0]
    expect(likeCount(reply)).toBe(1)
    expect(reply.replies.map((n) => n.id)).toEqual([5, 13])
    expect(likeCount(reply.replies[0])).toBe(1)
    expect(first.likeCalls.map((l) => l.author)).toEqual([b])
    expect(replyCount(first)).toBe(3)
    expect(replyCount(feed[0])).toBe(0)
  })

  it('counts only the tips the contract accepts', () => {
    expect(validTipAmount(tip('t', a, '1', '5', '5', 10))).toBe(5)
    expect(validTipAmount(tip('t', a, '1', '5', '6.5', 10))).toBe(5)
    expect(validTipAmount(tip('t', a, '1', '0.5', '0.5', 10))).toBeNull()
    expect(validTipAmount(tip('t', a, '1', '0', '1', 10))).toBeNull()
    expect(validTipAmount(tip('t', a, '1', '5', '4.99', 10))).toBeNull()
    expect(validTipAmount(tip('t', a, '1', '', '1', 10))).toBeNull()
    expect(validTipAmount(tip('t', a, '1', '5', '0005.0', 10))).toBe(5)
    expect(validTipAmount(tip('t', a, '1', '5', '12', 10))).toBe(5)
    expect(validTipAmount(tip('t', a, '1', '5', 'x', 10))).toBeNull()
    // The contract reads tipAmount up to its first non-digit: v11 post 150, block 10,790,242, sent 6.9, paid 6.
    expect(validTipAmount(tip('t', a, '1', '6.9', '6.9', 10))).toBe(6)
    expect(validTipAmount(tip('t', a, '1', '7abc', '7', 10))).toBe(7)
    expect(validTipAmount(tip('t', a, '1', '6.9', '5.9', 10))).toBeNull()
    expect(validTipAmount(tip('t', a, '1', '.5', '1', 10))).toBeNull()
  })

  it('counts a tip on its post after it', () => {
    const posts = [
      post('p1', a, 'hello', 100),
      post('p2', b, 'reply', 110, {replyTo: '1'}),
    ]
    const tips = [
      tip('t1', b, '1', '3', '3', 105),
      tip('t2', c, '1', '2', '2', 120),
      tip('t3', c, '1', '1', '1', 90),
      tip('t4', c, '2', '0.5', '0.5', 120),
      tip('t5', c, '9', '1', '1', 120),
      tip('t6', a, '2', '4', '4', 130),
    ]
    const feed = socialFeed(posts, {1: a, 2: b}, tips)
    expect(feed[0].tips.map((t) => t.hash)).toEqual(['t1', 't2'])
    expect(tipTotal(feed[0])).toBe(5)
    expect(tipTotal(feed[0].replies[0])).toBe(4)
  })

  it('puts the busiest thread first for the latest activity', () => {
    const posts = [
      post('p1', a, 'old post', 100),
      post('p2', b, 'newer post', 200),
      post('p3', c, 'a reply to the old post', 300, {replyTo: '1'}),
      post('p4', a, 'a comment under it', 400, {
        replyTo: '3',
        channel: 'discuss:3',
      }),
      post('p5', c, 'newest post', 450),
    ]
    const feed = socialFeed(posts, authorsOf(posts), [
      tip('t1', b, '2', '1', '1', 500),
    ])
    expect(sortFeed(feed, FeedSort.Newest).map((n) => n.id)).toEqual([5, 2, 1])
    expect(sortFeed(feed, FeedSort.Activity).map((n) => n.id)).toEqual([
      2, 5, 1,
    ])
    expect(lastActivityHeight(feed.find((n) => n.id === 1))).toBe(400)
    expect(sortFeed([], FeedSort.Activity)).toEqual([])
  })

  it('ranks the posts of a period by likes, answers or tips', () => {
    const posts = [
      post('p1', a, 'week old', 1000),
      post('p2', b, 'recent', 900000),
      post('p3', c, LIKE, 900010, {replyTo: '1'}),
      post('p4', c, LIKE, 900020, {replyTo: '2'}),
      post('p5', a, LIKE, 900030, {replyTo: '2'}),
      post('p6', c, 'answer', 900040, {replyTo: '1'}),
      post('p7', c, 'quiet post', 900050),
    ]
    const feed = socialFeed(posts, authorsOf(posts), [
      tip('t1', c, '1', '3', '3', 900060),
    ])
    expect(sortFeed(feed, FeedSort.Likes).map((n) => n.id)).toEqual([2, 1])
    expect(sortFeed(feed, FeedSort.Comments).map((n) => n.id)).toEqual([1])
    expect(sortFeed(feed, FeedSort.Tips).map((n) => n.id)).toEqual([1])
    expect(
      sortFeed(feed, FeedSort.Likes, {
        period: FeedPeriod.Week,
        now: 900100,
      }).map((n) => n.id)
    ).toEqual([2])
    expect(
      sortFeed(feed, FeedSort.Likes, {
        period: FeedPeriod.Epoch,
        epochStart: 900000,
      }).map((n) => n.id)
    ).toEqual([2])
    expect(
      sortFeed(feed, FeedSort.Likes, {period: FeedPeriod.Epoch}).map(
        (n) => n.id
      )
    ).toEqual([2, 1])
  })
})

describe('answer targets', () => {
  it('answers a post with a reply and a reply or its comments with a comment', () => {
    const posts = [
      post('p1', a, 'post', 100),
      post('p2', b, 'reply', 110, {replyTo: '1'}),
      post('p3', c, 'comment', 120, {replyTo: '2', channel: 'discuss:2'}),
      post('p4', a, 'comment on the comment', 130, {
        replyTo: '3',
        channel: 'discuss:2',
      }),
    ]
    const targets = postTargets(socialFeed(posts, authorsOf(posts)))
    expect(Object.fromEntries(targets)).toEqual({
      1: PostTarget.onPost(1),
      2: PostTarget.onReply(2),
      3: PostTarget.onComment(2, 3),
      4: PostTarget.onComment(2, 4),
    })
  })
})

describe('older contract versions', () => {
  it('number their posts from the first one: the posts after the next version are not read', () => {
    const read = [post('p1', a, 'first', 100), post('p2', b, 'second', 120)]
    // Ids 3 and 4 went to posts made after the next version came: the scan does not read them.
    const authors = {1: a, 2: b, 3: c, 4: c}
    expect([...postIds(read, authors, {fromOldest: true})]).toEqual([
      ['p1', 1],
      ['p2', 2],
    ])
    // From the newest, nothing would match.
    expect(postIds(read, authors).size).toBe(0)
  })

  it('carry their version prefix, also on what they answer', () => {
    const posts = [
      post('p1', a, 'post', 100),
      post('p2', b, 'reply', 110, {replyTo: '1'}),
      post('p3', c, 'comment', 120, {replyTo: '2', channel: 'discuss:2'}),
      post('p4', a, 'answer to the comment', 130, {
        replyTo: '3',
        channel: 'discuss:2',
      }),
      post('p5', b, LIKE, 140, {replyTo: '1'}),
    ]
    const tips = [tip('t1', c, '1', '', '3', 150)].map((t) => ({
      ...t,
      sent: true,
    }))
    const [node] = withPrefix(
      socialFeed(posts, authorsOf(posts), tips, {fromOldest: true}),
      'preV9:'
    )
    expect(node.id).toBe('preV9:1')
    expect(node.likeCalls.map(({replyTo}) => replyTo)).toEqual(['preV9:1'])
    expect(tipTotal(node)).toBe(3)
    const [reply] = node.replies
    expect(reply.id).toBe('preV9:2')
    expect(reply.call.replyTo).toBe('preV9:1')
    expect(reply.replies.map(({id}) => id)).toEqual(['preV9:3', 'preV9:4'])
    expect(reply.replies[0].call.channel).toBe('discuss:preV9:2')
    // The comment answering the comment nests under it.
    const tree = commentTree(reply.id, reply.replies)
    expect(tree.map(({comment}) => comment.id)).toEqual(['preV9:3'])
    expect(tree[0].children.map(({comment}) => comment.id)).toEqual(['preV9:4'])
    // Read only: no answer, like or tip targets.
    expect(postTargets([node]).size).toBe(0)
  })

  it('compare ids however they were written', () => {
    expect(idKey(12)).toBe('12')
    expect(idKey('012')).toBe('12')
    expect(idKey('preV5:07')).toBe('preV5:7')
    expect(idKey('')).toBe('')
    expect(idKey(undefined)).toBe('')
  })
})

describe('contract v7 (v17)', () => {
  /** A v7 post: its id from its event (v17.js). */
  const v7 = (id, author, message, time, extra = {}) => ({
    ...post(`h${id}`, author, message, time, extra),
    id,
    v17: true,
  })
  const likeEvent = (from, postId, height, isLike = true, index = 0) => ({
    hash: `l${height}${index}`,
    height,
    time: height,
    index,
    eventIndex: 0,
    from,
    postId,
    like: isLike,
  })
  const flat = (feed) =>
    feed.map((node) => [
      node.id,
      node.replies.map((reply) => [
        reply.id,
        reply.replies.map((comment) => comment.id),
      ]),
    ])

  it('reads the mainnet calls as the website shows them', () => {
    const {posts, tips, likes, deletes} = v17Activity(
      vectors.calls,
      SOCIAL_CONTRACT
    )
    const feed = socialFeed(posts, {}, tips, {likes, deletes})
    // Post 3 was deleted by its author, with nothing under it: gone. Post 4 is in a topic.
    expect(flat(feed)).toEqual([
      [10, []],
      [9, []],
      [5, []],
      [4, []],
      [2, []],
      [
        1,
        [
          [6, [8]],
          [7, []],
        ],
      ],
    ])
    const byId = new Map(
      feed
        .flatMap((node) => [node, ...node.replies])
        .map((node) => [node.id, node])
    )
    expect(
      [1, 2, 6, 7, 10].map((id) => [
        id,
        likeCount(byId.get(id)),
        tipTotal(byId.get(id)),
      ])
    ).toEqual([
      [1, 1, 0.5],
      [2, 0, 0],
      [6, 0, 0.25],
      [7, 1, 0],
      [10, 1, 500],
    ])
  })

  it('takes the ids from the posts, without the authors map', () => {
    const feed = socialFeed([v7(7, a, 'seven', 20), v7(3, b, 'three', 10)], {
      1: c,
    })
    expect(feed.map(({id, call}) => [id, call.message])).toEqual([
      [7, 'seven'],
      [3, 'three'],
    ])
  })

  it('shows a "❤️" reply as a reply: a like is an event', () => {
    const feed = socialFeed([
      v7(1, a, 'post', 10),
      v7(2, b, LIKE, 20, {replyTo: '1'}),
      v7(3, c, 'under the heart', 30, {replyTo: '2'}),
    ])
    expect(likeCount(feed[0])).toBe(0)
    expect(feed[0].replies.map(({id, call}) => [id, call.message])).toEqual([
      [2, LIKE],
    ])
    expect(feed[0].replies[0].replies.map(({id}) => id)).toEqual([3])
  })

  it('counts each account’s last like of a post: an unlike takes it back', () => {
    const posts = [v7(1, a, 'post', 10), v7(2, b, 'reply', 20, {replyTo: '1'})]
    const feed = socialFeed(posts, {}, [], {
      likes: [
        likeEvent(b, 1, 30),
        likeEvent(c, 1, 31),
        likeEvent(c, 1, 32, false),
        likeEvent(a, 2, 33),
        // A like of a post the feed does not have.
        likeEvent(a, 9, 34),
      ],
    })
    expect(feed[0].likeCalls).toEqual([
      expect.objectContaining({
        author: b,
        message: LIKE,
        replyTo: '1',
        height: 30,
        v17: true,
      }),
    ])
    expect(feed[0].replies[0].likeCalls.map(({author}) => author)).toEqual([a])
  })

  it('keeps a deleted post without its content while something under it is shown, else leaves it out', () => {
    const posts = [
      {
        ...v7(1, a, 'secret', 10, {hasMedia: true}),
        media: 'ipfs://b1',
        mediaType: 'image/webp',
        more: [{media: 'ipfs://b2', mediaType: 'image/webp'}],
      },
      v7(2, b, 'reply', 20, {replyTo: '1'}),
      v7(3, b, 'alone', 30),
      v7(4, a, 'kept', 40),
    ]
    const deletes = [
      {postId: 1, from: a, height: 50, index: 0, eventIndex: 0},
      {postId: 3, from: b, height: 51, index: 0, eventIndex: 0},
      // Not its author: the post stays.
      {postId: 4, from: b, height: 52, index: 0, eventIndex: 0},
    ]
    const feed = socialFeed(posts, {}, [tip('t', c, '1', '1', '1', 60)], {
      likes: [likeEvent(c, 1, 61)],
      deletes,
    })
    expect(feed.map(({id}) => id)).toEqual([4, 1])
    const [, deleted] = feed
    expect(deleted.call).toMatchObject({
      deleted: true,
      message: '',
      hasMedia: false,
      media: '',
      mediaType: '',
      author: a,
    })
    expect(deleted.call.more).toBeUndefined()
    expect([deleted.likeCalls, deleted.tips]).toEqual([[], []])
    expect(deleted.replies.map(({id, call}) => [id, call.message])).toEqual([
      [2, 'reply'],
    ])
    expect(feed[0].call.deleted).toBeUndefined()
    // A deleted reply with nothing under it is gone too.
    const reply = socialFeed(posts, {}, [], {
      deletes: [{postId: 2, from: b, height: 50, index: 0, eventIndex: 0}],
    })
    expect(reply.find(({id}) => id === 1).replies).toEqual([])
    // Nor can it be answered any more; what is under it still can.
    const targets = postTargets(feed)
    expect(targets.has(1)).toBe(false)
    expect(targets.get(2)).toEqual(PostTarget.onReply(2))
  })

  it('counts tips in base units with decimals', () => {
    const atomic = (hash, tipAmount, height) => ({
      ...tip(hash, b, '1', tipAmount, tipAmount, height),
      atomic: true,
    })
    const feed = socialFeed([v7(1, a, 'post', 10)], {}, [
      atomic('t1', '0.25', 20),
      atomic('t2', '0.000000000000000001', 21),
      atomic('t3', '3', 22),
      // Before the post: no tip of it.
      atomic('t0', '7', 5),
    ])
    expect(feed[0].tips.map(({hash}) => hash)).toEqual(['t1', 't2', 't3'])
    expect(tipTotal(feed[0])).toBeCloseTo(3.25, 10)
    expect(validTipAmount({tipAmount: '0.25', amount: '0', atomic: true})).toBe(
      0.25
    )
    expect(validTipAmount({tipAmount: '0', atomic: true})).toBeNull()
    // The same text before v7 is in whole iDNA: no tip.
    expect(validTipAmount({tipAmount: '0.25', amount: '1'})).toBeNull()
  })

  it('keeps a v7 reply and its comment made in the same block as their target', () => {
    // Same timestamp: the contract took 41 because post 40 existed; the website shows both.
    const feed = socialFeed(
      [
        v7(40, a, 'post', 100),
        v7(41, b, 'reply', 100, {replyTo: '40'}),
        v7(42, a, 'comment', 100, {replyTo: '41', channel: 'discuss:41'}),
      ],
      {}
    )
    expect(flat(feed)).toEqual([[40, [[41, [42]]]]])
  })

  it('marks a deleted post kept for its answers as the moderation placeholder is marked', () => {
    const feed = socialFeed(
      [v7(50, a, 'gone', 100), v7(51, b, 'still here', 101, {replyTo: '50'})],
      {},
      [],
      {
        deletes: [
          {
            hash: 'd',
            height: 102,
            time: 102,
            index: 0,
            eventIndex: 0,
            from: a,
            postId: 50,
          },
        ],
      }
    )
    expect(feed[0].moderated).toEqual({deleted: true})
    expect(feed[0].replies[0].moderated).toBeUndefined()
  })
})
