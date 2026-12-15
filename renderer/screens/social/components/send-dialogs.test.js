import {detailSentence, privacyNote} from './send-dialogs'

jest.mock('../node', () => ({socialRpc: jest.fn()}))

describe('detailSentence', () => {
  it('ends a detail without punctuation with a period', () => {
    expect(detailSentence('Tip 1 iDNA to 0xa…b for this post')).toBe(
      'Tip 1 iDNA to 0xa…b for this post. '
    )
  })

  it('keeps a detail that ends with its own period as it is', () => {
    expect(
      detailSentence(
        'The post leaves Idena Social for everyone. Copies stay on the chain: anyone can still read it there.'
      )
    ).toBe(
      'The post leaves Idena Social for everyone. Copies stay on the chain: anyone can still read it there. '
    )
  })
})

describe('privacyNote', () => {
  const t = (text, values = {}) =>
    text.replace(/{{(\w+)}}/g, (_, name) => values[name])
  const note = (pending, isProfile = false) =>
    privacyNote({from: '0x1234567890abcdef', ...pending}, isProfile, t)

  it('says anyone can read a public message', () => {
    expect(note({kind: 'message', privacy: 'public'})).toMatch(/^It is public/)
  })

  it('says a message with its recipients shown makes them public', () => {
    expect(note({kind: 'message', privacy: 'clear'})).toMatch(
      /^Only the people in the conversation can read it. Who they are/
    )
  })

  it('says a private message shows only how many people it goes to', () => {
    expect(note({kind: 'message', privacy: 'private'})).toMatch(
      /how many people it goes to/
    )
  })

  it('keeps the group and the public post texts', () => {
    expect(note({kind: 'groupMessage', privacy: 'group'})).toMatch(
      /^Only the group's members/
    )
    expect(note({kind: 'post'})).toMatch(/^It is public and stays/)
    expect(note({kind: 'name'}, true)).toMatch(/every version stays/)
  })
})
