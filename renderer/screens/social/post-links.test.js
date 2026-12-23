import {findPost, linkedPost, postLink} from './post-links'

describe('the link to a post', () => {
  it('is the website’s, as the phone app writes it', () => {
    expect(postLink(5)).toBe('https://idena.social/post/5')
    // The website's numbers of the older contracts (SocialShareTest.kt).
    const website = {
      'preV5:': 'v1',
      'preV9:': 'v2',
      'preV10:': 'v3',
      'preV11:': 'v4',
      'preV12:': 'v5',
      'preV17:': 'v6',
    }
    Object.entries(website).forEach(([prefix, version]) => {
      const link = `https://idena.social/post/${version}:12`
      expect(postLink(`${prefix}12`)).toBe(link)
      expect(linkedPost(link)).toBe(`${prefix}12`)
    })
    expect(postLink('unknown:12')).toBeNull()
    expect(postLink('')).toBeNull()
  })

  it('is read back, and no other address is', () => {
    expect(linkedPost('https://idena.social/post/5')).toBe('5')
    expect(linkedPost('http://www.idena.social/post/5/')).toBe('5')
    expect(linkedPost('https://idena.social/post/v6%3A12')).toBe('preV17:12')
    ;[
      'https://idena.social/',
      'https://idena.social/post/abc',
      'https://idena.social/post/v9:1',
      'https://idena.social.evil.com/post/5',
      'https://evil.com/idena.social/post/5',
      'https://idena.social/post/5/more',
    ].forEach((url) => expect(linkedPost(url)).toBeNull())
  })

  it('finds a post, and an answer in its thread', () => {
    const comment = {id: 3, replies: []}
    const reply = {id: 2, replies: [comment]}
    const feed = [
      {id: 'preV17:3', replies: []},
      {id: 1, replies: [reply]},
    ]
    expect(findPost(feed, '1')).toEqual({threadId: 1, node: feed[1]})
    expect(findPost(feed, '3')).toEqual({threadId: 1, node: comment})
    expect(findPost(feed, '9')).toBeNull()
  })
})
