import {isGone, originalOf} from './original'

const me = `0x${'1'.repeat(40)}`
const mira = `0x${'2'.repeat(40)}`
const leo = `0x${'3'.repeat(40)}`
const node = (id, author, replies = [], call = {}) => ({
  id,
  replies,
  call: {author, message: `post ${id}`, ...call},
})
const feed = [
  node(7, mira, [node(8, leo, [node(9, mira)])]),
  node(10, leo, [], {deleted: true}),
]
const on = (action, postId, author) => ({action, target: {postId, author}})

describe('what an action waiting in To approve is done on', () => {
  test('the post, and the way to it on the Social page', () => {
    const post = originalOf(on('like', 7, mira), {feed})
    expect(post).toMatchObject({state: 'shown', href: '/social?post=7'})
    expect(post.node.call.message).toBe('post 7')
    expect(isGone(post)).toBe(false)
  })

  test('a comment opens in its thread', () => {
    expect(originalOf(on('reply', 9, mira), {feed})).toMatchObject({
      state: 'shown',
      href: '/social?post=7&focus=9',
    })
  })

  test('a post deleted, or whose number is another post now, can only be declined', () => {
    const deleted = originalOf(on('reply', 10, leo), {feed})
    const changed = originalOf(on('tip', 7, leo), {feed})
    expect([deleted.state, changed.state]).toEqual(['deleted', 'changed'])
    expect([deleted, changed].every(isGone)).toBe(true)
  })

  test('a post not read yet may still be approved', () => {
    const post = originalOf(on('reply', 99, leo), {feed})
    expect(post.state).toBe('unread')
    expect(isGone(post)).toBe(false)
  })

  test('the last messages of the private conversation, no other kind', () => {
    const messages = [1, 2, 3, 4, 5].map((n) => ({hash: `0x${n}`}))
    const key = [me, mira].join('-')
    const item = {action: 'message', target: {others: [mira]}}
    const chat = originalOf(item, {
      me,
      conversations: [
        {key: `public:${key}`, messages: [{hash: '0x9'}]},
        {key, messages},
      ],
    })
    expect(chat.messages.map(({hash}) => hash)).toEqual(['0x3', '0x4', '0x5'])
    expect(chat.href).toBe(`/social?chat=${key}`)
    expect(originalOf(item, {me})).toMatchObject({messages: [], href: null})
  })

  test('a new post and a step on a flip act on nothing', () => {
    expect(originalOf({action: 'post', target: null}, {feed})).toBe(null)
    expect(
      originalOf({action: 'flipDraft', target: {flipId: 'a'}}, {feed})
    ).toBe(null)
  })
})
