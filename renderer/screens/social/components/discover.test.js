/* eslint-disable react/prop-types */
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {QueryClient, QueryClientProvider} from 'react-query'
import {DiscoverColumn, personReason} from './discover'
import {NO_HIDING} from '../hiding'
import {a as me, b as bob, c as carol, post} from '../test-helpers'

const NOW = 100 * 24 * 3600
const CID = `bafkrei${'a'.repeat(52)}`

const mockSocial = {
  hidden: NO_HIDING,
  me,
  people: {},
  profiles: {[bob]: {inStanding: true, picture: `ipfs://${CID}`}},
  nameParts: {[bob]: {name: '@bob'}},
  cache: null,
  followedTopics: [],
}

jest.mock('../provider', () => ({useSocial: () => mockSocial}))

const node = (id, message, likers, {by = bob, ...more} = {}) => ({
  id,
  call: post(`0x${id}`, by, message, NOW - 100, more),
  likeCalls: likers.map((author) => ({author, time: NOW - 1})),
  tips: [],
  replies: [],
})

// Nothing is kept for later: its timer would hold the test run open.
const newClient = () =>
  new QueryClient({defaultOptions: {queries: {cacheTime: Infinity}}})

const markup = (feed, client = newClient()) => {
  mockSocial.shownFeed = feed
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <DiscoverColumn now={NOW} openThread={() => {}} openProfile={() => {}} />
    </QueryClientProvider>
  )
}

describe('personReason', () => {
  const t = (text, {count}) => text.replace('{{count}}', count)
  const trust = (count) => ({data: {counted: Array(count).fill({})}})

  it('says who trusts, else who liked, and nothing before it is read', () => {
    expect(personReason(t, trust(12), 3)).toBe('Trusted by 12')
    expect(personReason(t, trust(0), 3)).toBe('Liked by 3 people')
    expect(personReason(t, {isError: true}, 3)).toBe('Liked by 3 people')
    expect(personReason(t, {isLoading: true}, 3)).toBe('')
    // The Trusts stored are no longer those of validated people.
    expect(personReason(t, trust(0), 0)).toBeNull()
  })
})

describe('the column beside the feed', () => {
  it('shows topics, people and posts under their headings', () => {
    const html = markup([
      node(1, 'First words', [me, carol], {channel: 'r/idena'}),
      node(2, '', [me], {by: carol, hasMedia: true}),
    ])
    expect(html).toMatch(/<aside[^>]*aria-label="Discover"/)
    expect(html.match(/<h2/g)).toHaveLength(3)
    for (const text of ['r/idena', '@bob', 'First words', '🖼 Media'])
      expect(html).toContain(text)
  })

  it('shows a text on IPFS only once it was read', () => {
    const feed = [node(1, `ipfs://${CID}`, [me])]
    const client = newClient()
    expect(markup(feed, client)).toContain('Text on IPFS')
    client.setQueryData(
      ['social-ipfs', CID],
      new Uint8Array(Buffer.from('A long text'))
    )
    expect(markup(feed, client)).toContain('A long text')
  })

  it('keeps its place with no section when there is nothing', () => {
    const html = markup([])
    expect(html).toContain('<aside')
    expect(html).not.toContain('<h2')
  })
})
