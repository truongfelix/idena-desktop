import {
  calledAddresses,
  mentionAt,
  mentionParts,
  mentionsAccount,
  offeredNames,
  withMention,
} from './mentions'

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

describe('the addresses in a text', () => {
  const address = `0x${'aB'.repeat(20)}`
  const lower = address.toLowerCase()
  it('lead to a profile, after an @ or not', () => {
    expect(mentionParts(`(@${address}), ${address}.`, new Map())).toEqual([
      {text: '('},
      {text: `@${address}`, address: lower},
      {text: '), '},
      {text: address, address: lower},
      {text: '.'},
    ])
  })
  it('are not a part of a hash, of a word or of a path', () => {
    for (const text of [`0x${'ab'.repeat(32)}`, `x${address}`, `/${address}`])
      expect(mentionParts(text, new Map())).toEqual([{text}])
  })
  it('are read for their names after an @, the first ten of a text', () => {
    const other = (i) => `0x${String(i).padStart(40, '0')}`
    const many = Array.from({length: 50}, (_, i) => `@${other(i)}`).join(' ')
    expect(calledAddresses(`@${address} ${other(1)}`)).toEqual([lower])
    expect(calledAddresses(many)).toHaveLength(10)
    expect(calledAddresses(undefined)).toEqual([])
  })
  it('call their account after an @ only, as its name does', () => {
    expect(mentionsAccount(`hi @${address}`, lower, null)).toBe(true)
    expect(mentionsAccount('hi @Alice', lower, '@alice')).toBe(true)
    expect(mentionsAccount(`send to ${address}`, lower, '@alice')).toBe(false)
    expect(mentionsAccount(`@0x${'11'.repeat(20)}`, lower, '@alice')).toBe(
      false
    )
  })
})
