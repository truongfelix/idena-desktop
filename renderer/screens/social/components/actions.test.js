import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {ActionBar, likeState} from './actions'

const ME = '0xme'
const OTHER = '0xother'

jest.mock('../provider', () => ({
  useSocial: () => ({
    me: '0xme',
    names: {},
    savedPosts: ['0xsaved'],
    targets: new Map(
      ['p1', 'sent', 'taken back'].map((id) => [id, {level: 'post'}])
    ),
    sending: {
      canAct: true,
      pendingLikes: new Set(['sent']),
      pendingUnlikes: new Set(['taken back']),
    },
  }),
}))

const node = ({id = 'p1', author, likes = 0, tips = 0}) => ({
  id,
  call: {author, time: 0},
  likeCalls: Array.from({length: likes}, (_, i) => ({author: `0xl${i}`})),
  tips: Array.from({length: tips}, () => ({
    tipAmount: '5',
    amount: '5',
    sent: true,
  })),
  replies: [],
})

const render = (props) =>
  renderToStaticMarkup(
    <ActionBar onAnswers={() => {}} onProfile={() => {}} {...props} />
  )

const buttonsLabelled = (html, label) =>
  (html.match(new RegExp(`<button[^>]*aria-label="${label}"`, 'g')) || [])
    .length

describe('the counters of a post', () => {
  it('open who liked and tipped from the counts, without an eye button', () => {
    const html = render({node: node({author: OTHER, likes: 2, tips: 1})})
    expect(html).not.toContain('👁')
    // The likes count and the tips count.
    expect(buttonsLabelled(html, 'Who liked and tipped')).toBe(2)
    expect(buttonsLabelled(html, 'Like')).toBe(1)
    expect(buttonsLabelled(html, 'Tip')).toBe(1)
  })

  it('make no count a button while it is zero', () => {
    const html = render({node: node({author: OTHER})})
    expect(buttonsLabelled(html, 'Who liked and tipped')).toBe(0)
    expect(buttonsLabelled(html, 'Tip')).toBe(1)
  })

  it('show no Tip on one’s own post, only its tipped total', () => {
    const tipped = render({node: node({author: ME, tips: 1})})
    expect(buttonsLabelled(tipped, 'Tip')).toBe(0)
    expect(tipped).toMatch(/>5<\/span>/)
    expect(buttonsLabelled(tipped, 'Who liked and tipped')).toBe(1)
    const untipped = render({node: node({author: ME})})
    expect(buttonsLabelled(untipped, 'Tip')).toBe(0)
    expect(buttonsLabelled(untipped, 'Who liked and tipped')).toBe(0)
  })
})

describe('the link and the bookmark', () => {
  it('are under a post the website has, the bookmark saying whether it is saved', () => {
    const post = {...node({author: OTHER}), id: 5}
    const html = render({node: {...post, call: {...post.call, hash: '0xAB'}}})
    expect(buttonsLabelled(html, 'Copy the link')).toBe(1)
    expect(buttonsLabelled(html, 'Save the post')).toBe(1)
    const saved = render({
      node: {...post, call: {...post.call, hash: '0xSAVED'}},
    })
    expect(buttonsLabelled(saved, 'Remove from saved')).toBe(1)
    expect(buttonsLabelled(saved, 'Save the post')).toBe(0)
  })
})

describe('a like on its way', () => {
  const sending = {
    pendingLikes: new Set(['sent']),
    pendingUnlikes: new Set(['taken back']),
  }
  const liked = (id, authors) => ({
    ...node({id, author: OTHER}),
    likeCalls: authors.map((author) => ({author})),
  })

  it('counts at once, and once', () => {
    expect(likeState(liked('sent', ['0xa']), ME, sending)).toEqual({
      liked: true,
      count: 2,
      waits: true,
    })
    // Its block was read before it left the waiting list.
    expect(likeState(liked('sent', ['0xa', ME]), ME, sending).count).toBe(2)
  })

  it('is taken off at once when it is taken back', () => {
    expect(likeState(liked('taken back', ['0xa', ME]), ME, sending)).toEqual({
      liked: false,
      count: 1,
      waits: true,
    })
    expect(likeState(liked('taken back', ['0xa']), ME, sending).count).toBe(1)
  })

  it('cannot be sent, or taken back, a second time', () => {
    for (const id of ['sent', 'taken back']) {
      const html = render({node: node({id, author: OTHER})})
      expect(html).toMatch(
        /<button[^>]*aria-label="(Like|Unlike)"[^>]*disabled/
      )
    }
  })
})
