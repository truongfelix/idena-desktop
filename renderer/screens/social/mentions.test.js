import {mentionAt, mentionParts, offeredNames, withMention} from './mentions'

describe('a name being typed', () => {
  it('is what follows the @ up to the caret', () => {
    expect(mentionAt('hi @al', 6)).toEqual({from: 3, query: 'al'})
    expect(mentionAt('@', 1)).toEqual({from: 0, query: ''})
    expect(mentionAt('(@Bob', 5)).toEqual({from: 1, query: 'bob'})
  })

  it('is none inside a word, an address or once ended', () => {
    expect(mentionAt('me@example', 10)).toBeNull()
    expect(mentionAt('https://a.io/@al', 16)).toBeNull()
    expect(mentionAt('hi @al ', 7)).toBeNull()
    expect(mentionAt('hi @alice', 6)).toBeNull()
  })

  it('is written in full with one space after it', () => {
    const at = mentionAt('hi @al, you', 6)
    expect(withMention('hi @al, you', 6, at, '@alice')).toEqual({
      text: 'hi @alice , you',
      caret: 10,
    })
    expect(
      withMention('@al you', 3, mentionAt('@al you', 3), '@alice')
    ).toEqual({text: '@alice you', caret: 7})
  })
})

describe('the names offered', () => {
  const claimed = {'0x1': '@carla', '0x2': '@alba', '0x3': '@alice'}
  it('put a start before a middle, then the people at hand, then the alphabet', () => {
    const names = (...args) => offeredNames(...args).map(({name}) => name)
    expect(names('al', claimed)).toEqual(['@alba', '@alice'])
    expect(names('al', claimed, ['0x3'])).toEqual(['@alice', '@alba'])
    expect(names('la', claimed, ['0x1'])).toEqual(['@carla'])
    expect(names('', claimed, ['0x1'])[0]).toBe('@carla')
    expect(names('zed', claimed)).toEqual([])
  })
})

describe('the names in a text', () => {
  const addressOf = new Map([['alice', '0x3']])
  it('lead to a profile only when someone holds them', () => {
    expect(mentionParts('hi @Alice, and @nobody', addressOf)).toEqual([
      {text: 'hi '},
      {text: '@Alice', address: '0x3'},
      {text: ', and @nobody'},
    ])
    expect(mentionParts('me@alice @alice_2', addressOf)).toEqual([
      {text: 'me@alice @alice_2'},
    ])
    expect(mentionParts('@alice @alice', addressOf)).toHaveLength(3)
  })
})
